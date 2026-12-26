"""Buat data kasir SINTETIS (usaha fiktif) berformat sama dengan data/hugo_pos.json.

Semua nama, harga, stok, dan transaksi dikarang; tidak diturunkan dari data usaha nyata.
Deterministik untuk SEED yang sama.  Pemakaian: python make_synthetic.py
"""

import json
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

rng = random.Random(2027)
WITA = timezone(timedelta(hours=8))
FIRST, LAST = date(2026, 12, 1), date(2026, 12, 24)

# sku, nama, kategori kasir, harga jual, harga modal, bobot popularitas
CATALOG = [
    ("A01", "Arem Ayam Suwir", "Arem", 7000, 4000, 20),
    ("A02", "Arem Tongkol Balado", "Arem", 7000, 4100, 16),
    ("A03", "Arem Sayur Wortel", "Arem", 6000, 3300, 9),
    ("A04", "Arem Abon Sapi", "Arem", 9000, 5400, 8),
    ("A05", "Arem Tempe Orek", "Arem", 6000, 3200, 7),
    ("C01", "Risoles Mayo", "Camilan", 7000, 4200, 8),
    ("C02", "Pastel Ayam", "Camilan", 6000, 3600, 6),
    ("C03", "Tahu Bakso", "Camilan", 12000, 7000, 5),
    ("C04", "Paket Kotak Arisan", "Camilan", 32000, 21000, 1),
    ("T01", "Teh Manis", "Tea series", 6000, 2000, 9),
    ("T02", "Teh Lemon", "Tea series", 12000, 5000, 3),
    ("T03", "Teh Leci", "Tea series", 15000, 7000, 2),
    ("K01", "Kopi Hitam", "coffe", 10000, 3500, 4),
    ("K02", "Kopi Susu Aren", "KopSus", 18000, 9000, 6),
    ("K03", "Kopi Susu Pandan", "KopSus", 18000, 9500, 0),
    ("M01", "Es Coklat", "Non Coffe", 15000, 8000, 2),
    ("M02", "Matcha Susu", "Non Coffe", 18000, 11000, 0),
    ("M03", "Air Mineral", "Non Coffe", 5000, 2500, 5),
]

products = [
    {"pos_id": i, "sku": sku, "name": name, "category": cat, "price": price, "cost": cost,
     "stock": rng.randint(20, 80)}
    for i, (sku, name, cat, price, cost, _w) in enumerate(CATALOG, start=1)
]
weights = [row[5] for row in CATALOG]

sales = []
day = FIRST
while day <= LAST:
    if day.weekday() != 6:  # Minggu libur
        busy = 1.3 if day.weekday() in (4, 5) else 1.0
        for _ in range(round(rng.randint(8, 13) * busy)):
            hour = rng.choices(range(7, 18), weights=[10, 14, 11, 7, 9, 10, 5, 6, 8, 6, 3])[0]
            ts = datetime(day.year, day.month, day.day, hour, rng.randrange(60), rng.randrange(60), tzinfo=WITA)
            picked = {}
            for _item in range(rng.choices([1, 2, 3, 4], weights=[30, 35, 23, 12])[0]):
                p = rng.choices(products, weights=weights)[0]
                picked[p["pos_id"]] = picked.get(p["pos_id"], 0) + rng.choices([1, 2, 3], weights=[75, 19, 6])[0]
            items = [{"pos_product_id": pid, "qty": q, "price": products[pid - 1]["price"]} for pid, q in picked.items()]
            sales.append({
                "at": ts.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
                "total": sum(i["qty"] * i["price"] for i in items),
                "discount": 0,
                "payment": rng.choices(["cash", "external"], weights=[70, 30])[0],
                "cashier": rng.choices(["owner", "staff"], weights=[40, 60])[0],
                "items": items,
            })
    day += timedelta(days=1)
sales.sort(key=lambda s: s["at"])

out = Path(__file__).with_name("data") / "sintetis_pos.json"
out.write_text(json.dumps({
    "source": "SINTETIS: usaha dan transaksi fiktif, dibuat oleh make_synthetic.py",
    "business": {"name": "Warung Arem Bu Sari", "city": "Bontang"},
    "products": products,
    "sales": sales,
}, ensure_ascii=False, indent=1) + "\n")

sold = {p["pos_id"]: 0 for p in products}
for s in sales:
    assert s["total"] == sum(i["qty"] * i["price"] for i in s["items"])
    for i in s["items"]:
        sold[i["pos_product_id"]] += i["qty"]
print(f"{len(products)} produk, {len(sales)} transaksi, omzet Rp{sum(s['total'] for s in sales):,}")
for p in sorted(products, key=lambda p: -sold[p["pos_id"]]):
    print(f"  {sold[p['pos_id']]:4}  {p['name']}")
