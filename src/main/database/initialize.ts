import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import migration from './migrations/0001_foundation.sql?raw'
import phase2Migration from './migrations/0002_menu_tables_orders.sql?raw'
import phase3Migration from './migrations/0003_payments_cash.sql?raw'
import phase4Migration from './migrations/0004_inventory_purchases.sql?raw'
import phase5Migration from './migrations/0005_expenses.sql?raw'
import phase6Migration from './migrations/0006_cash_tender_change.sql?raw'

const migrations = [
  { version: '0001_foundation', sql: migration },
  { version: '0002_menu_tables_orders', sql: phase2Migration },
  { version: '0003_payments_cash', sql: phase3Migration },
  { version: '0004_inventory_purchases', sql: phase4Migration },
  { version: '0005_expenses', sql: phase5Migration },
  { version: '0006_cash_tender_change', sql: phase6Migration }
]

export function initializeDatabase(databasePath: string): void {
  mkdirSync(dirname(databasePath), { recursive: true })
  const database = new Database(databasePath)
  try {
    database.pragma('journal_mode = WAL')
    database.pragma('foreign_keys = ON')
    database.exec(
      'CREATE TABLE IF NOT EXISTS "_AppMigration" ("version" TEXT PRIMARY KEY, "appliedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)'
    )
    for (const nextMigration of migrations) {
      const applied = database
        .prepare('SELECT 1 FROM "_AppMigration" WHERE "version" = ?')
        .get(nextMigration.version)
      if (!applied) {
        const apply = database.transaction(() => {
          database.exec(nextMigration.sql)
          database
            .prepare('INSERT INTO "_AppMigration" ("version") VALUES (?)')
            .run(nextMigration.version)
        })
        apply()
      }
    }
  } finally {
    database.close()
  }
}
