# Restaurant Desktop

Offline restaurant management for one Windows computer. Phases 1–5 provide the secure Electron foundation, SQLite database, first administrator setup, sign-in, role permissions, employee account management, menu and modifier setup, table management, POS order entry, payments, cash sessions, order finalization, receipt printing, inventory tracking, suppliers, purchase receiving, expenses, and database-backed reports.

The product specification is in [`../restaurant_desktop_app_spec.md`](../restaurant_desktop_app_spec.md).

## Technology

- Electron 44 with Electron Vite 6 for the desktop runtime and separate Main, Preload, and React builds.
- React 19 and TypeScript 5 for the interface; React Router handles first-run, login, and application routes.
- Tailwind CSS 4 is configured in Vite; the foundation UI uses a small local stylesheet for its desktop layout.
- Prisma ORM 7 with the `better-sqlite3` driver adapter stores data in a local SQLite file.
- Zod validates IPC input in the Main Process. Passwords use bcryptjs with a per-password salt.
- `electron-builder` creates a Windows NSIS installer.

## Requirements

- Windows 10 or Windows 11 (x64).
- Node.js 20.19+ or 22.12+ and npm.

## Install and run

From this directory (`restaurant-desktop`):

```powershell
npm install
npm run dev
```

On first launch, create the administrator with a unique username and a password of at least 12 characters. There is no bundled or shared default password. The database is created under Electron's per-user `userData` folder as `restaurant.sqlite`.

## Work on the source

To edit the app, install Git (or GitHub Desktop), Node.js 20.19+ or 22.12+, npm, and Python 3 for the integration checks. Clone the repository, then run:

```powershell
npm ci
npm run dev
```

Use `npm test` for the unit and SQLite integration checks. Use `npm run build:win` to build a Windows installer. The installer can be used without Git or Node.js; those are only needed to work on the source.

## Work on the source

To edit the app, install Git (or GitHub Desktop), Node.js 20.19+ or 22.12+, npm, and Python 3 for the integration checks. Clone the repository, then run:

```powershell
npm ci
npm run dev
```

Use `npm test` for the unit and SQLite integration checks. Use `npm run build:win` to build a Windows installer. The installer can be used without Git or Node.js; those are only needed to work on the source.

## Database and migrations

The Prisma schema is `prisma/schema.prisma`; the Prisma CLI configuration is `prisma.config.ts`. The app applies versioned SQL from `src/main/database/migrations` at startup, records applied versions in `_AppMigration`, and stores the database in Electron's user data directory. This startup migration runner supports packaged installs without a separate server or a Prisma CLI process.

After changing the Prisma schema:

```powershell
npm run prisma:migrate -- --name describe_change
npm run prisma:generate
```

Commit the resulting Prisma migration and add a corresponding versioned startup migration in `src/main/database/migrations` before shipping the schema change. The development migration command uses `file:./restaurant.db`; it does not touch an installed user's database.

## Build and package

```powershell
npm run typecheck
npm run build
npm run build:win
```

`build:win` creates a Windows NSIS installer in `dist`. The app uses a restricted Preload bridge; the renderer has no Node integration, filesystem access, SQLite access, or unrestricted IPC API.

## QA checks

```powershell
npm test
npm run lint
npm run typecheck
npm run build
npm run build:win
```

`npm test` runs Node built-in unit tests for money/payment/cash/stock calculations and role permissions, plus Python `sqlite3` integration checks for migrations, transactional purchase receiving, duplicate receiving, order/stock isolation, and backup/restore round trips. Python 3 is required for the integration suite. Interactive printer, logged-in UI, and clean-machine installer/update/uninstall checks are recorded in [`docs/RELEASE_QA_CHECKLIST.md`](docs/RELEASE_QA_CHECKLIST.md) and require a Windows device and real test account/printer.

User steps are in [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md); account, cash, database, and recovery guidance is in [`docs/ADMIN_GUIDE.md`](docs/ADMIN_GUIDE.md).

## Phase status

Phase 1 includes first-run administrator setup, salted password hashes, login/logout, Admin/Manager/Cashier access definitions, administrator-only employee creation/edit/deactivation/password reset, and audit events for authentication and employee changes.

Phase 2 includes category, menu item, modifier group, and modifier option management; active dine-in table management; and POS order entry for dine-in, takeaway, and delivery. Orders can be saved and edited while open, and the order history supports search and type, status, and date filters. Item, price, and modifier details are saved as order-line snapshots. Cashiers can enter orders and edit their own open orders; only Managers and Admins can manage the menu and tables or apply discounts. Prices and totals use integer minor units, with tax held at zero until tax settings are implemented.

Phase 3 includes partial/full payments by cash, card, or other method (without collecting card details); payment status derived from payment and refund records; Manager/Admin refunds with reasons; open/close cash sessions with expected-versus-counted drawer totals; reasoned order cancellation; and completion only after the balance is settled. Orders with payment history cannot be edited. Customer receipts use the Windows print dialog and a generic restaurant header until settings provide restaurant details.

Phase 4 includes inventory item setup, unit-safe stock thresholds, low-stock indicators, auditable manual increases/decreases/waste/corrections, supplier management, purchase drafts, and transactional receiving. Receiving creates purchase-linked stock movements; repeating the receive request is idempotent. Base units are locked after stock or purchase history exists. Inventory and purchase management are limited to Managers and Admins. Orders remain disconnected from stock.

Phase 5 includes auditable expense records and date-filtered reports. Revenue counts completed orders; collections and refunds are grouped by transaction date and payment method; purchases count when received; expenses count on their expense date. Report date boundaries use `Africa/Algiers`. Dashboard totals come from live database queries. Reports separate revenue, collections, refunds, expenses, and purchase costs, and stock movement quantities remain grouped by item and base unit. Expense, report, and dashboard data access follows role permissions; only Managers and Admins can add or edit expenses or view detailed reports.

Phase 6 adds calculation and permission unit tests, SQLite migration/workflow integration checks, SQLite-safe manual and daily backups, seven-day automatic backup retention, validated restore with a pre-restore safety copy and app restart, and user/admin/release guides. Clean-machine installation, interactive UI/printer checks, and update/uninstall data-retention checks are documented for release-device verification. The Windows NSIS package is unsigned unless a code-signing certificate is configured.

Inventory deductions are explicitly absent; orders do not write stock movements. Configurable receipt branding, backups, and session timeout remain for later phases.
