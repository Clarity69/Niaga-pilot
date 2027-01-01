import subprocess
import unittest

from pg import TempPostgres

BIZ = "00000000-0000-4000-8000-0000000000b1"
OTHER = "00000000-0000-4000-8000-0000000000b2"
USER = "00000000-0000-4000-8000-0000000000a1"
PRODUCT = "00000000-0000-4000-8000-0000000000c1"
SUPPLIER = "00000000-0000-4000-8000-0000000000d1"
PO = "00000000-0000-4000-8000-0000000000e1"

FIXTURE = f"""
truncate public.businesses, auth.users cascade;
insert into auth.users (id) values ('{USER}');
insert into public.businesses (id, name, city, owner_id) values
  ('{BIZ}', 'Usaha A', 'Bontang', '{USER}'), ('{OTHER}', 'Usaha B', 'Bontang', '{USER}');
insert into public.profiles (id, business_id, full_name, role) values ('{USER}', '{BIZ}', 'Tes', 'owner');
insert into public.suppliers (id, business_id, name) values ('{SUPPLIER}', '{BIZ}', 'Pemasok');
insert into public.products (id, business_id, supplier_id, sku, name, category, price, cost, stock, min_stock, unit)
  values ('{PRODUCT}', '{BIZ}', '{SUPPLIER}', 'A01', 'Arem', 'Arem-arem', 7000, 4000, 2, 10, 'pcs');
insert into public.purchase_orders (id, business_id, supplier_id, status, total) values ('{PO}', '{BIZ}', '{SUPPLIER}', 'sent', 120000);
insert into public.po_items (business_id, po_id, product_id, qty, unit_cost) values ('{BIZ}', '{PO}', '{PRODUCT}', 30, 4000);
"""


class ReceivePurchaseOrder(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = TempPostgres()

    @classmethod
    def tearDownClass(cls):
        cls.db.stop()

    def setUp(self):
        self.db.sql(FIXTURE)

    def receive(self, business=BIZ) -> subprocess.CompletedProcess[str]:
        return self.db.run(f"set role service_role; select public.receive_purchase_order('{business}', '{USER}', '{PO}');")

    def state(self) -> str:
        return self.db.sql(f"""
            select (select stock from public.products where id = '{PRODUCT}'),
                   (select status from public.purchase_orders where id = '{PO}'),
                   (select count(*) from public.stock_movements where product_id = '{PRODUCT}' and type = 'in'),
                   (select coalesce(sum(i.qty), 0) from public.po_items i join public.purchase_orders p on p.id = i.po_id
                     where p.status in ('pending_approval', 'sent'))
        """)

    def test_receive_adds_stock_once_and_clears_on_order(self):
        first = self.receive()
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertEqual(self.state(), "32|received|1|0")

    def test_second_receive_does_not_add_stock(self):
        self.receive()
        second = self.receive()
        self.assertIn("sudah diterima", second.stderr)
        self.assertEqual(self.state(), "32|received|1|0")

    def test_concurrent_receives_add_stock_once(self):
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda _: self.receive(), range(2)))
        self.assertEqual(sorted(r.returncode != 0 for r in results), [False, True])
        self.assertEqual(self.state(), "32|received|1|0")

    def test_only_sent_po_can_be_received(self):
        for status in ("draft", "pending_approval", "rejected"):
            self.db.sql(f"update public.purchase_orders set status = '{status}' where id = '{PO}'")
            self.assertNotEqual(self.receive().returncode, 0, status)
        self.assertTrue(self.state().startswith("2|"))

    def test_other_business_cannot_receive(self):
        res = self.receive(OTHER)
        self.assertIn("tidak ditemukan", res.stderr)
        self.assertTrue(self.state().startswith("2|sent|0"))

    def test_browser_roles_cannot_call_the_function(self):
        for role in ("anon", "authenticated"):
            res = self.db.run(f"set role {role}; select public.receive_purchase_order('{BIZ}', '{USER}', '{PO}');")
            self.assertIn("permission denied", res.stderr, role)


if __name__ == "__main__":
    unittest.main()
