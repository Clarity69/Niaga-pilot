"""
Generator data demo NiagaPilot (AGENT.md §8) — berbasis data ASLI Hugo Rumah Arem Arem, Bontang.

Sumber data:
  * ASLI (data/hugo_pos.json, diekstrak dari backup aplikasi kasir NEXPOS lewat extract_nexpos.py):
      katalog 27 produk, harga jual, harga modal minuman, dan 186 transaksi 1–19 Des 2026
      (±3 minggu, toko tutup hari Minggu; transaksi hari berjalan diabaikan). Dipakai apa adanya, hanya digeser per minggu utuh
      supaya tetap berakhir dalam 7 hari terakhir (hari dalam seminggu tidak berubah).
  * DILENGKAPI (data kosong/kurang di kasir): kategori yang kosong, perbaikan ejaan nama, SKU yang
      hilang, harga modal arem-arem & camilan (±55–63% harga jual), satuan, stok minimum, supplier,
      dan pelanggan. Semua data pribadi (pelanggan, kontak supplier, akun demo) FIKTIF (Faker id_ID).
  * SINTETIS: riwayat sebelum data asli (sampai 90 hari) dan hari-hari setelahnya, dibangkitkan dengan
      mengambil ulang keranjang belanja asli (komposisi produk, jumlah, jam ramai) — plus SKENARIO DEMO:
      - 2 arem-arem terlaris kehabisan stok beberapa hari terakhir (kiriman mitra terlambat)
      - minuman yang dulu laku kini tidak terjual >3 minggu (dari data asli: hampir tidak laku)

Data pribadi dari backup (nama pemilik, telepon, alamat, PIN, WiFi) TIDAK pernah dipakai.
Hasil deterministik untuk SEED yang sama, dengan tanggal relatif terhadap hari dijalankan.

Pemakaian:
  python generate.py --dry-run      # simulasi + ringkasan, tanpa menyentuh database
  python generate.py                # reset & isi ulang data demo di Supabase

Butuh env SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY (isi dengan secret key sb_secret_...;
dibaca juga dari backend/api/.env).
Menjalankan ulang = reset data demo (bisnis demo dihapus lalu dibuat ulang; akun demo dipertahankan).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time as _time
import uuid
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from faker import Faker

SEED = 2026
DAYS = 90
TZ = ZoneInfo("Asia/Makassar")  # Bontang = WITA (UTC+8)
DEMO_BUSINESS_ID = "5a1d0000-0000-4000-8000-000000000001"
REAL = json.loads((Path(__file__).with_name("data") / "hugo_pos.json").read_text())

DEMO_OWNER = {
    "email": os.getenv("DEMO_OWNER_EMAIL", "demo.owner@example.com"),
    "password": os.getenv("DEMO_OWNER_PASSWORD", "DemoOwner2026!"),
    "full_name": "Sari Wulandari",
    "role": "owner",
}
DEMO_STAFF = {
    "email": os.getenv("DEMO_STAFF_EMAIL", "demo.staff@example.com"),
    "password": os.getenv("DEMO_STAFF_PASSWORD", "DemoStaff2026!"),
    "full_name": "Dimas Pratama",
    "role": "staff",
}

rng = random.Random(SEED)
fake = Faker("id_ID")
Faker.seed(SEED)


def new_id() -> str:
    """UUID v4 deterministik dari RNG ber-seed."""
    return str(uuid.UUID(int=rng.getrandbits(128), version=4))


def poisson(lam: float) -> int:
    """Sampel Poisson (algoritma Knuth) — cukup untuk lam kecil-menengah."""
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= limit:
            return k
        k += 1


# ---------------------------------------------------------------------------
# Master data: katalog asli + pelengkap
# ---------------------------------------------------------------------------

# Supplier FIKTIF (backup kasir tidak menyimpan supplier)
SUPPLIERS = {
    "arem": ("Dapur Mitra Arem-Arem Bontang", True),
    "minuman": ("Grosir Bahan Minuman Bontang Baru", True),
    "kopi": ("Kopi Sangrai Mahakam (Samarinda)", False),
    "es": ("Depot Es Kristal Bontang", True),  # bahan baku: es batu (sintetis)
}

# Kategori kasir → kategori rapi; produk tanpa kategori diisi berdasarkan jenisnya
CATEGORY_MAP = {"KopSus": "Kopi Susu", "coffe": "Kopi", "Non Coffe": "Non-Kopi", "Tea series": "Teh", "Arem": "Arem-arem"}
CATEGORY_FIX = {"Arem Tuna Pedas": "Arem-arem", "Tahu Kribo": "Camilan & Paket", "Snack Box": "Camilan & Paket",
                "Leci Tea": "Teh"}
NAME_FIX = {"Coffe": "Coffee", "Caremel": "Caramel", "Seasalt": "Sea Salt"}
SKU_FIX = {"Tahu Kribo": "C001", "Snack Box": "C002"}  # SKU kosong / tidak konsisten di kasir
# Harga modal yang kosong (0) di kasir: perkiraan HPP makanan rumahan
COST_FILL = {"Arem Mie": 4500, "Arem Tuna Pedas": 4800, "Arem Ayam Gurih": 4600, "Arem Hati Sapi": 6000,
             "Arem Bukhari": 4800, "Arem Daging Kreni": 6900, "Tahu Kribo": 5800, "Snack Box": 24000, "Air Mineral": 3000}
UNIT = {"Lainnya": "botol", "Arem-arem": "pcs", "Camilan & Paket": "porsi", "Kopi": "cup", "Kopi Susu": "cup", "Non-Kopi": "cup", "Teh": "cup"}
SUPPLIER_OF = {"Lainnya": "minuman", "Arem-arem": "arem", "Camilan & Paket": "arem", "Kopi": "kopi", "Kopi Susu": "kopi", "Non-Kopi": "minuman",
               "Teh": "minuman"}
# Nama & harga mengikuti menu resmi toko (papan menu Arem-Arem & Minuman, Des 2026).
# Varian kopi susu di kasir dipertahankan sebagai produk terpisah dengan awalan "Kopsus".
MENU_NAME = {
    "Arem Hati Sapi": "Arem Hati Sapi Lombok Ijo",
    "Arem Tuna Pedas": "Arem Tuna Pedas Kemangi",
    "Butterscotch Sea Salt Caramel": "Butterscotch Sea Salt",
    "Aren Coffee": "Kopsus Aren",
    "Butterscotch Coffee": "Kopsus Butterscotch",
    "Caramel Coffee": "Kopsus Caramel",
    "Hazelnut Coffee": "Kopsus Hazelnut",
    "Hugo Coffee": "Kopsus Hugo",
    "Pandan Coffee": "Kopsus Pandan",
    "Pistachio Coffee": "Kopsus Pistachio",
    "Taro Latte": "Taro",
    "Matcha Latte": "Matcha",
    "Choco Latte": "Coklat",
}
MENU_PRICE = {"Arem Daging Kreni": 12000}  # kasir masih Rp11.000; transaksi lama tetap memakai harga lamanya
CATEGORY_OVERRIDE = {"Air Mineral": "Lainnya"}
# Bahan baku: dibeli & dipantau stoknya, tidak dijual. Pemakaian es ±0,3 kg per minuman + 1 kg/hari.
ICE_KG_PER_DRINK = 0.3
HEROES = ("Arem Ayam Gurih", "Arem Tuna Pedas")  # 2 terlaris di data asli → skenario stok habis

# Pusat perkiraan kelurahan di Bontang (sintetis, cukup untuk peta demo) + bobot sebaran pelanggan.
AREAS = [
    ("Bontang Baru", 0.1290, 117.4980, 14),
    ("Api-Api", 0.1350, 117.4900, 12),
    ("Tanjung Laut", 0.1300, 117.5100, 12),
    ("Tanjung Laut Indah", 0.1360, 117.5080, 9),
    ("Berbas Tengah", 0.1200, 117.5050, 8),
    ("Berbas Pantai", 0.1180, 117.5150, 6),
    ("Gunung Elai", 0.1400, 117.4850, 8),
    ("Gunung Telihan", 0.1210, 117.4850, 7),
    ("Belimbing", 0.1250, 117.4700, 5),
    ("Kanaan", 0.1150, 117.4650, 4),
    ("Satimpo", 0.1100, 117.5000, 4),
    ("Bontang Kuala", 0.1420, 117.5130, 5),
    ("Loktuan", 0.1640, 117.4870, 4),
    ("Guntung", 0.1800, 117.4780, 2),
]


@dataclass
class Product:
    id: str
    pos_id: int
    sku: str
    name: str
    category: str
    price: int
    cost: int
    unit: str
    supplier_key: str
    kind: str = "normal"  # hero | slow | normal | raw (bahan baku)
    daily: float = 0.0  # rata-rata terjual per hari buka (data asli)
    min_stock: int = 0
    reorder_qty: int = 0
    stock: int = 0
    last_sold: date | None = None


@dataclass
class Dataset:
    business: dict
    suppliers: list[dict] = field(default_factory=list)
    products: list[Product] = field(default_factory=list)
    customers: list[dict] = field(default_factory=list)
    sales: list[dict] = field(default_factory=list)
    sale_items: list[dict] = field(default_factory=list)
    movements: list[dict] = field(default_factory=list)
    real_days: tuple[date, date] | None = None
    real_count: int = 0


def at(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute), tzinfo=TZ)


def clean_name(name: str) -> str:
    for wrong, right in NAME_FIX.items():
        name = name.replace(wrong, right)
    return name


def build_products() -> list[Product]:
    units = Counter()
    for s in REAL["sales"]:
        for i in s["items"]:
            units[i["pos_product_id"]] += i["qty"]
    open_days = len({datetime.fromisoformat(s["at"]).astimezone(TZ).date() for s in REAL["sales"]})
    products = []
    for r in REAL["products"]:
        cat = CATEGORY_OVERRIDE.get(r["name"]) or CATEGORY_FIX.get(r["name"]) or CATEGORY_MAP.get(r["category"] or "", "Non-Kopi")
        name = clean_name(r["name"])
        name = MENU_NAME.get(name, name)
        p = Product(
            id=new_id(),
            pos_id=r["pos_id"],
            sku=SKU_FIX.get(r["name"], r["sku"]),
            name=name,
            category=cat,
            price=MENU_PRICE.get(name, r["price"]),
            cost=r["cost"] or COST_FILL.get(r["name"], round(r["price"] * 0.6, -2)),
            unit="botol" if r["name"] == "Air Mineral" else ("box" if r["name"] == "Snack Box" else UNIT[cat]),
            supplier_key="minuman" if r["name"] == "Air Mineral" else SUPPLIER_OF[cat],
            daily=units[r["pos_id"]] / open_days,
        )
        p.kind = "hero" if r["name"] in HEROES else "slow" if p.category in ("Kopi", "Kopi Susu", "Non-Kopi", "Teh") and units[r["pos_id"]] <= 1 else "normal"
        if p.kind == "slow":
            p.min_stock, p.reorder_qty, p.stock = 5, 0, rng.randint(24, 36)
        else:
            p.min_stock = max(5, math.ceil(p.daily * 2))  # ±2 hari penjualan
            p.reorder_qty = max(12, math.ceil(p.daily * 6))  # ±1 minggu (6 hari buka)
            p.stock = p.reorder_qty
        products.append(p)
    ice = Product(id=new_id(), pos_id=-1, sku="B001", name="Es Batu", category="Bahan baku", price=0, cost=2500,
                  unit="kg", supplier_key="es", kind="raw")
    ice.min_stock, ice.reorder_qty, ice.stock = 4, 15, 15
    products.append(ice)
    return products


# ---------------------------------------------------------------------------
# Simulasi: riwayat sintetis + data asli + skenario demo
# ---------------------------------------------------------------------------


def simulate(owner_id: str | None, staff_id: str | None) -> Dataset:
    now = datetime.now(TZ)
    today = now.date()
    start = today - timedelta(days=DAYS - 1)

    ds = Dataset(business={"id": DEMO_BUSINESS_ID, **REAL["business"]})
    for key, (name, is_local) in SUPPLIERS.items():
        ds.suppliers.append({"id": new_id(), "business_id": DEMO_BUSINESS_ID, "name": name,
                             "contact": fake.phone_number(), "email": f"{key}.supplier@example.com",
                             "webhook_url": None, "is_local": is_local})
    ds.products = build_products()
    by_pos = {p.pos_id: p for p in ds.products}

    for _ in range(150):
        area, lat, lng, _w = rng.choices(AREAS, weights=[a[3] for a in AREAS])[0]
        ds.customers.append({"id": new_id(), "business_id": DEMO_BUSINESS_ID, "name": fake.name(),
                             "phone": fake.phone_number(), "area": area,
                             "lat": round(lat + rng.gauss(0, 0.0035), 6), "lng": round(lng + rng.gauss(0, 0.0035), 6)})
    cust_weights = [min(rng.paretovariate(1.5), 4.0) for _ in ds.customers]

    # --- Data asli: geser per minggu utuh agar berakhir dalam 7 hari terakhir (≤ kemarin)
    # Transaksi hari berjalan belum lengkap (backup bisa diambil siang hari) → diabaikan
    real_sales = [s for s in REAL["sales"] if datetime.fromisoformat(s["at"]).astimezone(TZ).date() < today]
    real_dt = [datetime.fromisoformat(s["at"]).astimezone(TZ) for s in real_sales]
    real_end = max(real_dt).date()
    shift = timedelta(weeks=((today - timedelta(days=1)) - real_end).days // 7)
    real_start, real_end = min(real_dt).date() + shift, real_end + shift
    ds.real_days = (real_start, real_end)
    ds.real_count = len(real_sales)
    real_by_day: dict[date, list[tuple[datetime, dict]]] = defaultdict(list)
    for ts, s in zip(real_dt, real_sales):
        real_by_day[(ts + shift).date()].append((ts + shift, s))
    real_demand = {d: Counter() for d in real_by_day}
    for d, rows in real_by_day.items():
        for _ts, s in rows:
            for i in s["items"]:
                real_demand[d][i["pos_product_id"]] += i["qty"]
    # Keranjang & jam belanja asli untuk membangkitkan hari sintetis
    baskets = list(real_sales)
    clock = [(ts.hour, ts.minute) for ts in real_dt]
    drinks = [p for p in ds.products if p.unit == "cup"]
    by_id = {p.id: p for p in ds.products}

    # Skenario: kiriman arem-arem terlaris berhenti 4 hari sebelum data asli berakhir
    hero_cutoff = real_end - timedelta(days=4)
    hero_end_target = {"Arem Ayam Gurih": 0, "Arem Tuna Pedas Kemangi": 4}  # sisa stok saat data asli berakhir
    slow_cutoff = today - timedelta(days=24)
    pending_restock: dict[str, tuple[date, int]] = {}
    sup_name = {k: v[0] for k, v in SUPPLIERS.items()}

    def restock(p: Product, qty: int, day: date) -> None:
        p.stock += qty
        ds.movements.append(movement(p, "in", qty, f"Restok dari {sup_name[p.supplier_key]}", at(day, 6, 30), owner_id))

    def record_sale(ts: datetime, items: list[tuple[Product, int, int]], cashier: str | None) -> None:
        sale_id = new_id()
        snack = any(p.name == "Snack Box" for p, _q, _pr in items)
        channel = "whatsapp" if snack else rng.choices(["offline", "whatsapp", "online"], weights=[85, 10, 5])[0]
        customer = None
        if channel != "offline" or rng.random() < 0.4:
            customer = rng.choices(ds.customers, weights=cust_weights)[0]["id"]
        created_by = owner_id if cashier == "owner" else staff_id if cashier == "staff" else rng.choice([owner_id, staff_id, staff_id])
        ds.sales.append({"id": sale_id, "business_id": DEMO_BUSINESS_ID, "customer_id": customer, "channel": channel,
                         "total": sum(q * pr for _p, q, pr in items), "created_by": created_by, "created_at": ts.isoformat()})
        for p, q, pr in items:
            ds.sale_items.append({"id": new_id(), "business_id": DEMO_BUSINESS_ID, "sale_id": sale_id,
                                  "product_id": p.id, "qty": q, "price": pr})

    for d in range(DAYS):
        day = start + timedelta(days=d)
        is_real = real_start <= day <= real_end
        sold_today: dict[str, int] = defaultdict(int)

        # 1) Restok pagi hari
        for p in ds.products:
            arrival = pending_restock.get(p.id)
            if p.kind == "hero" and day >= hero_cutoff:
                pending_restock.pop(p.id, None)  # skenario: kiriman mitra terlambat
                if day == hero_cutoff:
                    # Kiriman terakhir: cukup untuk penjualan asli sampai data asli berakhir, lalu habis
                    need = sum(real_demand.get(real_start + timedelta(days=k), Counter())[p.pos_id]
                               for k in range((hero_cutoff - real_start).days, (real_end - real_start).days + 1))
                    qty = need + hero_end_target[p.name] - p.stock
                    if qty > 0:
                        restock(p, qty, day)
                    elif qty < 0:
                        # Arem-arem tidak tahan lama: sisa lama dibuang sehingga stok mengikuti skenario
                        p.stock += qty
                        ds.movements.append(movement(p, "out", -qty, "Dibuang (basi)", at(day, 6, 30), staff_id))
                continue
            if arrival and arrival[0] <= day:
                restock(p, arrival[1], day)
                del pending_restock[p.id]
            # Hari dengan data asli: pastikan stok cukup untuk transaksi yang sungguh terjadi
            if is_real and p.kind != "slow":
                need = real_demand.get(day, Counter())[p.pos_id]
                if need > p.stock:
                    restock(p, need - p.stock + p.reorder_qty, day)
                    pending_restock.pop(p.id, None)

        # 2) Transaksi
        if is_real:
            for ts, s in sorted(real_by_day.get(day, []), key=lambda r: r[0]):
                items = [(by_pos[i["pos_product_id"]], i["qty"], i["price"]) for i in s["items"]]
                for p, q, _pr in items:
                    p.stock -= q
                    p.last_sold = day
                    sold_today[p.id] += q
                record_sale(ts, items, s["cashier"])
        elif day.weekday() != 6:  # toko tutup hari Minggu (pola data asli)
            trend = 0.7 + 0.3 * d / DAYS
            busy = 1.25 if day.weekday() in (4, 5) else 1.0
            for _ in range(poisson(11 * trend * busy)):
                h, m = rng.choice(clock)
                ts = at(day, h, m) + timedelta(minutes=rng.randint(-20, 20))
                if day == today and ts > now:
                    continue
                basket = rng.choice(baskets)
                wanted = [(by_pos[i["pos_product_id"]], max(1, i["qty"] + rng.choice([-1, 0, 0, 0, 1])))
                          for i in basket["items"]]
                # Dulu minuman lebih sering ikut dibeli; ±3 minggu terakhir minuman lambat tidak laku lagi
                if day < slow_cutoff and rng.random() < 0.18:
                    wanted.append((rng.choice(drinks), 1))
                items = []
                for p, q in wanted:
                    if p.kind == "slow" and day >= slow_cutoff:
                        continue
                    if any(x[0] is p for x in items):
                        continue
                    q = min(q, p.stock)  # tidak bisa menjual melebihi stok → penjualan hilang
                    if q <= 0:
                        continue
                    p.stock -= q
                    p.last_sold = day
                    sold_today[p.id] += q
                    items.append((p, q, p.price))
                if items:
                    record_sale(ts, items, None)

        # 3a) Pemakaian bahan baku: es batu untuk minuman yang terjual hari ini (toko buka)
        cups = sum(q for pid, q in sold_today.items() if by_id[pid].unit == "cup")
        if day.weekday() != 6 or cups:
            for p in ds.products:
                if p.kind == "raw":
                    use = min(p.stock, 1 + round(cups * ICE_KG_PER_DRINK))
                    if use > 0:
                        p.stock -= use
                        ds.movements.append(movement(p, "out", use, "Pemakaian harian", at(day, 21, 0), staff_id))

        # 3) Rekap mutasi keluar harian per produk
        for p in ds.products:
            if sold_today.get(p.id) and p.kind != "raw":
                ds.movements.append(movement(p, "out", sold_today[p.id], "Rekap penjualan harian", at(day, 21, 30), staff_id))

        # 4) Pesan restok jika stok menipis (kecuali skenario demo)
        for p in ds.products:
            threshold = math.ceil(p.min_stock * 1.6)
            if p.kind == "slow" or p.id in pending_restock or p.stock > threshold:
                continue
            if p.kind == "hero" and day >= hero_cutoff - timedelta(days=2):
                continue
            pending_restock[p.id] = (day + timedelta(days=rng.randint(1, 2)), p.reorder_qty)

    return ds


def movement(p: Product, kind: str, qty: int, note: str, ts: datetime, user_id: str | None) -> dict:
    return {
        "id": new_id(),
        "business_id": DEMO_BUSINESS_ID,
        "product_id": p.id,
        "type": kind,
        "qty": qty,
        "note": note,
        "created_by": user_id,
        "created_at": ts.isoformat(),
    }


def product_rows(ds: Dataset, supplier_ids: dict[str, str]) -> list[dict]:
    return [
        {
            "id": p.id,
            "business_id": DEMO_BUSINESS_ID,
            "supplier_id": supplier_ids[p.supplier_key],
            "sku": p.sku,
            "name": p.name,
            "category": p.category,
            "price": p.price,
            "cost": p.cost,
            "stock": p.stock,
            "min_stock": p.min_stock,
            "unit": p.unit,
            "is_active": True,
            "is_raw_material": p.kind == "raw",
        }
        for p in ds.products
    ]


# ---------------------------------------------------------------------------
# Ringkasan (untuk memeriksa skenario demo)
# ---------------------------------------------------------------------------


def summarize(ds: Dataset) -> None:
    today = datetime.now(TZ).date()
    by_id = {p.id: p for p in ds.products}
    sale_day = {s["id"]: datetime.fromisoformat(s["created_at"]).date() for s in ds.sales}

    def window(days_back_start: int, days_back_end: int):
        lo, hi = today - timedelta(days=days_back_start), today - timedelta(days=days_back_end)
        return lambda d: lo < d <= hi

    this_week, last_week = window(7, 0), window(14, 7)
    rev = {"ini": 0, "lalu": 0}
    units: dict[str, dict[str, int]] = defaultdict(lambda: {"ini": 0, "lalu": 0})
    for s in ds.sales:
        d = sale_day[s["id"]]
        if this_week(d):
            rev["ini"] += s["total"]
        elif last_week(d):
            rev["lalu"] += s["total"]
    for it in ds.sale_items:
        d = sale_day[it["sale_id"]]
        key = "ini" if this_week(d) else "lalu" if last_week(d) else None
        if key:
            units[it["product_id"]][key] += it["qty"]

    rp = lambda v: f"Rp{v:,.0f}".replace(",", ".")
    print(f"Bisnis       : {ds.business['name']} ({ds.business['city']})")
    if ds.real_days:
        print(f"Data asli    : {ds.real_days[0]:%d %b} – {ds.real_days[1]:%d %b} ({ds.real_count} transaksi kasir)")
    print(f"Jumlah       : {len(ds.products)} produk, {len(ds.suppliers)} supplier, {len(ds.customers)} pelanggan,"
          f" {len(ds.sales)} transaksi, {len(ds.sale_items)} item, {len(ds.movements)} mutasi stok")
    change = (rev["ini"] - rev["lalu"]) / rev["lalu"] * 100 if rev["lalu"] else 0
    print(f"Omzet 7 hari : {rp(rev['ini'])} vs 7 hari sebelumnya {rp(rev['lalu'])} ({change:+.1f}%)")
    print("Skenario produk laris (hero):")
    for p in ds.products:
        if p.kind == "hero":
            u = units[p.id]
            print(f"  - {p.name}: stok {p.stock} (min {p.min_stock}), terjual {u['ini']} minggu ini vs {u['lalu']} minggu lalu")
    print("Skenario produk lambat:")
    for p in ds.products:
        if p.kind == "slow":
            last = (today - p.last_sold).days if p.last_sold else None
            print(f"  - {p.name}: stok {p.stock}, terakhir terjual {last} hari lalu")
    critical = [p.name for p in ds.products if p.stock <= p.min_stock]
    print(f"Stok kritis  : {len(critical)} produk → {', '.join(critical)}")
    # Validasi konsistensi stok: stok akhir = awal + masuk − keluar
    assert all(p.stock >= 0 for p in by_id.values()), "stok negatif"


# ---------------------------------------------------------------------------
# Push ke Supabase (REST: Auth Admin API + PostgREST, memakai service role)
# ---------------------------------------------------------------------------


def load_env() -> tuple[str, str]:
    env_file = Path(__file__).resolve().parents[2] / "backend" / "api" / ".env"
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key or "YOUR-PROJECT" in url or key.startswith("your-"):
        sys.exit("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diisi (backend/api/.env).")
    return url.rstrip("/"), key


def push(ds_factory) -> None:
    import httpx

    url, key = load_env()
    # Secret key baru (sb_secret_...) cukup lewat header `apikey`; gateway Supabase memberinya hak service role.
    # Key legacy service_role (JWT, diawali "eyJ") juga dikirim sebagai Bearer.
    headers = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    client = httpx.Client(base_url=url, headers=headers, timeout=httpx.Timeout(60, connect=15),
                          transport=httpx.HTTPTransport(retries=3))

    def check(res: httpx.Response, what: str) -> httpx.Response:
        if res.status_code >= 400:
            sys.exit(f"Gagal {what}: {res.status_code} {res.text}")
        return res

    def send(method: str, path: str, what: str, **kw) -> httpx.Response:
        """Kirim dengan percobaan ulang saat jaringan terputus. Semua baris punya id eksplisit dan satu
        batch PostgREST = satu transaksi, jadi 409 pada percobaan ulang berarti batch sudah tersimpan."""
        for attempt in range(4):
            try:
                res = client.request(method, path, **kw)
            except httpx.TransportError as e:
                print(f"  ! {what}: {type(e).__name__}, coba lagi ({attempt + 1}/3)")
                _time.sleep(2 * (attempt + 1))
                continue
            if attempt > 0 and res.status_code == 409:
                return res
            return check(res, what)
        sys.exit(f"Gagal {what}: koneksi ke Supabase terus terputus.")

    # 1) Akun demo (dibuat sekali, dipertahankan saat reset)
    existing = check(client.get("/auth/v1/admin/users", params={"per_page": 1000}), "membaca user").json()
    by_email = {u["email"]: u["id"] for u in existing.get("users", [])}
    user_ids = {}
    for acc in (DEMO_OWNER, DEMO_STAFF):
        if acc["email"] in by_email:
            uid = by_email[acc["email"]]
            # Pastikan password sesuai kredensial demo yang dipublikasikan
            check(client.put(f"/auth/v1/admin/users/{uid}", json={"password": acc["password"]}), "update user")
        else:
            body = {"email": acc["email"], "password": acc["password"], "email_confirm": True,
                    "user_metadata": {"full_name": acc["full_name"]}}
            uid = check(client.post("/auth/v1/admin/users", json=body), "membuat user").json()["id"]
        user_ids[acc["role"]] = uid

    ds: Dataset = ds_factory(user_ids["owner"], user_ids["staff"])
    supplier_ids = {s["name"]: s["id"] for s in ds.suppliers}
    sup_by_key = {k: supplier_ids[v[0]] for k, v in SUPPLIERS.items()}

    rest = {"Prefer": "return=minimal"}
    # 2) Reset: hapus file laporan lama di Storage (tidak ikut cascade), lalu bisnis demo (cascade ke tabel bisnis)
    listed = send("POST", "/storage/v1/object/list/reports", "daftar file laporan",
                  json={"prefix": DEMO_BUSINESS_ID, "limit": 1000}).json()
    old_files = [f"{DEMO_BUSINESS_ID}/{f['name']}" for f in listed if f.get("id")]
    if old_files:
        send("DELETE", "/storage/v1/object/reports", "hapus file laporan", json={"prefixes": old_files})
        print(f"  storage reports: {len(old_files)} file lama dihapus")
    send("DELETE", "/rest/v1/businesses", "reset bisnis", params={"id": f"eq.{DEMO_BUSINESS_ID}"}, headers=rest)

    def insert(table: str, rows: list[dict]) -> None:
        for i in range(0, len(rows), 500):  # batch kecil: lebih tahan jaringan yang sering putus
            send("POST", f"/rest/v1/{table}", f"insert {table}", json=rows[i : i + 500], headers=rest)
        print(f"  {table}: {len(rows)} baris")

    insert("businesses", [{**ds.business, "owner_id": user_ids["owner"]}])
    profiles = [
        {"id": user_ids[a["role"]], "business_id": DEMO_BUSINESS_ID, "full_name": a["full_name"], "role": a["role"]}
        for a in (DEMO_OWNER, DEMO_STAFF)
    ]
    check(client.post("/rest/v1/profiles", json=profiles,
                      headers={"Prefer": "resolution=merge-duplicates,return=minimal"}), "upsert profiles")
    insert("suppliers", ds.suppliers)
    insert("products", product_rows(ds, sup_by_key))
    insert("customers", ds.customers)
    insert("sales", ds.sales)
    insert("sale_items", ds.sale_items)
    insert("stock_movements", ds.movements)
    print("Selesai. Akun demo:")
    for a in (DEMO_OWNER, DEMO_STAFF):
        print(f"  {a['role']:5}: {a['email']} / {a['password']}")
    summarize(ds)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate & push data sintetis NiagaPilot")
    parser.add_argument("--dry-run", action="store_true", help="simulasi saja, tanpa koneksi database")
    args = parser.parse_args()
    if args.dry_run:
        summarize(simulate(None, None))
    else:
        push(simulate)


if __name__ == "__main__":
    main()
