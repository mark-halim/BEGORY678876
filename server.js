require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { connectDB } = require('./db');
const authRoutes = require('./routes/auth');
const memberRoutes = require('./routes/members');
const workoutRoutes = require('./routes/workouts');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

// Trust the platform's reverse proxy (Render/Koyeb/Bonto/etc.) so
// express-rate-limit and secure cookies see the real client IP/protocol.
app.set('trust proxy', 1);

// -----------------------------------------------------------------------
// Security headers (CSP tuned to allow the CDN assets this site already
// uses — Tailwind, Google Fonts, Font Awesome — nothing else).
// -----------------------------------------------------------------------
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.tailwindcss.com'],
                // Buttons across the site use inline onclick="" handlers — without
                // explicitly allowing script-src-attr, helmet's default of 'none'
                // silently blocks every single one of them.
                scriptSrcAttr: ["'unsafe-inline'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
                styleSrcAttr: ["'unsafe-inline'"],
                fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
                imgSrc: ["'self'", 'data:', 'https://images.unsplash.com'],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                frameAncestors: ["'self'"],
                upgradeInsecureRequests: [],
            },
        },
        crossOriginEmbedderPolicy: false,
    })
);

app.use(express.json({ limit: '3mb' }));
app.use(cookieParser());

// -----------------------------------------------------------------------
// Rate limiting
// - Login: the sensitive one — brute-forcing admin IDs or member IDs must
//   be slow. 10 attempts per 15 minutes per IP.
// - General API: a looser ceiling so normal dashboard use is never
//   affected, but scripted abuse still gets throttled.
// -----------------------------------------------------------------------
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Please try again later.' },
});

const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.' },
});

app.use('/api/auth/login', loginLimiter);
app.use('/api/', apiLimiter);

// API routes — all authorization is enforced here, server-side.
app.use('/api/auth', authRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/workouts', workoutRoutes);
app.use('/api/admin', adminRoutes);

// Note: the dashboard HTML pages themselves are static and load-then-check
// (each page calls a protected API on init and redirects to the login page
// on 401). This is fine because they contain no data of their own; every
// actual piece of data is fetched from an /api/* route that enforces
// requireAuth/requireRole server-side — that's the real access-control
// boundary, per section 14 of the spec.
app.use(express.static(path.join(__dirname, 'public')));

// Fallback 404 for unknown API routes
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Generic error handler — never leak stack traces or internals to clients.
app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({ error: 'Internal server error' });
});

connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`BE GORY GYM server running on http://localhost:${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Failed to connect to MongoDB Atlas:', err.message);
        process.exit(1);
    });
