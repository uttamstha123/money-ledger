# KhataLedger — System Architecture

KhataLedger is a full-stack **MERN** (MongoDB, Express.js, React.js, Node.js) personal money transaction manager built in **JavaScript** with a **mobile-first Progressive Web App (PWA)** frontend and a **RESTful JSON API** backend.

---

## 1. High-Level System Overview

```mermaid
flowchart LR
  subgraph Client["Frontend (React 18 + Vite + PWA)"]
    UI["Mobile-App Shell (540px frame)\nBottom Tab Bar + FAB + Bottom Sheets"]
    Ctx["Contexts\nAuthContext · ThemeContext · ToastProvider"]
    SW["PWA Layer\nmanifest.webmanifest · sw.js"]
    Axios["Axios Client (/api)\nJWT Bearer Interceptor"]
  end

  subgraph Proxy["Dev Proxy / Hosting"]
    Vite["Vite Dev Server (:5173)\nProxies /api -> :1111"]
  end

  subgraph Server["Backend (Node.js + Express 4)"]
    App["app.js\nhelmet · cors · json · morgan"]
    AuthMW["protect middleware\nJWT verification"]
    Routes["REST Routes\n/auth · /people · /transactions · /dashboard"]
    Calc["ledgerCalc.js\nDerived balances & settlement state"]
    Err["errorHandler.js\n11000 · ValidationError · CastError"]
  end

  subgraph DB["MongoDB (Atlas / Local)"]
    Users[("users")]
    People[("people")]
    Tx[("transactions")]
  end

  UI --> Ctx
  UI --> Axios
  Axios --> Vite --> App
  App --> Routes
  Routes --> AuthMW --> Calc
  Routes --> Users
  Routes --> People
  Routes --> Tx
  App --> Err
```

---

## 2. Backend Architecture (`backend/`)

### Directory Layout
- [src/server.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/server.js) — Loads `.env`, connects to MongoDB via [src/config/db.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/config/db.js), and binds Express to `0.0.0.0:PORT` (allowing both `localhost` and LAN access).
- [src/app.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/app.js) — Express application factory (`createApp()`), separated from `server.js` so integration tests can mount the app without opening a fixed port.
- [src/middleware/auth.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/middleware/auth.js) — `protect` middleware verifying `Authorization: Bearer <token>` via `jsonwebtoken` and attaching `req.user`.
- [src/middleware/errorHandler.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/middleware/errorHandler.js) — Centralized `notFoundHandler` and `errorHandler` translating MongoDB duplicate key errors (`11000`), Mongoose `ValidationError`, and `CastError` into consistent JSON responses.

### Data Models & Indexing

1. **User** ([User.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/models/User.js))
   - Fields: `name`, `email` (unique, lowercase), `passwordHash` (`select: false`), `overdueDaysThreshold` (default `30`).
   - Password hashing via `bcryptjs` (`comparePassword` instance method).

2. **Person** ([Person.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/models/Person.js))
   - Fields: `user` (ref `User`), `name`, `normalizedName`, `phone`, `notes`.
   - **Deduplication**: `pre('validate')` hook runs `cleanDisplayName` and `normalizeName` (trims, collapses internal whitespace, lowercases). A compound unique index `{ user: 1, normalizedName: 1 }` prevents duplicate contacts like `"Ram"` vs `"ram "` at the database level.

3. **Transaction** ([Transaction.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/models/Transaction.js))
   - Fields: `user` (ref `User`), `person` (ref `Person`), `amount` (`> 0`), `remark`, `status` (`"Borrow" | "Paid" | "To Be Received" | "Received"`), `date` (original transaction date), `settlementDate` (nullable, stored on `Paid` / `Received` entries), `parentTransaction` (nullable self-reference to `Transaction`).
   - Indexes: `{ user: 1, date: -1, createdAt: -1 }` and `{ user: 1, person: 1, date: -1 }`.

### Two-Flow Accounting & Single-Source-of-Truth Calculations
All balances are **computed dynamically from `Transaction` documents** in [ledgerCalc.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/utils/ledgerCalc.js) and MongoDB aggregation pipelines — never stored as mutable balance fields:

- **Payable Flow (Money I owe)**:
  - `pendingToPay = max(0, sum(Borrow) - sum(Paid))`
- **Receivable Flow (Money owed to me)**:
  - `pendingToReceive = max(0, sum(To Be Received) - sum(Received))`
- **Net Position**:
  - `netPosition = pendingToReceive - pendingToPay` (positive = owed to me; negative = I owe)
