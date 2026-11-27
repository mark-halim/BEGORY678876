const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
    console.error(
        'FATAL: MONGODB_URI is not set. Add it to your .env file (or your host\'s ' +
        'Environment Variables) with your MongoDB Atlas connection string.'
    );
}

const client = MONGODB_URI ? new MongoClient(MONGODB_URI) : null;
let db = null;

async function connectDB() {
    if (db) return db;
    if (!client) throw new Error('MONGODB_URI is not set');
    await client.connect();
    db = client.db('gym_portal');

    // Helpful indexes — created once, safe to call every boot (no-op if they exist).
    await db.collection('members').createIndex({ member_id: 1 }, { unique: true });
    await db.collection('workouts').createIndex({ member_id: 1 });

    // One session per member per day, enforced by the database.
    await db.collection('sessions').createIndex({ member_id: 1, date: 1 }, { unique: true });

    console.log('Connected to MongoDB Atlas.');
    return db;
}

function getDB() {
    if (!db) throw new Error('Database not connected yet. Call connectDB() first.');
    return db;
}

// -----------------------------------------------------------------------
// Admin credentials
// The two admin IDs live only as bcrypt hashes on the server — never sent
// to, or derived from, the frontend. Backend is the sole source of truth
// for role determination (per spec section 15).
// -----------------------------------------------------------------------
const ADMIN_PLAINTEXT_IDS = [
    { key: 'admin1', id: '!SS!!ER@NM$^N^RK' },
    { key: 'admin2', id: 'M#R$KHALI&^M' },
];

const ADMIN_HASHES = ADMIN_PLAINTEXT_IDS.map(a => ({
    key: a.key,
    hash: bcrypt.hashSync(a.id, 10),
}));

function matchAdmin(inputId) {
    if (!inputId) return null;
    for (const admin of ADMIN_HASHES) {
        if (bcrypt.compareSync(inputId, admin.hash)) return admin.key;
    }
    return null;
}

async function findMemberByMemberId(memberId) {
    return getDB().collection('members').findOne({ member_id: memberId });
}

// -----------------------------------------------------------------------
// Subscription status helpers (computed dynamically — never stored)
// -----------------------------------------------------------------------
function daysBetween(dateStr) {
    const end = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffMs = end - today;
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function computeSubscription(endDate) {
    const remaining = daysBetween(endDate);
    let status;
    if (remaining < 0) status = 'EXPIRED';
    else if (remaining <= 7) status = 'EXPIRING_SOON';
    else status = 'ACTIVE';
    return { remainingDays: remaining, status };
}

module.exports = {
    connectDB,
    getDB,
    matchAdmin,
    findMemberByMemberId,
    computeSubscription,
};
