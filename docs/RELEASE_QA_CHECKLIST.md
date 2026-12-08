# Release QA Checklist

Record the app version, Windows edition/build, test account role, printer model, and result for each item. Automated checks cover calculation rules, role access data, SQLite migration/workflow integrity, receiving idempotency, stock isolation, and SQLite backup/restore. Mark only checks actually performed on the target Windows device as passed.

## Cashier workflows

- [ ] Create dine-in, takeaway, and delivery orders.
- [ ] Add modifiers, item notes, order notes, and discounts as permitted.
- [ ] Save and reopen an order; verify saved item names/prices remain stable after menu edits.
- [ ] Record an exact full payment, multiple partial payments, and a payment split across methods.
- [ ] Confirm overpayment is rejected and the balance updates correctly.
- [ ] Complete a fully paid order; confirm an unpaid or partially paid order cannot be completed.
- [ ] Print a receipt; disconnect or disable the printer and verify the order remains saved and can be printed later.

## Permissions and financial records

- [ ] Verify Cashier cannot use inventory, purchasing, expenses, reports, employee administration, or settings through direct UI navigation.
- [ ] Verify Cashier cannot refund, cancel orders, or apply discounts through Main Process APIs.
- [ ] Verify Manager can perform operational management and reports but cannot manage employees or administrator settings.
- [ ] Refund a cash payment and a non-cash payment with a reason; verify excess refunds are rejected.
- [ ] Cancel an unpaid order with a reason; verify a paid order requires full refund first.
- [ ] Open and close a cash session; reconcile expected versus counted cash and check the recorded difference.

## Inventory invariants

- [ ] Receive a purchase and verify stock increases once; retry receive and verify no second increase.
- [ ] Force a purchase receiving error and verify both stock and purchase status roll back.
- [ ] Record manual increase, decrease, waste, and correction; verify reasons, user, timestamp, and balance.
- [ ] Attempt to reduce stock below zero and verify rejection.
- [ ] Create, edit, pay, complete, and cancel orders; verify no stock quantity or stock movement changes.
- [ ] Verify stock quantities in different base units remain separate in reports.

## Backup and recovery

- [ ] Create a manual backup while the database is open; run SQLite integrity check on the backup.
- [ ] Restore a known backup and verify orders, payments, expenses, inventory, users, and audit history.
- [ ] Verify a pre-restore safety backup is created and the app restarts after restore.
- [ ] Verify daily backup creation and seven-copy retention; retain manual external-drive backups.

## Installer and Windows behavior

- [ ] Install the unsigned NSIS installer on a clean supported Windows 10/11 x64 machine.
- [ ] Launch the app, complete first-run setup, close and reopen, and verify persistence.
- [ ] Install a newer build over an existing install and verify existing user data and login survive.
- [ ] Uninstall and verify user data remains unless the operator explicitly removes it.
- [ ] Check shortcut creation, printer dialog behavior, and Windows Defender/SmartScreen prompts.
