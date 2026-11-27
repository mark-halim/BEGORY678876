const express = require('express');
const router = express.Router();
const { getDB, computeSubscription, findMemberByMemberId } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const MAX_PHOTO_BASE64_LENGTH = 2_800_000;
const ALLOWED_PHOTO_PREFIX = /^data:image\/(png|jpe?g|webp);base64,/;

function serializeMember(row) {
    const { remainingDays, status } = computeSubscription(row.end_date);
    return {
        memberId: row.member_id,
        name: row.name,
        phone: row.phone,
        package: row.package,
        startDate: row.start_date,
        endDate: row.end_date,
        notes: row.notes,
        profilePhoto: row.profile_photo || null,
        assignedProgram: row.assigned_program || null,
        remainingDays,
        status,
    };
}

router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
    const q = (req.query.q || '').trim();
    const collection = getDB().collection('members');

    let rows;
    if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        rows = await collection
            .find({ $or: [{ member_id: regex }, { name: regex }, { phone: regex }] })
            .sort({ created_at: -1 })
            .toArray();
    } else {
        rows = await collection.find({}).sort({ created_at: -1 }).toArray();
    }
    res.json(rows.map(serializeMember));
});

router.get('/me', requireAuth, requireRole('customer'), async (req, res) => {
    const row = await findMemberByMemberId(req.user.memberId);
    if (!row) return res.status(404).json({ error: 'Member record not found' });
    res.json(serializeMember(row));
});

router.put('/me/photo', requireAuth, requireRole('customer'), async (req, res) => {
    const { photo } = req.body;

    if (!photo || typeof photo !== 'string') {
        return res.status(400).json({ error: 'photo is required' });
    }
    if (!ALLOWED_PHOTO_PREFIX.test(photo)) {
        return res.status(400).json({ error: 'Photo must be a PNG, JPEG, or WEBP data URL' });
    }
    if (photo.length > MAX_PHOTO_BASE64_LENGTH) {
        return res.status(413).json({ error: 'Photo is too large. Please use an image under ~2MB.' });
    }

    const row = await findMemberByMemberId(req.user.memberId);
    if (!row) return res.status(404).json({ error: 'Member record not found' });

    await getDB().collection('members').updateOne(
        { member_id: req.user.memberId },
        { $set: { profile_photo: photo, updated_at: new Date().toISOString() } }
    );

    const updated = await findMemberByMemberId(req.user.memberId);
    res.json(serializeMember(updated));
});

router.delete('/me/photo', requireAuth, requireRole('customer'), async (req, res) => {
    const row = await findMemberByMemberId(req.user.memberId);
    if (!row) return res.status(404).json({ error: 'Member record not found' });

    await getDB().collection('members').updateOne(
        { member_id: req.user.memberId },
        { $set: { profile_photo: null, updated_at: new Date().toISOString() } }
    );

    const updated = await findMemberByMemberId(req.user.memberId);
    res.json(serializeMember(updated));
});

router.put('/:memberId/program', requireAuth, requireRole('admin'), async (req, res) => {
    const { memberId } = req.params;
    const { program } = req.body;

    if (program != null && typeof program !== 'string') {
        return res.status(400).json({ error: 'program must be a string' });
    }
    if (program && program.length > 10000) {
        return res.status(400).json({ error: 'program text is too long (max 10,000 characters)' });
    }

    const existing = await findMemberByMemberId(memberId);
    if (!existing) return res.status(404).json({ error: 'Member not found' });

    await getDB().collection('members').updateOne(
        { member_id: memberId },
        { $set: { assigned_program: program || '', updated_at: new Date().toISOString() } }
    );

    const updated = await findMemberByMemberId(memberId);
    res.json(serializeMember(updated));
});

router.get('/:memberId', requireAuth, async (req, res) => {
    const { memberId } = req.params;

    if (req.user.role === 'customer' && req.user.memberId !== memberId) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    const row = await findMemberByMemberId(memberId);
    if (!row) return res.status(404).json({ error: 'Member not found' });
    res.json(serializeMember(row));
});

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
    const { memberId, name, phone, package: pkg, startDate, endDate, notes } = req.body;

    if (!memberId || !name || !phone || !pkg || !startDate || !endDate) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        return res.status(400).json({ error: 'Dates must be in YYYY-MM-DD format' });
    }

    const trimmedId = memberId.trim();
    const existing = await findMemberByMemberId(trimmedId);
    if (existing) {
        return res.status(409).json({ error: 'Member ID already exists' });
    }

    const now = new Date().toISOString();
    const doc = {
        member_id: trimmedId,
        name: name.trim(),
        phone: phone.trim(),
        package: pkg,
        start_date: startDate,
        end_date: endDate,
        notes: notes || '',
        profile_photo: null,
        assigned_program: '',
        created_at: now,
        updated_at: now,
    };

    await getDB().collection('members').insertOne(doc);
    res.status(201).json(serializeMember(doc));
});

router.put('/:memberId', requireAuth, requireRole('admin'), async (req, res) => {
    const currentMemberId = req.params.memberId;
    const existing = await findMemberByMemberId(currentMemberId);
    if (!existing) return res.status(404).json({ error: 'Member not found' });

    const {
        memberId: newMemberId,
        name,
        phone,
        package: pkg,
        startDate,
        endDate,
        notes,
    } = req.body;

    const finalMemberId = (newMemberId || currentMemberId).trim();

    if (finalMemberId !== currentMemberId) {
        const clash = await findMemberByMemberId(finalMemberId);
        if (clash) return res.status(409).json({ error: 'Member ID already exists' });
    }

    if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        return res.status(400).json({ error: 'Invalid startDate format' });
    }
    if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        return res.status(400).json({ error: 'Invalid endDate format' });
    }

    const update = {
        member_id: finalMemberId,
        name: name ?? existing.name,
        phone: phone ?? existing.phone,
        package: pkg ?? existing.package,
        start_date: startDate ?? existing.start_date,
        end_date: endDate ?? existing.end_date,
        notes: notes ?? existing.notes,
        updated_at: new Date().toISOString(),
    };

    await getDB().collection('members').updateOne(
        { member_id: currentMemberId },
        { $set: update }
    );

    if (finalMemberId !== currentMemberId) {
        await getDB().collection('workouts').updateMany(
            { member_id: currentMemberId },
            { $set: { member_id: finalMemberId } }
        );
        await getDB().collection('sessions').updateMany(
            { member_id: currentMemberId },
            { $set: { member_id: finalMemberId } }
        );
    }

    const row = await findMemberByMemberId(finalMemberId);
    res.json(serializeMember(row));
});

router.delete('/:memberId', requireAuth, requireRole('admin'), async (req, res) => {
    const { memberId } = req.params;
    const existing = await findMemberByMemberId(memberId);
    if (!existing) return res.status(404).json({ error: 'Member not found' });

    await getDB().collection('members').deleteOne({ member_id: memberId });
    await getDB().collection('sessions').deleteMany({ member_id: memberId });
    res.json({ ok: true });
});

module.exports = router;
