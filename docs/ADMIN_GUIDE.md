# Restaurant Desktop Administrator Guide

## Accounts and access

Create the first administrator during first run. Add later team accounts in **Employees**. Passwords must contain at least 12 characters. Deactivate departed staff instead of deleting them; historical records retain their user references.

| Role | Access |
| --- | --- |
| Admin | All modules, employee management, reports, and backup/restore |
| Manager | Menu, tables, orders, inventory, purchases, expenses, and reports; no employee management or administrator settings |
| Cashier | POS, tables, orders, payments, and cash register; no inventory, purchases, expenses, reports, or settings |

Refunds and order cancellation require Admin or Manager access. Discounts, menu, tables, stock changes, purchase receiving, and expense edits are checked in the Main Process as well as the interface.

## Cash controls

- Open a cash session with a counted starting balance.
- Record drawer additions and withdrawals with a reason.
- Cash payments and cash refunds require an open cash session.
- Close the session with the counted balance. The app stores expected cash and the difference at close; closed sessions are retained.
- Card is a recording method only. The app never requests or stores a card number, CVV, or other card credentials.

## Database location and upgrades

The live SQLite database is stored under Electron's `app.getPath('userData')` folder for the signed-in Windows account, outside the application installation directory. Keep the same Windows profile and do not delete this folder when updating the app.

Use the Windows installer to install a newer version. The installer uses the same application ID and user-data location. The release checklist requires confirmation that normal update and uninstall paths preserve user data on a clean Windows machine; those machine-level checks must be completed before distribution.

## Backup and restore

Daily backups are stored under the app's user-data `backups` folder. Seven daily copies are retained. Manual backups can target an external drive. The backup operation uses SQLite's online backup API so it can capture a consistent database while the app is running.

Before restore, the app creates a pre-restore backup, validates the selected SQLite database, swaps the database, runs startup migrations, and restarts. Keep a separate copy of the pre-restore safety backup until you confirm the restored records. Restore the safety copy through the same **Settings** workflow if the selected backup was not the intended one.

## Troubleshooting

- **Cash payment rejected:** Open a cash session in **Cash register**.
- **Purchase would overfill stock:** Review the quantity and current base-unit stock before receiving.
- **Restore is rejected:** Select a SQLite backup created by Restaurant Desktop and confirm it is readable. The current database is not replaced until validation and the safety backup succeed.
- **Printer is unavailable:** The order remains saved. Check that a Windows printer is installed and selectable, then print the receipt again.
- **Database will not open:** Do not remove the user-data folder. Preserve it and its backups before seeking recovery assistance.
