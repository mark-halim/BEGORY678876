const express = require('express');
const router = express.Router();
const { getDB, findMemberByMemberId } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { todayStr, isValidDate, isValidMonth, summarize } = require('../lib/sessions');

function pickMonth(req) {
    const month = req.query.month || todayStr().slice(0, 7);
    return isValidMonth(month) ? month : null;
}

async function monthSummary(memberId, month) {
    const rows = await getDB()
        .collection('sessions')
        .find({ member_id: memberId, date: { $gte: month + '-01', $lte: month + '-31' } })
        .toArray();
    return summarize(month, rows.map(r => r.date));
}

// Member: own sessions for a month (default: current month)
router.get('/me', requireAuth, requireRole('customer'), async (req, res) => {
    const month = pickMonth(req);
    if (!month) return res.status(400).json({ error: 'month must be YYYY-MM' });
    res.json(await monthSummary(req.user.memberId, month));
});

// Admin: member ids already logged on a day (default: today), for the admin UI
router.get('/day', requireAuth, requireRole('admin'), async (req, res) => {
    const date = req.query.date || todayStr();
    if (!isValidDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    const rows = await getDB().collection('sessions').find({ date }).toArray();
    res.json({ date, memberIds: rows.map(r => r.member_id) });
});

// Admin: sessions of one member for a month
router.get('/member/:memberId', requireAuth, requireRole('admin'), async (req, res) => {
    const month = pickMonth(req);
    if (!month) return res.status(400).json({ error: 'month must be YYYY-MM' });
    const member = await findMemberByMemberId(req.params.memberId);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    res.json(await monthSummary(member.member_id, month));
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
    res.status(201).json(await monthSummary(member.member_id, date.slice(0, 7)));
});

// Admin: undo a logged session (mistake)
router.delete('/', requireAuth, requireRole('admin'), async (req, res) => {
    const { memberId } = req.body || {};
    const date = req.body?.date || todayStr();
    if (!memberId || !isValidDate(date)) {
        return res.status(400).json({ error: 'memberId and a valid date are required' });
    }
    const r = await getDB().collection('sessions').deleteOne({ member_id: memberId, date });
    if (!r.deletedCount) return res.status(404).json({ error: 'No session on that day' });
    res.json(await monthSummary(memberId, date.slice(0, 7)));
});

module.exports = router;
