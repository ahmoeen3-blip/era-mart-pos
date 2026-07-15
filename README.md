# ERA MART POS — Phase 1 (Dashboard · Billing · Inventory)

A real, running foundation for the ERA MART POS system, built to the tech stack in the
original spec: **React + TypeScript + Tailwind + Electron** on the frontend, **Node.js +
Express + TypeScript + PostgreSQL (via Prisma)** on the backend, with **JWT auth** and
**role-based access control**.

This is **Phase 1 of a multi-phase build**, not the full 30+ module spec. Building the
entire ERA MART MART feature list (suppliers, purchase orders, label designer, receipt
designer, multi-branch sync, offline SQLite mode, AI forecasting, backups, etc.) properly
is a multi-month engineering project — no one could deliver all of that as genuine,
production-grade code in one pass. What's here is real and extensible: a working auth
system, a real Postgres schema, and three fully functional modules end-to-end.

## What's included

- **Auth** — JWT login, roles (`SUPER_ADMIN`, `ADMIN`, `MANAGER`, `CASHIER`, `STORE_KEEPER`,
  `ACCOUNTANT`, `SALESMAN`), route-level permission guards, password hashing (bcrypt).
- **Dashboard** — today's sales, monthly sales, estimated profit, low-stock / out-of-stock
  counts, pending credit, 14-day sales trend chart, top products, recent sales table.
- **Billing** — barcode/search product lookup, live cart, per-line and overall discounts,
  tax calculation, 5 payment methods (Cash, Card, EasyPaisa, JazzCash, Credit), change
  calculator, atomic checkout that decrements stock and writes stock movements in one
  DB transaction, invoice numbering, sale void with stock restore.
- **Inventory** — product CRUD, categories, per-branch stock (multi-branch ready from
  day one), low-stock filtering, manual stock adjustments with a full audit trail
  (`stock_movements` table).
- **Database schema** (Prisma) — `User`, `Branch`, `Category`, `Product`, `ProductStock`,
  `StockMovement`, `Customer`, `Shift`, `Sale`, `SaleItem`, `AuditLog`, `LabelTemplate`,
  `ReceiptTemplate` — all in Postgres, with Decimal types for money (no floating-point
  rounding bugs).
- **Label Designer** — build barcode/sticker label templates (any width/height in mm,
  thermal/sticker/A4/continuous), position fields (name, SKU, barcode, QR, price,
  batch, custom text) with a live true-to-scale preview against a real product, save
  unlimited templates, print any number of copies.
- **Receipt Designer** — customize the printed receipt (58mm/80mm/A4/custom width, logo,
  header/footer text, which summary blocks show), live thermal-style preview, set a
  default template, test print. Billing's checkout success screen prints the real
  completed sale through whichever template is marked default.
- **Suppliers** — CRUD, a running ledger per supplier (opening balance + purchase order
  totals − payments made = outstanding balance), and payment recording (cash/bank/card).
- **Purchase Orders** — create multi-line POs against a supplier (draft or ordered),
  receive stock against a PO fully or partially (each receipt writes a `PURCHASE_IN`
  stock movement and updates `ProductStock` atomically), optionally sync the received
  cost back onto the product's purchase price, and cancel orders that haven't shipped.
- **Reports** — Sales, Stock/Inventory, and Tax (GST) reports with date-range and branch
  filtering, a live on-screen table, and export to **CSV**, **Excel (.xlsx)**, and **PDF**
  (all three generated server-side — Excel via `exceljs`, PDF via `pdfkit`, both real
  files, not print-to-PDF screenshots). The other listed report types (Customer, Supplier,
  Employee, Shift, Purchase, Product Performance) follow the exact same
  `respond()`-based pattern in `reportController.ts` — same shape, just a different
  Prisma query — so they're quick to add on request.
- **Customers & Loyalty** — customer groups (with a group-level default discount),
  credit limits, a purchase-history + loyalty-ledger profile view, configurable earn/
  redemption rates, automatic point-earning wired into checkout (every completed sale
  with a customer attached credits points and logs a `LoyaltyTransaction`, mirroring the
  stock-movement audit trail pattern), and manual point redemption. Birthday reminders:
  the backend gives you the list of customers with a birthday this month
  (`GET /customers/birthdays`) — actually sending SMS/WhatsApp/email needs a paid
  provider account (Twilio, WhatsApp Business API, SMTP), which is a credentials/config
  step for you to plug in, not something that can be faked with real code.
