// Pure helpers for monthly training sessions (no DB access, easy to test).
const TZ = process.env.GYM_TIMEZONE || 'Africa/Cairo';

function todayStr(now = new Date()) {
    // en-CA formats as YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
}

function isValidDate(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    const [y, m, d] = str.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidMonth(str) {
    return typeof str === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(str);
}

// Number of days in a YYYY-MM month: 28/29/30/31 -> the session quota.
function daysInMonth(month) {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function summarize(month, dates) {
    const days = [...new Set(dates)].filter(d => d.startsWith(month + '-')).sort();
    const total = daysInMonth(month);
    return {
        month,
        total,
        used: days.length,
        remaining: Math.max(total - days.length, 0),
        days,
    };
}

const WINDOW_DAYS = 30;

function addDays(dateStr, n) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// The 30-day window of a subscription: start date + 29 days.
function windowFor(startDate) {
    return { start: startDate, end: addDays(startDate, WINDOW_DAYS - 1), total: WINDOW_DAYS };
}

function summarizeWindow(startDate, dates) {
    const w = windowFor(startDate);
    const days = [...new Set(dates)].filter(d => d >= w.start && d <= w.end).sort();
    return {
        start: w.start,
        end: w.end,
        total: w.total,
        used: days.length,
        remaining: Math.max(w.total - days.length, 0),
        days,
    };
}

module.exports = { todayStr, isValidDate, isValidMonth, daysInMonth, summarize, addDays, windowFor, summarizeWindow, WINDOW_DAYS };
