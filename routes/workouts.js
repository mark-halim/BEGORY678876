const express = require('express');
const router = express.Router();
const { getDB, findMemberByMemberId } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ObjectId } = require('mongodb');

function serialize(row) {
    return {
        id: row._id.toString(),
        memberId: row.member_id,
        exerciseName: row.exercise_name,
        weight: row.weight,
        sets: row.sets,
        reps: row.reps,
        date: row.workout_date,
        notes: row.notes,
    };
}

async function resolveTargetMemberId(req, res, requestedMemberId) {
    if (req.user.role === 'customer') {
        return req.user.memberId;
    }
    if (!requestedMemberId) {
        res.status(400).json({ error: 'memberId is required' });
        return null;
    }
    const member = await findMemberByMemberId(requestedMemberId);
    if (!member) {
        res.status(404).json({ error: 'Member not found' });
        return null;
    }
    return requestedMemberId;
}

router.post('/', requireAuth, requireRole('admin', 'customer'), async (req, res) => {
    const { memberId, exerciseName, weight, sets, reps, date, notes } = req.body;

    const targetMemberId = await resolveTargetMemberId(req, res, memberId);
    if (!targetMemberId) return;

    if (!exerciseName || weight == null || sets == null || reps == null || !date) {
        return res.status(400).json({ error: 'Missing required workout fields' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    }
    const w = Number(weight), s = Number(sets), r = Number(reps);
    if (!Number.isFinite(w) || w < 0 || !Number.isInteger(s) || s <= 0 || !Number.isInteger(r) || r <= 0) {
        return res.status(400).json({ error: 'Invalid weight/sets/reps' });
    }

    const doc = {
        member_id: targetMemberId,
        exercise_name: exerciseName.trim(),
        weight: w,
        sets: s,
        reps: r,
        workout_date: date,
        notes: notes || '',
        created_at: new Date().toISOString(),
    };

    const result = await getDB().collection('workouts').insertOne(doc);
    doc._id = result.insertedId;
    res.status(201).json(serialize(doc));
});

router.get('/', requireAuth, requireRole('admin', 'customer'), async (req, res) => {
    const targetMemberId = await resolveTargetMemberId(req, res, req.query.memberId);
    if (!targetMemberId) return;

    const rows = await getDB()
        .collection('workouts')
        .find({ member_id: targetMemberId })
        .sort({ workout_date: -1, _id: -1 })
        .toArray();

    const lastWeightByExercise = {};
    for (const row of rows) {
        if (!(row.exercise_name in lastWeightByExercise)) {
            lastWeightByExercise[row.exercise_name] = row.weight;
        }
    }

    res.json({
        history: rows.map(serialize),
        lastWeightByExercise,
    });
});

router.put('/:id', requireAuth, requireRole('admin', 'customer'), async (req, res) => {
    let objectId;
    try {
        objectId = new ObjectId(req.params.id);
    } catch {
        return res.status(400).json({ error: 'Invalid workout id' });
    }

    const row = await getDB().collection('workouts').findOne({ _id: objectId });
    if (!row) return res.status(404).json({ error: 'Workout not found' });

    if (req.user.role === 'customer' && row.member_id !== req.user.memberId) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    const { exerciseName, weight, sets, reps, date, notes } = req.body;
    const update = {
        exercise_name: exerciseName ?? row.exercise_name,
        weight: weight ?? row.weight,
        sets: sets ?? row.sets,
        reps: reps ?? row.reps,
        workout_date: date ?? row.workout_date,
        notes: notes ?? row.notes,
    };

    await getDB().collection('workouts').updateOne({ _id: objectId }, { $set: update });
    const updated = await getDB().collection('workouts').findOne({ _id: objectId });
    res.json(serialize(updated));
});

router.delete('/:id', requireAuth, requireRole('admin', 'customer'), async (req, res) => {
    let objectId;
    try {
        objectId = new ObjectId(req.params.id);
    } catch {
        return res.status(400).json({ error: 'Invalid workout id' });
    }

    const row = await getDB().collection('workouts').findOne({ _id: objectId });
    if (!row) return res.status(404).json({ error: 'Workout not found' });

    if (req.user.role === 'customer' && row.member_id !== req.user.memberId) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    await getDB().collection('workouts').deleteOne({ _id: objectId });
    res.json({ ok: true });
});

module.exports = router;
