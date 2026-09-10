const express = require('express');
const router = express.Router();
const { matchAdmin, findMemberByMemberId } = require('../db');
const { signToken, setSessionCookie, clearSessionCookie, requireAuth } = require('../middleware/auth');

router.post('/login', async (req, res) => {
    const { id } = req.body;

    if (!id || typeof id !== 'string' || !id.trim()) {
        return res.status(400).json({ error: 'ID is required' });
    }
    const inputId = id.trim();

    const adminKey = matchAdmin(inputId);
    if (adminKey) {
        const token = signToken({ role: 'admin', adminKey });
        setSessionCookie(res, token);
        return res.json({ role: 'admin', redirect: '/admin-dashboard.html' });
    }

    const member = await findMemberByMemberId(inputId);
    if (member) {
        const token = signToken({ role: 'customer', memberId: member.member_id });
        setSessionCookie(res, token);
        return res.json({ role: 'customer', redirect: '/customer-dashboard.html' });
    }

    return res.status(401).json({ error: 'Invalid Login' });
});

router.post('/logout', (req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
    res.json({ role: req.user.role, memberId: req.user.memberId || null });
});

module.exports = router;
