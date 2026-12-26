import unittest
import generate

class SyntheticSeed(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ds = generate.simulate(None, None)
        cls.by_name = {p.name: p for p in cls.ds.products}

    def test_business_is_fictive(self):
        self.assertEqual(self.ds.business["name"], "Warung Arem Bu Sari")

    def test_heroes_run_out(self):
        self.assertEqual(self.by_name["Arem Ayam Suwir"].stock, 0)
        self.assertLessEqual(self.by_name["Arem Tongkol Balado"].stock, 4)

    def test_slow_drinks(self):
        self.assertEqual({p.name for p in self.ds.products if p.kind == "slow"}, {"Kopi Susu Pandan", "Matcha Susu"})

    def test_snack_category(self):
        self.assertEqual(self.by_name["Risoles Mayo"].category, "Camilan & Paket")

if __name__ == "__main__":
    unittest.main()
