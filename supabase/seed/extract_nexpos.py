"""
Ekstrak data usaha dari backup NEXPOS (aplikasi kasir) Hugo Rumah Arem Arem → data/hugo_pos.json.

Yang DIAMBIL hanya data usaha: katalog produk dan transaksi penjualan yang selesai.
Yang SENGAJA TIDAK diambil: profil toko (alamat, telepon, pesan struk), pengguna (nama, PIN),
log audit, alasan refund. Backup aslinya tidak pernah di-commit (lihat .gitignore).

  python extract_nexpos.py path/ke/NEXPOS_backup_xxx.nexpos
"""

from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path

# "Contoh Jasa" = produk contoh bawaan aplikasi kasir (jasa, bukan menu toko) → dibuang.
# "Contoh Air Mineral" sungguh dipakai kasir untuk menjual air mineral → dipertahankan dengan nama yang benar.
PLACEHOLDER_PRODUCTS = {"Contoh Jasa"}
RENAME = {"Contoh Air Mineral": "Air Mineral"}
# Transaksi sebelum tanggal ini adalah masa uji coba aplikasi kasir (jarang & tidak rutin)
REAL_FROM = "2026-12-01"


def main(backup: Path) -> None:
    db = sqlite3.connect(f"file:{backup / 'database.sqlite'}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row

    products = [
        {
            "pos_id": r["id"],
            "sku": r["sku"],
            "name": RENAME.get(r["name"], r["name"]),
            "category": r["category"],
            "price": r["price"],
            "cost": r["cost"],
            "stock": r["stock"],
        }
        for r in db.execute(
            "select p.*, c.name as category from products p left join categories c on c.id = p.category_id "
            "where p.is_active = 1 and p.type = 'goods' order by p.id"
        )
        if r["name"] not in PLACEHOLDER_PRODUCTS
    ]
    keep = {p["pos_id"] for p in products}
    # Peran kasir saja (owner/cashier), tanpa identitas pengguna
    roles = {r["id"]: r["role"] for r in db.execute("select id, role from users")}

    sales = []
    for s in db.execute(
        "select * from sales where status = 'completed' and created_at >= ? order by created_at", (REAL_FROM,)
    ):
        items = [
            {"pos_product_id": i["product_id"], "qty": i["qty"], "price": i["price"]}
            for i in db.execute("select * from sale_items where sale_id = ? order by id", (s["id"],))
            if i["product_id"] in keep
        ]
        if not items:
            continue
        # Jika ada item produk contoh yang dibuang, total disesuaikan dengan item yang tersisa
        total = s["total"]
        if len(items) < db.execute("select count(*) from sale_items where sale_id = ?", (s["id"],)).fetchone()[0]:
            total = sum(i["qty"] * i["price"] for i in items) - s["discount"]
        sales.append(
            {
                "at": s["created_at"],
                "total": total,
                "discount": s["discount"],
                "payment": s["payment_method"],
                "cashier": "owner" if roles.get(s["cashier_user_id"]) == "owner" else "staff",
                "items": items,
            }
        )

    out = Path(__file__).with_name("data") / "hugo_pos.json"
    out.write_text(
        json.dumps(
            {
                "source": "NEXPOS backup Hugo Rumah Arem Arem (Bontang), diekstrak tanpa data pribadi",
                "business": {"name": "Hugo Rumah Arem Arem", "city": "Bontang"},
                "products": products,
                "sales": sales,
            },
            ensure_ascii=False,
            indent=1,
        )
        + "\n"
    )
    print(f"{len(products)} produk, {len(sales)} transaksi → {out}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
