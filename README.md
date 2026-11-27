# Gym Portal

A gym management web app with a member portal, workout tracking and an admin dashboard.

## Features

- **Member portal:** members sign in, log workouts (exercise, weight, sets, reps, date, notes) and review their history.
- **Admin dashboard:** admins manage members and view and edit workout records.
- **Role-based access:** separate customer and admin roles enforced on the server for every route.
- **Security:** bcrypt password hashing, JWT sessions in cookies, Helmet security headers, and rate limiting on the API.

## Stack

- Node.js and Express 5
- MongoDB (official driver)
- Vanilla HTML/CSS front end served from `public/`
- bcryptjs, jsonwebtoken, helmet, express-rate-limit

## Run locally

Requires Node.js and a MongoDB database (MongoDB Atlas works).

```bash
npm install
cp .env.example .env    # set JWT_SECRET and MONGODB_URI
npm start
```

Use a long random `JWT_SECRET`. Anyone who has it can forge admin sessions.

## Project layout

```
server.js        app setup, security middleware, routes
db.js            MongoDB connection and helpers
routes/          auth, members, workouts, admin
middleware/      authentication and role checks
public/          portal pages and styles
```

Built by [Mark Halim](https://github.com/markhalim641-sys).

## Monthly training sessions

Every trainee gets one session per calendar day of the month (28/29/30/31). The captain (admin) logs a session per trainee per day from the admin dashboard (one per day max, enforced by a unique DB index). Trainees see used / remaining / total and a calendar of attended days in the member portal. API: `GET /api/sessions/me`, `POST /api/sessions`, `DELETE /api/sessions`, `GET /api/sessions/member/:id`, `GET /api/sessions/day`.

## Deploying on Vercel

`api/index.js` + `vercel.json` expose the Express app as a serverless function and `public/` is served statically. Set the `MONGODB_URI` (MongoDB Atlas, allow access from `0.0.0.0/0`) and `SESSION_SECRET` and `ADMIN_IDS` (comma-separated admin login IDs) environment variables in the Vercel project settings.
