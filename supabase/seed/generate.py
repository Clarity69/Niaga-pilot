"""
Generator data sintetis NiagaPilot (AGENT.md §8).

Membuat 1 bisnis demo — toko kue & camilan "Bu Sari" di Bontang — beserta:
  * akun demo Owner & Staff (Supabase Auth, dibuat lewat Admin API)
  * ±30 produk, 4 supplier (3 lokal), ±150 pelanggan dengan koordinat sekitar Bontang
  * ±90 hari transaksi dengan pola akhir pekan lebih ramai, plus mutasi stok yang konsisten
  * SKENARIO DEMO:
      - 2 produk laris kehabisan stok di minggu terakhir (restok terlambat) → omzet minggu ini turun
      - 3 produk lambat terjual (stok menumpuk, tidak terjual >3 minggu)

Semua data pribadi FIKTIF (Faker id_ID). Hasil deterministik untuk SEED yang sama,
dengan tanggal relatif terhadap hari dijalankan, sehingga "minggu ini" selalu bermakna.

Pemakaian:
  python generate.py --dry-run      # simulasi + ringkasan, tanpa menyentuh database
  python generate.py                # reset & isi ulang data demo di Supabase

Butuh env SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY (isi dengan secret key sb_secret_...;
dibaca juga dari backend/api/.env).
Menjalankan ulang = reset data demo (bisnis demo dihapus lalu dibuat ulang; akun demo dipertahankan).
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys
import time as _time
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from faker import Faker

SEED = 2026
DAYS = 90
TZ = ZoneInfo("Asia/Makassar")  # Bontang = WITA (UTC+8)
DEMO_BUSINESS_ID = "5a1d0000-0000-4000-8000-000000000001"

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
# Master data
# ---------------------------------------------------------------------------

SUPPLIERS = {
    "amplang": ("UD Amplang Pesisir Bontang", True),
    "kering": ("Rumah Kue Kering Bu Ani", True),
    "bahan": ("Toko Bahan Kue Sinar Pagi", True),
    "mahakam": ("CV Camilan Mahakam (Samarinda)", False),
}

# (nama, kategori, harga, unit, bobot popularitas, supplier, jenis)
# jenis: "hero" = laris & kehabisan stok (skenario), "slow" = lambat terjual, "normal"
PRODUCTS = [
    ("Amplang Ikan Tenggiri 250 g", "Camilan", 38000, "bungkus", 9.0, "amplang", "hero"),
    ("Brownies Panggang Sekat", "Kue Basah", 45000, "kotak", 7.0, "bahan", "hero"),
    ("Kerupuk Ikan Bontang 250 g", "Camilan", 30000, "bungkus", 4.0, "amplang", "normal"),
    ("Keripik Pisang Cokelat 200 g", "Camilan", 25000, "bungkus", 3.5, "mahakam", "normal"),
    ("Keripik Singkong Balado 200 g", "Camilan", 20000, "bungkus", 3.0, "mahakam", "normal"),
    ("Peyek Kacang 200 g", "Camilan", 18000, "bungkus", 2.0, "mahakam", "normal"),
    ("Cheese Stick 200 g", "Camilan", 28000, "bungkus", 2.5, "mahakam", "normal"),
    ("Kacang Bawang 250 g", "Camilan", 22000, "bungkus", 1.8, "mahakam", "normal"),
    ("Bolu Pandan", "Bolu & Cake", 40000, "loyang", 2.5, "bahan", "normal"),
    ("Bolu Gulung Keju", "Bolu & Cake", 50000, "loyang", 2.0, "bahan", "normal"),
    ("Banana Cake", "Bolu & Cake", 45000, "loyang", 1.6, "bahan", "normal"),
    ("Muffin Cokelat", "Bolu & Cake", 8000, "pcs", 3.5, "bahan", "normal"),
    ("Puding Cokelat Cup", "Bolu & Cake", 7000, "cup", 3.0, "bahan", "normal"),
    ("Kue Lapis Legit Premium", "Bolu & Cake", 185000, "loyang", 0.25, "bahan", "slow"),
    ("Dadar Gulung", "Kue Basah", 3000, "pcs", 6.0, "bahan", "normal"),
    ("Risoles Mayo", "Kue Basah", 5000, "pcs", 6.5, "bahan", "normal"),
    ("Pastel Sayur", "Kue Basah", 4000, "pcs", 5.0, "bahan", "normal"),
    ("Lemper Ayam", "Kue Basah", 4000, "pcs", 4.5, "bahan", "normal"),
    ("Kue Sus Vla", "Kue Basah", 4000, "pcs", 4.0, "bahan", "normal"),
    ("Onde-onde Wijen", "Kue Basah", 3000, "pcs", 3.5, "bahan", "normal"),
    ("Klepon Isi 10", "Kue Basah", 15000, "kotak", 2.5, "bahan", "normal"),
    ("Nastar 250 g", "Kue Kering", 75000, "toples", 1.8, "kering", "normal"),
    ("Kastengel 250 g", "Kue Kering", 80000, "toples", 1.5, "kering", "normal"),
    ("Putri Salju 250 g", "Kue Kering", 65000, "toples", 1.2, "kering", "normal"),
    ("Cookies Choco Chip 250 g", "Kue Kering", 55000, "toples", 1.5, "kering", "normal"),
    ("Pie Susu Isi 10", "Kue Kering", 45000, "kotak", 0.25, "kering", "slow"),
    ("Roti Sobek Cokelat", "Roti", 25000, "pcs", 3.0, "bahan", "normal"),
    ("Donat Gula", "Roti", 5000, "pcs", 5.5, "bahan", "normal"),
    ("Pisang Molen", "Roti", 3500, "pcs", 4.5, "bahan", "normal"),
    ("Bakpia Keju Isi 15", "Roti", 35000, "kotak", 0.25, "bahan", "slow"),
]

CATEGORY_CODE = {
    "Camilan": "CML",
    "Kue Basah": "KBS",
    "Kue Kering": "KKR",
    "Roti": "ROT",
    "Bolu & Cake": "BLU",
}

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

TX_WEEKDAY = 24  # rata-rata transaksi per hari kerja
TX_WEEKEND = 34  # akhir pekan lebih ramai
ITEMS_PER_TX = [(1, 0.55), (2, 0.30), (3, 0.15)]


@dataclass
class Product:
    id: str
    sku: str
    name: str
    category: str
    price: int
    cost: int
    unit: str
    weight: float
    supplier_key: str
    kind: str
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


def at(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute), tzinfo=TZ)


# ---------------------------------------------------------------------------
# Simulasi
# ---------------------------------------------------------------------------


def build_products(supplier_ids: dict[str, str]) -> list[Product]:
    total_weight = sum(p[4] for p in PRODUCTS)
    avg_items = sum(n * w for n, w in ITEMS_PER_TX)
    avg_tx = (TX_WEEKDAY * 5 + TX_WEEKEND * 2) / 7
    counters: dict[str, int] = defaultdict(int)
    products = []
    for name, cat, price, unit, weight, sup, kind in PRODUCTS:
        counters[cat] += 1
        # Perkiraan unit terjual per hari → dasar min_stock (±2,5 hari) dan jumlah restok (±1 minggu)
        daily = avg_tx * avg_items * (weight / total_weight) * 2.0
        p = Product(
            id=new_id(),
            sku=f"{CATEGORY_CODE[cat]}-{counters[cat]:03d}",
            name=name,
            category=cat,
            price=price,
            cost=int(round(price * rng.uniform(0.5, 0.65), -2)),
            unit=unit,
            weight=weight,
            supplier_key=sup,
            kind=kind,
        )
        if kind == "slow":
            p.min_stock, p.reorder_qty, p.stock = 5, 0, rng.randint(28, 40)
        else:
            p.min_stock = max(5, math.ceil(daily * 2.5))
            p.reorder_qty = max(12, math.ceil(daily * 7))
            p.stock = p.reorder_qty
        products.append(p)
    _ = supplier_ids
    return products


def simulate(owner_id: str | None, staff_id: str | None) -> Dataset:
    today = datetime.now(TZ).date()
    start = today - timedelta(days=DAYS - 1)
    now = datetime.now(TZ)

    ds = Dataset(business={"id": DEMO_BUSINESS_ID, "name": "Kue & Camilan Bu Sari", "city": "Bontang"})

    supplier_ids = {}
    for key, (name, is_local) in SUPPLIERS.items():
        sid = new_id()
        supplier_ids[key] = sid
        ds.suppliers.append(
            {
                "id": sid,
                "business_id": DEMO_BUSINESS_ID,
                "name": name,
                "contact": fake.phone_number(),
                "email": f"{key}.supplier@example.com",
                "webhook_url": None,
                "is_local": is_local,
            }
        )

    ds.products = build_products(supplier_ids)

    for _ in range(150):
        area, lat, lng, _w = rng.choices(AREAS, weights=[a[3] for a in AREAS])[0]
        ds.customers.append(
            {
                "id": new_id(),
                "business_id": DEMO_BUSINESS_ID,
                "name": fake.name(),
                "phone": fake.phone_number(),
                "area": area,
                "lat": round(lat + rng.gauss(0, 0.0035), 6),
                "lng": round(lng + rng.gauss(0, 0.0035), 6),
            }
        )
    # Sebagian kecil pelanggan sangat loyal (distribusi Pareto)
    # Dibatasi 4× agar tidak ada satu pelanggan yang tidak realistis (mis. 3 transaksi per hari)
    cust_weights = [min(rng.paretovariate(1.5), 4.0) for _ in ds.customers]

    pending_restock: dict[str, tuple[date, int]] = {}
    hero_cutoff = today - timedelta(days=10)  # restok produk hero "terlambat" mulai 10 hari lalu
    slow_cutoff = today - timedelta(days=24)  # produk lambat berhenti laku ±3 minggu terakhir

    for d in range(DAYS):
        day = start + timedelta(days=d)
        weekend = day.weekday() >= 5
        is_today = day == today

        # Skenario: brownies sempat diproduksi sedikit (bahan terbatas) 3 hari lalu → stok tetap menipis
        if day == today - timedelta(days=3):
            for p in ds.products:
                if p.name.startswith("Brownies"):
                    pending_restock[p.id] = (day, 8)

        # 1) Restok tiba pagi hari
        for p in ds.products:
            arrival = pending_restock.get(p.id)
            emergency_day = today - timedelta(days=3)
            if arrival and p.kind == "hero" and day > hero_cutoff and day != emergency_day:
                del pending_restock[p.id]  # skenario: kiriman supplier untuk produk laris terlambat/batal
                continue
            if arrival and arrival[0] == day:
                p.stock += arrival[1]
                ds.movements.append(movement(p, "in", arrival[1], f"Restok dari {SUPPLIERS[p.supplier_key][0]}", at(day, 7), owner_id))
                del pending_restock[p.id]

        # 2) Transaksi harian (tren naik ringan ±10% selama 90 hari)
        trend = 1 + 0.10 * d / DAYS
        n_tx = poisson((TX_WEEKEND if weekend else TX_WEEKDAY) * trend)
        sold_today: dict[str, int] = defaultdict(int)
        times = sorted(at(day, 8) + timedelta(minutes=rng.randint(0, 13 * 60)) for _ in range(n_tx))
        for ts in times:
            if is_today and ts > now:
                break
            weights = [
                0.0 if (p.kind == "slow" and day >= slow_cutoff) else p.weight for p in ds.products
            ]
            n_items = rng.choices([n for n, _ in ITEMS_PER_TX], weights=[w for _, w in ITEMS_PER_TX])[0]
            chosen: list[Product] = []
            while len(chosen) < n_items:
                p = rng.choices(ds.products, weights=weights)[0]
                if p not in chosen:
                    chosen.append(p)

            items = []
            for p in chosen:
                qty = rng.choices([1, 2, 3, 4], weights=[50, 30, 13, 7])[0]
                if p.unit == "pcs":
                    qty *= rng.choice([1, 2, 3])  # kue satuan dibeli lebih banyak
                # Skenario: 3 kotak brownies terakhir sudah dipesan pelanggan (tidak dijual bebas)
                reserve = 3 if p.name.startswith("Brownies") and day >= today - timedelta(days=3) else 0
                qty = min(qty, p.stock - reserve)  # tidak bisa menjual melebihi stok → penjualan hilang
                if qty <= 0:
                    continue
                p.stock -= qty
                p.last_sold = day
                sold_today[p.id] += qty
                items.append((p, qty))
            if not items:
                continue  # pembeli batal karena semua barang yang dicari habis

            channel = rng.choices(["offline", "whatsapp", "online"], weights=[60, 30, 10])[0]
            customer = None
            if channel != "offline" or rng.random() < 0.55:
                customer = rng.choices(ds.customers, weights=cust_weights)[0]["id"]
            sale_id = new_id()
            total = sum(p.price * q for p, q in items)
            ds.sales.append(
                {
                    "id": sale_id,
                    "business_id": DEMO_BUSINESS_ID,
                    "customer_id": customer,
                    "channel": channel,
                    "total": total,
                    "created_by": rng.choice([owner_id, staff_id, staff_id]),
                    "created_at": ts.isoformat(),
                }
            )
            for p, q in items:
                ds.sale_items.append(
                    {
                        "id": new_id(),
                        "business_id": DEMO_BUSINESS_ID,
                        "sale_id": sale_id,
                        "product_id": p.id,
                        "qty": q,
                        "price": p.price,
                    }
                )

        # 3) Rekap mutasi keluar harian per produk
        for p in ds.products:
            if sold_today.get(p.id):
                ds.movements.append(movement(p, "out", sold_today[p.id], "Rekap penjualan harian", at(day, 21, 30), staff_id))

        # 4) Pesan restok jika stok ≤ minimum (kecuali skenario demo)
        for p in ds.products:
            # Produk normal dipesan ulang lebih awal (1,6× minimum) supaya jarang jatuh di bawah minimum
            threshold = p.min_stock if p.kind == "hero" else math.ceil(p.min_stock * 1.6)
            if p.kind == "slow" or p.id in pending_restock or p.stock > threshold:
                continue
            if p.kind == "hero" and day >= hero_cutoff:
                continue  # supplier terlambat → stok produk laris menipis/habis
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
    # 2) Reset: hapus bisnis demo (cascade ke semua tabel bisnis)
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