- **Partial & Full Settlements**:
  - `POST /api/transactions/:id/settle` validates that `amount <= remainingAmount` of the target `Borrow` or `To Be Received` entry, then creates a child `Paid` or `Received` transaction referencing `parentTransaction` with its own `settlementDate`.
  - `attachSettlementDetails()` aggregates child settlements to compute `settledAmount`, `remainingAmount`, `settlementState` (`Pending`, `Partial`, `Paid`, `Received`), and `latestSettlementDate` on demand.

### REST API Layer
- **Auth** ([authRoutes.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/routes/authRoutes.js)): `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/settings`.
- **People** ([personRoutes.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/routes/personRoutes.js)): CRUD + `/api/people/:id` returning computed person summary and newest-first transaction history.
- **Transactions** ([transactionRoutes.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/routes/transactionRoutes.js)): Filtered/paginated listing, create (auto-resolving/creating `Person`), update, delete (safely unlinking child `parentTransaction` refs), `/:id/settle`, and RFC-4180 CSV export (`/api/transactions/export`).
- **Dashboard & Analytics** ([dashboardRoutes.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/src/routes/dashboardRoutes.js)):
  - `/api/dashboard`: Totals (`totalToPay`, `totalToReceive`, `totalPaid`, `totalReceived`, `netPosition`), `topToReceivePeople`, `topToPayPeople`, `recentTransactions`, and `overdueEntries` filtered by configurable `overdueDays`.
  - `/api/dashboard/monthly`: 12-month series (`borrow`, `paid`, `toBeReceived`, `received`, `netPositionEndOfMonth`) with prior-year carry-forward balances and optional `personId` filter.

### Testing
- [tests/api.test.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/backend/tests/api.test.js) runs end-to-end HTTP tests against `createApp()` using Node's `node:test` runner and `mongodb-memory-server`.

---

## 3. Frontend Architecture (`frontend/`)

### Mobile-First App Shell & PWA
- **App Frame** ([Layout.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/Layout.jsx), [index.css](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/index.css)):
  - Centered `540px` app-width container on desktop with a frosted-glass sticky header and a fixed **5-slot bottom tab bar** (`Home`, `Activity`, center `+` Quick-Add FAB, `People`, `Insights`).
- **PWA** ([manifest.webmanifest](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/public/manifest.webmanifest), [sw.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/public/sw.js), [index.html](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/index.html)):
  - Standalone display mode, `192x192` & `512x512` PNG icons, SVG icon, app-shell caching service worker, and an animated launch splash screen in [App.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/App.jsx).

### State & Cross-Cutting Concerns
- **Auth** ([AuthContext.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/context/AuthContext.jsx)): Manages JWT token in `localStorage`, auto-hydrates `/auth/me`, and listens for `auth:expired` events from Axios.
- **Theme** ([ThemeContext.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/context/ThemeContext.jsx)): Tracks `prefers-color-scheme` (`system` default) with manual light/dark toggle persisted in `localStorage` and synced to `data-theme` + `<meta name="theme-color">`.
- **API Client** ([client.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/api/client.js)): Axios instance targeting `/api` (proxied by [vite.config.js](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/vite.config.js) to the backend), attaching Bearer tokens and normalizing error messages.

### UI Components & Pages
- **Bottom Sheets & Dialogs**: [Modal.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/Modal.jsx), [ConfirmDialog.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/ConfirmDialog.jsx), [TransactionFormModal.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/TransactionFormModal.jsx), [RepayModal.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/RepayModal.jsx).
- **Interactive Cards & Skeletons**: [SwipeableTransactionCard.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/SwipeableTransactionCard.jsx) (swipe-left actions + 480ms long-press action sheet), [PersonAutocomplete.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/PersonAutocomplete.jsx), [Skeleton.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/components/Skeleton.jsx).
- **Pages**:
  - [DashboardPage.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/pages/DashboardPage.jsx) — Net position hero card, settled totals, overdue entries, top pending people on each side, and recent activity.
  - [TransactionsPage.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/pages/TransactionsPage.jsx) — Search, status chips, filter bottom sheet, pagination, and CSV download.
  - [PeoplePage.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/pages/PeoplePage.jsx) & [PersonDetailPage.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/pages/PersonDetailPage.jsx) — Contact directory, net balance per person, and status-filtered history.
  - [AnalyticsPage.jsx](file:///c:/Users/sunit/OneDrive/Documents/Uttam%20Files/Transaction%20Manager/frontend/src/pages/AnalyticsPage.jsx) — Recharts Bar Charts (`Borrow vs Paid`, `To Be Received vs Received`) and Line Chart (`Net Position Trend`).
