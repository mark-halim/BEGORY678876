// Vercel serverless entry: all /api/* requests are routed here (see vercel.json).
require('dotenv').config();
module.exports = require('../app');
