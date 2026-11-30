const express = require('express');
const router = express.Router();
const { getDB, findMemberByMemberId } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { todayStr, isValidDate, summarizeWindow, windowFor } = require('../lib/sessions');

// Sessions of a member inside their 30-day window (starts on the subscription start date).
async function windowSummary(member) {
    if (!member.start_date || !isValidDate(member.start_date)) return null;
    const w = windowFor(member.start_date);
    const rows = await getDB()
        .collection('sessions')
        .find({ member_id: member.member_id, date: { $gte: w.start, $lte: w.end } })
        .toArray();
    return summarizeWindow(member.start_date, rows.map(r => r.date));
}

async function summaryOr400(member, res) {
    const s = await windowSummary(member);
    if (!s) { res.status(400).json({ error: 'Member has no valid subscription start date' }); return null; }
    return s;
}

// Member: own sessions for the 30-day subscription window
router.get('/me', requireAuth, requireRole('customer'), async (req, res) => {
    const member = await findMemberByMemberId(req.user.memberId);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    const s = await summaryOr400(member, res);
    if (s) res.json(s);
});

// Admin: member ids already logged on a day (default: today), for the admin UI
router.get('/day', requireAuth, requireRole('admin'), async (req, res) => {
    const date = req.query.date || todayStr();
    if (!isValidDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    const rows = await getDB().collection('sessions').find({ date }).toArray();
    res.json({ date, memberIds: rows.map(r => r.member_id) });
});

// Admin: sessions of one member for the 30-day subscription window
router.get('/member/:memberId', requireAuth, requireRole('admin'), async (req, res) => {
    const member = await findMemberByMemberId(req.params.memberId);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    const s = await summaryOr400(member, res);
    if (s) res.json(s);
});

// Admin: log one session (max one per member per day)
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
    const { memberId } = req.body || {};
    const today = todayStr();
    const date = req.body?.date || today;

    if (!memberId || typeof memberId !== 'string') {
        return res.status(400).json({ error: 'memberId is required' });
    }
    if (!isValidDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    if (date > today) return res.status(400).json({ error: 'Cannot log a session in the future' });

    const member = await findMemberByMemberId(memberId);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    if (!member.start_date || !isValidDate(member.start_date)) {
        return res.status(400).json({ error: 'Member has no valid subscription start date' });
    }
    const w = windowFor(member.start_date);
    if (date < w.start || date > w.end) {
        return res.status(400).json({ error: `Date must be within the 30-day window ${w.start} to ${w.end}` });
    }

    try {
        await getDB().collection('sessions').insertOne({
            member_id: member.member_id,
            date,
            logged_by: req.user.adminKey || 'admin',
            created_at: new Date().toISOString(),
        });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ error: 'A session was already logged for this member on this day' });
        }
        throw err;
    }
    res.status(201).json(await windowSummary(member));
});

// Admin: undo a logged session (mistake)
router.delete('/', requireAuth, requireRole('admin'), async (req, res) => {
    const { memberId } = req.body || {};
    const date = req.body?.date || todayStr();
    if (!memberId || typeof memberId !== 'string' || !isValidDate(date)) {
        return res.status(400).json({ error: 'memberId and a valid date are required' });
    }
    const member = await findMemberByMemberId(memberId);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    const r = await getDB().collection('sessions').deleteOne({ member_id: member.member_id, date });
    if (!r.deletedCount) return res.status(404).json({ error: 'No session on that day' });
    res.json(await windowSummary(member));
});

module.exports = router;
