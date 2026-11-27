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
