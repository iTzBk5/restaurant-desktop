import sqlite3
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS = [
    ROOT / "src/main/database/migrations/0001_foundation.sql",
    ROOT / "src/main/database/migrations/0002_menu_tables_orders.sql",
    ROOT / "src/main/database/migrations/0003_payments_cash.sql",
    ROOT / "src/main/database/migrations/0004_inventory_purchases.sql",
    ROOT / "src/main/database/migrations/0005_expenses.sql",
    ROOT / "src/main/database/migrations/0006_cash_tender_change.sql",
]


def apply_migrations(connection: sqlite3.Connection) -> None:
    for migration in MIGRATIONS:
        connection.executescript(migration.read_text(encoding="utf-8"))


class DatabaseWorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        apply_migrations(self.db)
        self.db.execute(
            'INSERT INTO "User" (id,name,username,passwordHash,role,updatedAt) VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
            ("user-1", "Test Manager", "manager", "not-a-real-password-hash", "MANAGER"),
        )
        self.db.execute(
            'INSERT INTO "Ingredient" (id,name,baseUnit,stockQuantityBase,minimumStockBase,updatedAt) VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
            ("ingredient-1", "Flour", "g", 500, 100),
        )
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()

    def create_draft_purchase(self) -> str:
        self.db.execute(
            'INSERT INTO "Purchase" (id,createdById,status,totalMinor) VALUES (?,?,?,?)',
            ("purchase-1", "user-1", "DRAFT", 250),
        )
        self.db.execute(
            'INSERT INTO "PurchaseItem" (id,purchaseId,ingredientId,quantityBase,unitCostMinor,lineTotalMinor) VALUES (?,?,?,?,?,?)',
            ("line-1", "purchase-1", "ingredient-1", 250, 1, 250),
        )
        return "purchase-1"

    def receive_purchase(self, purchase_id: str) -> bool:
        purchase = self.db.execute(
            'SELECT status FROM "Purchase" WHERE id=?', (purchase_id,)
        ).fetchone()
        if purchase["status"] == "RECEIVED":
            return False
        if purchase["status"] != "DRAFT":
            raise ValueError("Only draft purchases can be received")
        with self.db:
            lines = self.db.execute(
                'SELECT ingredientId,quantityBase FROM "PurchaseItem" WHERE purchaseId=?',
                (purchase_id,),
            ).fetchall()
            for index, line in enumerate(lines):
                self.db.execute(
                    'UPDATE "Ingredient" SET stockQuantityBase=stockQuantityBase+? WHERE id=?',
                    (line["quantityBase"], line["ingredientId"]),
                )
                self.db.execute(
                    'INSERT INTO "StockMovement" (id,ingredientId,createdById,quantityDeltaBase,reason,referenceType,referenceId,note) VALUES (?,?,?,?,?,?,?,?)',
                    (f"movement-{index}", line["ingredientId"], "user-1", line["quantityBase"], "PURCHASE", "PURCHASE", purchase_id, "Received purchase"),
                )
            self.db.execute(
                'UPDATE "Purchase" SET status="RECEIVED",receivedAt=CURRENT_TIMESTAMP WHERE id=? AND status="DRAFT"',
                (purchase_id,),
            )
        return True

    def test_purchase_receive_is_atomic_and_idempotent(self) -> None:
        purchase_id = self.create_draft_purchase()
        self.assertTrue(self.receive_purchase(purchase_id))
        self.assertFalse(self.receive_purchase(purchase_id))
        stock = self.db.execute('SELECT stockQuantityBase FROM "Ingredient" WHERE id=?', ("ingredient-1",)).fetchone()[0]
        movements = self.db.execute('SELECT COUNT(*) FROM "StockMovement" WHERE referenceId=?', (purchase_id,)).fetchone()[0]
        self.assertEqual(stock, 750)
        self.assertEqual(movements, 1)

    def test_failed_receiving_rolls_back_stock_and_status(self) -> None:
        purchase_id = self.create_draft_purchase()
        self.db.executescript("CREATE TRIGGER reject_movement BEFORE INSERT ON StockMovement BEGIN SELECT RAISE(ABORT,'forced movement failure'); END;")
        with self.assertRaises(sqlite3.IntegrityError):
            self.receive_purchase(purchase_id)
        stock = self.db.execute('SELECT stockQuantityBase FROM "Ingredient" WHERE id=?', ("ingredient-1",)).fetchone()[0]
        status = self.db.execute('SELECT status FROM "Purchase" WHERE id=?', (purchase_id,)).fetchone()[0]
        self.assertEqual(stock, 500)
        self.assertEqual(status, "DRAFT")

    def test_order_status_changes_do_not_write_stock_movements(self) -> None:
        for order_id, order_type in [("order-1", "DINE_IN"), ("order-2", "TAKEAWAY"), ("order-3", "DELIVERY")]:
            self.db.execute(
                'INSERT INTO "Order" (id,orderNumber,type,createdById,status,subtotalMinor,totalMinor,updatedAt) VALUES (?,?,?,?,?,?,?,CURRENT_TIMESTAMP)',
                (order_id, order_id, order_type, "user-1", "OPEN", 500, 500),
            )
            self.db.execute('UPDATE "Order" SET status="COMPLETED",completedAt=CURRENT_TIMESTAMP WHERE id=?', (order_id,))
        stock = self.db.execute('SELECT stockQuantityBase FROM "Ingredient" WHERE id=?', ("ingredient-1",)).fetchone()[0]
        order_movement_links = self.db.execute('PRAGMA foreign_key_list("Order")').fetchall()
        self.assertEqual(stock, 500)
        self.assertFalse(any("StockMovement" in str(tuple(row)) for row in order_movement_links))
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM "StockMovement"').fetchone()[0], 0)

    def test_sqlite_backup_and_restore_round_trip(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            backup_path = Path(directory) / "restaurant.sqlite"
            destination = sqlite3.connect(backup_path)
            self.db.backup(destination)
            destination.close()
            restored = sqlite3.connect(backup_path)
            integrity = restored.execute("PRAGMA integrity_check").fetchone()[0]
            count = restored.execute('SELECT COUNT(*) FROM "Ingredient"').fetchone()[0]
            restored.close()
            self.assertEqual(integrity, "ok")
            self.assertEqual(count, 1)


if __name__ == "__main__":
    unittest.main()

