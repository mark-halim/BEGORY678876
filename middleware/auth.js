const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.SESSION_SECRET || process.env.JWT_SECRET;
if (!JWT_SECRET) {
    throw new Error('SESSION_SECRET (or JWT_SECRET) must be set');
}
const COOKIE_NAME = 'gym_session';

function signToken(payload) {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
}

function setSessionCookie(res, token) {
    res.cookie(COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 12 * 60 * 60 * 1000,
    });
}

function clearSessionCookie(res) {
    res.clearCookie(COOKIE_NAME);
}

function requireAuth(req, res, next) {
    const token =
        req.cookies?.[COOKIE_NAME] ||
        (req.headers.authorization?.startsWith('Bearer ')
            ? req.headers.authorization.slice(7)
            : null);

    if (!token) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired session' });
    }
}

function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
        }
        next();
    };
}

module.exports = {
    signToken,
    setSessionCookie,
    clearSessionCookie,
    requireAuth,
    requireRole,
    COOKIE_NAME,
};
