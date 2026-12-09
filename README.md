# KhataLedger — Money Transaction Manager (MERN)

A full-stack personal ledger to track money lent to people, money to be received, and repayments — built with **MongoDB, Express.js, React.js, and Node.js (JavaScript only)**.

---

## Features

- **JWT Authentication**: Private per-user ledgers with registration, login, and user settings (including configurable overdue threshold).
- **Transaction Entry & Person Autocomplete**:
  - Statuses: `Lend`, `To Be Received`, and `Received`.
  - Date auto-filled with today's date (editable).
  - Case- and whitespace-insensitive person deduplication (`"Ram"` vs `"ram "` resolve to the same person via `normalizedName` + unique compound index `{ user, normalizedName }`).
  - Typing a person's name suggests existing people with their current outstanding balance; selecting one loads their full transaction history right beside the form.
- **Full & Partial Repayments**:
  - Mark any `Lend` or `To Be Received` entry as received (full or partial).
  - Repayments create linked `Received` transactions so all balances, monthly charts, and repayment histories stay 100% derived from transactions and never go out of sync.
- **Dashboard & Overdue Tracking**:
  - Total Lent, Total Received, Total Outstanding, Recovery Rate %, Pending People count, Top People by Outstanding, Recent Transactions, and Overdue / Old Pending entries (configurable days threshold).
- **Monthly Analytics (Recharts)**:
  - Month-wise Lent vs Received (Bar Chart)
  - Month-wise Outstanding Trend (Line Chart with prior-year carry-forward)
  - Year selector & optional per-person filter
- **Search, Filters & CSV Export**:
  - Filter by person, status, date range, amount range, or search remark/person.
  - Export filtered transactions to CSV.
- **Currency Formatting**: All amounts formatted in **NPR (`Rs.`)** with South Asian digit grouping.

---

## Project Structure

```
Transaction Manager/
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/db.js
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── scripts/seed.js
│   │   └── utils/
│   └── tests/api.test.js
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── api/client.js
        ├── components/
        ├── context/AuthContext.jsx
        ├── pages/
        └── utils/format.js
```

---

## Setup & Run Instructions

### Prerequisites
- **Node.js** v18+ (tested on v22.20.0)
- **MongoDB** (local MongoDB Community Server or MongoDB Atlas connection string)

### 1. Backend Setup
```bash
cd backend
npm install
```

Create `backend/.env` (copy from `backend/.env.example`):
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/money_transaction_manager
JWT_SECRET=your_strong_secret_key
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
DEFAULT_OVERDUE_DAYS=30
```

Seed sample data (creates demo user `demo@khataledger.com` / `demo1234`, 6 people, and 20 transactions):
```bash
npm run seed
```

Start the backend server:
```bash
npm run dev
# or for production: npm start
```

Run backend API tests (uses `mongodb-memory-server`, no external MongoDB required):
```bash
npm test
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://localhost:5000` automatically.

---

## REST API Endpoints

### Health
- `GET /api/health` — Server health check

### Authentication
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Login and receive JWT
- `GET /api/auth/me` — Get authenticated user profile *(Protected)*
- `PATCH /api/auth/settings` — Update user name / `overdueDaysThreshold` *(Protected)*

### People *(All Protected)*
- `GET /api/people` — List people with computed `totalLent`, `totalReceived`, `outstandingBalance`, `transactionCount` (supports `?q=` and `?pendingOnly=true`)
- `POST /api/people` — Create a person (prevents case/whitespace duplicates)
- `GET /api/people/:id` — Get person summary & full transaction history (newest first)
- `PATCH /api/people/:id` — Update person's name, phone, or notes
- `DELETE /api/people/:id` — Delete person (`?force=true` cascades transactions)

### Transactions *(All Protected)*
- `GET /api/transactions` — List transactions with filters (`search`, `personId`, `status`, `startDate`, `endDate`, `minAmount`, `maxAmount`, `page`, `limit`, `sortBy`, `sortOrder`)
- `POST /api/transactions` — Create transaction (auto-creates person if new name)
- `PATCH /api/transactions/:id` — Update transaction
- `DELETE /api/transactions/:id` — Delete transaction
- `POST /api/transactions/:id/repay` — Record full or partial repayment (`Received` linked to pending entry)
- `GET /api/transactions/export` — Export filtered transactions as CSV

### Dashboard & Analytics *(All Protected)*
- `GET /api/dashboard` — Totals, recovery rate, top pending people, recent transactions, overdue entries (`?overdueDays=N`)
- `GET /api/dashboard/monthly` — Month-wise lent vs received & outstanding trend (`?year=YYYY&personId=...`)