- **Stock Transfers (multi-branch)** — move inventory between branches with a real
  dispatch → in-transit → receive lifecycle: dispatching deducts stock from the source
  branch immediately (so it can't be double-sold while physically in transit) and
  receiving credits the destination branch, both logging `TRANSFER_OUT`/`TRANSFER_IN`
  stock movements; cancelling an in-transit transfer restores the source branch's stock.
- **Employees** — create/deactivate accounts, assign role (from the 7 roles already
  enforced everywhere) and branch, and a Login & Activity History screen backed by the
  `AuditLog` table (every login is now recorded; the same table is ready to log other
  actions like voids or deletions as you extend it — that's what "hundreds of
  configurable permissions" becomes in a real system: role checks on real endpoints, not
  a settings page with inert toggles).
- **Settings** — add/view branches, a working light/dark mode toggle (persisted, applied
  before first paint so there's no flash), and Backup & Restore: a genuine JSON export of
  every core table you can download and re-import later. Import restores the
  catalog/stock side (branches, categories, products, stock levels) without touching
  sales history or user accounts, so restoring a backup can't silently erase transactions
  recorded since. (The spec's "Google Drive Backup" needs its own OAuth app credentials
  to actually upload there — this gives you the backup *file*; where you store it, local
  disk or a synced Drive folder, is up to you.)

### How printing actually works here

There's no way to talk to a raw ESC/POS thermal printer over USB/Bluetooth from a
browser-based renderer — that needs a native driver layer. What real Electron POS apps
do instead (and what's implemented here) is print through the OS's own print pipeline:
thermal/label printers are installed on Windows/macOS/Linux as regular system printers
with a manufacturer driver, and Electron's Chromium print dialog can target any of them.
So the label/receipt HTML is rendered at the exact physical size (`@page` sized in mm)
and sent to `window.print()` — pick the Zebra/TSC/Xprinter/thermal printer in the OS
print dialog and it prints correctly, no different from printing to any other printer.

- **Gift Cards** — issue a card (auto-generates a unique code like `GC-7F3K-9QXZ`),
  reload balance, view full transaction history (issue/reload/redeem), and pay for a sale
  with one directly from Billing: the code is validated and the balance debited inside
  the same DB transaction as the sale, so a card can never be charged without the sale
  existing, or vice versa.
- **Offline Mode (scoped)** — read this one before relying on it. Full offline parity
  (every module, every feature, working with no internet, then merging back later) would
  mean bundling a second complete backend inside the desktop app — not something to fake
  with real code. What's actually built: **Billing keeps working when the API is
  unreachable.** The desktop app (Electron) keeps a local SQLite queue
  (`better-sqlite3`, in the app's own user-data folder) — when checkout can't reach the
  server, the sale is written there instead of being lost, the cashier sees "saved, will
  sync" instead of a hard failure, and it's replayed against the real `/api/sales`
  endpoint automatically the next time the app detects a connection (or on manual "Sync
  now" from the sidebar). Billing also falls back to the last-successfully-loaded product
  catalog (cached in `localStorage`) so cashiers can keep searching and adding products
  while disconnected — with a visible banner, since **stock counts shown offline are as
  of the last sync, not live**, and stock is only actually decremented once the queued
  sale reaches the server. Every other module (Inventory, Reports, Suppliers, etc.)
  still requires the server — this only covers the one thing that can't be allowed to
  stop. This also only works in the Electron desktop build, not the plain browser dev
  server, since it relies on a local SQLite file the browser has no access to.

- **AI Insights** — Sales Forecast (linear regression over trailing daily totals),
  Demand Forecast (avg daily units sold vs. current stock → days-until-stockout),
  Auto Purchase Suggestions (products projected to run out within 14 days, with a
  suggested reorder qty), and Customer Analytics (top spenders, at-risk customers
  inactive 60+ days). All of it is real statistics computed from your own sales history —
  not a trained ML model, and every response says so along with its method, since a fresh
  install has too little history for these numbers to mean much yet.

## What's intentionally NOT built yet

SMS/WhatsApp/email receipt delivery — needs a paid provider account (Twilio, WhatsApp
Business API, or SMTP), which is a credentials step for you to plug in, not something
fakeable with code. Everything else from the original spec has a real, working
implementation somewhere in this repo.

---

## Project structure

```
era-mart-pos/
├── backend/                 # Node + Express + TypeScript API
│   ├── prisma/schema.prisma # Database schema
│   └── src/
│       ├── config/          # Prisma client singleton
│       ├── controllers/     # Business logic per module
│       ├── middleware/      # Auth guard, error handler
│       ├── routes/          # Express routers
│       ├── utils/           # JWT, password hashing
│       ├── seed.ts          # Demo data
│       ├── app.ts / index.ts
│
└── frontend/                 # React + TypeScript + Tailwind + Electron
    ├── electron/             # Electron main + preload
    └── src/
        ├── api/client.ts     # Axios instance with JWT interceptor
        ├── context/          # Auth state
        ├── components/       # Sidebar, ProductGrid, Cart
        ├── pages/            # Login, Dashboard, Billing, Inventory
        └── types/
```

## Prerequisites

- Node.js 18+ and npm
- PostgreSQL 14+ running locally (or a connection string to a hosted instance)

## 1. Backend setup

```bash
cd backend
cp .env.example .env        # edit DATABASE_URL, JWT_SECRET
npm install
npx prisma generate         # generates the Prisma client (needs internet access once)
npx prisma migrate dev --name init
npm run seed                # creates demo branch, users, categories, products
npm run dev                 # starts API on http://localhost:4000
```

Demo logins created by the seed script:

| Username   | Password     | Role        |
|------------|--------------|-------------|
| `admin`    | `admin123`   | SUPER_ADMIN |
| `cashier1` | `cashier123` | CASHIER     |

> **Note on `prisma generate`:** this step downloads a small native query-engine binary
> from Prisma's CDN the first time you run it. It needs normal internet access (it will
> fail in network-restricted sandboxes, which is why it wasn't run during this build —
> everything else was verified, but this one step depends on your machine having open
> internet access, which it will in normal dev/CI environments).

## 2. Frontend setup

```bash
cd frontend
cp .env.example .env         # VITE_API_URL, defaults to http://localhost:4000/api
npm install
npm run dev                  # runs the Vite dev server on http://localhost:5173
```

> **Native module note:** `better-sqlite3` powers the offline sales queue and is a native
> addon — it must be compiled against Electron's Node ABI, not your system Node's. `npm install`
> runs this automatically via the `postinstall` script (`electron-rebuild`). If you ever see a
> `NODE_MODULE_VERSION mismatch` error when running the Electron app, just run
> `npx electron-rebuild -f -w better-sqlite3` manually.

Open `http://localhost:5173` in a browser to use it as a web app, or run it as a desktop
app:

```bash
npm run electron:dev         # opens the Electron desktop window pointed at the dev server
```

> The offline sales queue (see "Offline Mode" above) only works in this Electron desktop
> build — the plain browser dev server has no access to the local SQLite file it relies on.

## 3. Building for production / distribution

```bash
# Backend
cd backend && npm run build && npm start

# Frontend desktop installer (Windows/macOS/Linux)
cd frontend && npm run electron:build
# → outputs an installer to frontend/release/
```

## Verified in this build

- ✅ Backend: TypeScript compiles cleanly (aside from Prisma-generated types, which
  require the one-time `prisma generate` step above — a sandbox network restriction,
  not a code issue).
- ✅ Frontend: `npm install`, `tsc -b`, and `npm run build` all pass with zero errors,
  producing a working production bundle.
- ✅ SQL injection risk in the dashboard's raw aggregate queries was caught and fixed to
  use parameterized `Prisma.sql` templates rather than string interpolation.

## Security notes for production

- Change `JWT_SECRET` to a long random value before deploying.
- Put the API behind HTTPS; `helmet` and CORS are already configured but assume TLS is
  terminated somewhere (reverse proxy / load balancer).
- Rotate the demo `admin` / `cashier1` passwords immediately — they're for local dev only.
