# Restaurant Desktop User Guide

## Install and start

1. Run `restaurant-desktop-1.0.0-setup.exe` and follow the Windows installer.
2. Start **Restaurant Desktop** from the desktop shortcut or Start menu.
3. On first launch, create the restaurant administrator account. Use a unique username and a password of at least 12 characters. The app does not include a default password.
4. Sign in with that account. The app works offline and stores its database in the current Windows user's Electron application data folder.

## Prepare for service

1. In **Menu**, create categories, items, prices, and modifier groups.
2. In **Tables**, add the restaurant's tables and areas.
3. In **POS**, choose dine-in, takeaway, or delivery; add items and notes; then save the order.
4. Open **Cash register** and enter the counted opening float before taking cash payments.
5. In **Orders**, open an order to record full or partial payments, print a customer receipt, and complete a fully paid order.
6. A manager or administrator can refund recorded payments with a reason. To cancel an order with payments, refund all payments first. A manager or administrator can then cancel the open order with a reason.

Orders are not connected to inventory. Creating, editing, paying, completing, or cancelling an order never consumes ingredients or supplies.

## Inventory and purchases

- Add inventory items in **Inventory** and choose one base unit (for example `g`, `ml`, or `pcs`). The unit cannot change after stock or purchase history exists.
- Record manual increases, decreases, waste, or corrections with a note. Stock cannot be reduced below zero.
- In **Purchases**, select a supplier, add inventory lines and unit costs, and save the purchase as a draft.
- Select **Receive** only after the delivery arrives. Receiving increases stock once; repeating the receive action does not add it again.

## Expenses and reports

Managers and administrators can record operating expenses and view **Reports**. Report dates use the `Africa/Algiers` business-day boundary. Revenue counts completed orders; collected payments, refunds, expenses, and received purchase costs are shown separately. The reports do not calculate food cost or profit.

## Backups

The app creates automatic daily SQLite-safe backups and retains the latest seven daily copies. An administrator can use **Settings → Backup now** to choose another folder or an external drive. Keep a copy away from the computer to protect against device failure.

To restore, use **Settings → Restore from backup**, choose a Restaurant Desktop `.sqlite` backup, and confirm. The app creates a safety backup of its current database, validates the selected file, restores it, applies available migrations, and restarts. Sign in again after restart. Do not close the app while it is restoring.

## Printing

Choose **Print receipt** from an order. Windows opens its print dialog. Select an available printer and confirm. The receipt currently uses a generic restaurant heading; restaurant-specific branding can be added in a later settings phase.
