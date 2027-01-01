import unittest

import generate


class SyntheticSeed(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ds = generate.simulate({k: None for k in generate.ACCOUNTS})

    def test_business_is_fictive(self):
        self.assertEqual(generate.BUSINESS["name"], "Warung Arem Bu Sari")

    def test_stock_matches_movements(self):
        for p in self.ds.products:
            moves = [m for m in self.ds.rows["stock_movements"] if m["product_id"] == p.id]
            self.assertEqual(p.stock, sum(-m["qty"] if m["type"] == "out" else m["qty"] for m in moves), p.name)
            self.assertGreaterEqual(p.stock, 0, p.name)

    def test_has_upcoming_orders(self):
        self.assertEqual(sum(o["status"] == "confirmed" for o in self.ds.rows["special_orders"]), 2)


if __name__ == "__main__":
    unittest.main()
