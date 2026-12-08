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


