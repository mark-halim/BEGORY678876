const express = require('express');
const router = express.Router();
const { getDB, computeSubscription } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/stats', requireAuth, requireRole('admin'), async (req, res) => {
    const members = await getDB().collection('members').find({}, { projection: { end_date: 1 } }).toArray();

    let active = 0, expired = 0, expiringSoon = 0;
    for (const m of members) {
        const { status } = computeSubscription(m.end_date);
        if (status === 'ACTIVE') active++;
        else if (status === 'EXPIRED') expired++;
        else if (status === 'EXPIRING_SOON') expiringSoon++;
    }

    const totalWorkouts = await getDB().collection('workouts').countDocuments();

    res.json({
        totalMembers: members.length,
        activeMembers: active,
        expiredMembers: expired,
        expiringSoon,
        totalWorkouts,
    });
});

module.exports = router;
