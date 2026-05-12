# ShopDesk

**Offline POS & retail management for small independent shops in Europe.**

Electron + React + SQLite — runs fully offline on Windows. No subscription, no cloud, your data stays on your PC.

## Features

- **POS Billing** — Add items with barcode scanner or click-to-add, line/cart discounts, automatic VAT calculation, 80mm thermal receipt printing.
- **Customer Credit / Tab** — Track per-customer credit, record payments, balance display, send email reminders for outstanding balances.
- **Inventory** — Add products with cost/sell price/VAT/stock, low-stock alerts, automatic deduction on every sale, stock-value reporting.
- **Daily Reports** — Total sales, revenue, cash in hand, profit/loss, VAT, top items, and monthly summaries.
- **Staff** — Employees, daily attendance (present/half/absent/leave + hours), automatic monthly salary calculation (fixed or hourly).
- **Settings** — Shop info, currency (€ default), default VAT %, receipt footer, optional SMTP for email reminders.

## Tech

- Electron 32 (Windows desktop shell)
- React 18 + Vite + React Router (UI)
- better-sqlite3 (synchronous local SQLite, WAL mode)
- nodemailer (SMTP credit reminders)

## Development

```bash
npm install
npm run dev
```

This runs Vite (renderer) on port 5173 and launches Electron pointing at it.

## Build for Windows

```bash
npm install
npm run build:win
```

Outputs an NSIS installer to `dist-electron/`.

## Data

The SQLite database lives at `%APPDATA%/ShopDesk/data/shopdesk.sqlite`.
Back up that file to back up the entire business.

## License

MIT
