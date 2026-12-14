# Acrocare — Counselling Scheduling System

A full-stack web application for managing counselling appointments in an academic institution.

## Stack
- **Frontend**: React 18 + Vite, Recharts, Axios
- **Backend**: Node.js + Express
- **Database**: PostgreSQL 15
- **Cache / Pub-Sub**: Redis 7
- **Real-time**: WebSocket (ws)
- **Auth**: JWT (access + refresh tokens)
- **Containerisation**: Docker Compose

## Features
1. **Student Portal** — Browse counsellors, book appointments, manage cancellations, join waitlist
2. **Counsellor Portal** — Manage availability slots, start/end sessions, log wellness notes
3. **Admin Portal** — Full user management, counsellor management, appointment oversight, analytics
4. **Waitlist System** — Auto-matching when slots open; offer → accept/decline flow
5. **Adaptive Buffer Times** — Per-counsellor buffer auto-calculated from historical overrun data
6. **Real-time Notifications** — WebSocket push + persistent notification inbox
7. **Session Overrun Detection** — Background worker escalates sessions that exceed scheduled time

## Quick Start

```bash
# 1. Start infrastructure
docker-compose up -d

# 2. Install & configure server
cd server
npm install
cp .env.example .env   # Edit DATABASE_URL, REDIS_URL, JWT_SECRET, etc.

# 3. Run migrations & seed
node database/migrations/runner.js
node database/seeds/seed.js

# 4. Start server
npm run dev

# 5. Start client (new terminal)
cd ../client
npm install
npm run dev    # http://localhost:5173
```

## Seed Accounts (after running seed.js)
| Role       | Email                      | Password          |
|------------|----------------------------|-------------------|
| Admin      | admin@acrocare.edu         | Admin@123456      |
| Counsellor | dr.sharma@acrocare.edu     | Counsellor@123456 |
| Student    | student1@acrocare.edu      | Student@123456    |

## Project Structure
```
acrocare/
├── docker-compose.yml
├── client/src/
│   ├── pages/admin/           # AdminDashboard, Users, Counsellors, Appointments
│   ├── pages/counsellor/      # Dashboard, Availability, Sessions, Wellness
│   ├── pages/student/         # Dashboard, Booking, CounsellorList, Appointments, Waitlist
│   ├── components/            # UI components, Navbar
│   ├── context/               # Auth, Notifications, WebSocket
│   └── services/api.js        # All API endpoints
└── server/
    ├── routes/                # admin, appointments, auth, counsellors, sessions, waitlist, wellness
    ├── services/              # analytics, booking, notification, session, wellness
    ├── workers/               # overrunDetector, waitlistMatcher
    ├── middleware/            # auth, rbac, rateLimiter, validate
    ├── websocket/wsServer.js
    ├── database/migrations/   # 001–011 SQL migrations
    └── server.js
```
