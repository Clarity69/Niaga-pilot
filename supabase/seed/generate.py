"""
Generator data demo NiagaPilot. SELURUH data di sini SINTETIS.

Tidak ada transaksi, pelanggan, harga modal, atau catatan produksi dari toko sungguhan. Nama produk hanya
contoh menu usaha arem-arem; jumlah, harga modal, pemesan, dan akun dibangkitkan oleh kode ini.

Isi: 60 hari kegiatan (tutup hari Minggu) dengan rencana, produksi, penjualan, tutup hari, dan pesanan khusus.
Skenario yang sengaja dibuat supaya mudah diperagakan:
  * Arem Tuna Pedas Kemangi habis pada beberapa hari terakhir (permintaan lebih tinggi dari yang tercatat).
  * Arem Bukhari terlalu banyak dibuat, jadi sering terbuang.
  * Ada pesanan Snack Box untuk hari produksi berikutnya.
  * Hari ini belum ditutup, supaya alur tutup hari → rencana besok bisa dijalankan sendiri.

Pemakaian (dari folder utama proyek, lihat PETUNJUK.md):
  node scripts/isi-demo.mjs             # isi data demo; minta konfirmasi bila data demo sudah ada
  node scripts/isi-demo.mjs --dry-run   # ringkasan saja, tanpa menyentuh database

Yang disentuh di database HANYA usaha demo dengan DEMO_BUSINESS_ID dan tiga akun demo di bawah.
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

SEED = 2027
DAYS = 60
TZ = ZoneInfo("Asia/Makassar")
BUSINESS_ID = "5a1d0000-0000-4000-8000-000000000027"
BUSINESS = {"id": BUSINESS_ID, "name": "Warung Arem Bu Sari", "city": "Bontang"}

ACCOUNTS = {
    "owner": ("pemilik.demo@example.com", "Sari (Pemilik)", "owner"),
    "staff1": ("dimas.demo@example.com", "Dimas (Karyawan)", "staff"),
    "staff2": ("rani.demo@example.com", "Rani (Karyawan)", "staff"),
}

# nama, kategori, harga, modal, satuan, bobot laku, dibuat sendiri?
CATALOG = [
    ("Arem Ayam Gurih", "Arem-arem", 8000, 4500, "buah", 16, True),
    ("Arem Tuna Pedas Kemangi", "Arem-arem", 8000, 4700, "buah", 14, True),
    ("Arem Mie", "Arem-arem", 8000, 4200, "buah", 10, True),
    ("Arem Bukhari", "Arem-arem", 8000, 4700, "buah", 6, True),
    ("Arem Hati Sapi Lombok Ijo", "Arem-arem", 10000, 6000, "buah", 5, True),
    ("Arem Daging Kreni", "Arem-arem", 12000, 7000, "buah", 4, True),
    ("Lemper Ayam", "Kue", 5000, 2800, "buah", 8, True),
    ("Risoles Mayo", "Kue", 5000, 2700, "buah", 9, True),
    ("Dadar Gulung", "Kue", 4000, 2000, "buah", 7, True),
    ("Kue Lumpur", "Kue", 4000, 2100, "buah", 5, True),
    ("Es Teh", "Minuman", 8000, 3000, "gelas", 7, False),
    ("Kopi Susu Aren", "Minuman", 18000, 9000, "gelas", 4, False),
    ("Americano", "Minuman", 15000, 6000, "gelas", 2, False),
    ("Air Mineral", "Minuman", 5000, 2500, "botol", 6, False),
]
# Produksi dibanding permintaan rata-rata (1.0 = pas). Selain daftar ini 1.2.
BIAS = {"Arem Tuna Pedas Kemangi": 0.9, "Arem Bukhari": 2.6}
CUSTOMERS = ["Bu Ratna", "Pak Hendra", "Kantor Kelurahan (contoh)", "Bu Lestari", "Panitia Arisan (contoh)", "Pak Yusuf"]

rng = random.Random(SEED)


def new_id() -> str:
    return str(uuid.UUID(int=rng.getrandbits(128), version=4))


def at(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute), tzinfo=TZ)


def poisson(lam: float) -> int:
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= limit:
            return k
        k += 1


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
    produced: bool
    stock: int = 0


@dataclass
class Dataset:
    products: list[Product] = field(default_factory=list)
    rows: dict[str, list[dict]] = field(default_factory=lambda: defaultdict(list))

    def add(self, table: str, **row) -> dict:
        row = {"id": new_id(), "business_id": BUSINESS_ID, **row}
        self.rows[table].append(row)
        return row


def is_open(day: date) -> bool:
    return day.weekday() != 6  # Minggu tutup


def next_open(day: date) -> date:
    day += timedelta(days=1)
    while not is_open(day):
        day += timedelta(days=1)
    return day


def simulate(users: dict[str, str | None]) -> Dataset:
    now = datetime.now(TZ)
    today = now.date()
    start = today - timedelta(days=DAYS)
    ds = Dataset()
    for n, (name, cat, price, cost, unit, weight, made) in enumerate(CATALOG, 1):
        ds.products.append(Product(new_id(), f"{cat[0]}{n:03d}", name, cat, price, cost, unit, weight, made))
    made = [p for p in ds.products if p.produced]
    arem = [p for p in made if p.category == "Arem-arem"]
    kue = [p for p in made if p.category == "Kue"]
    staff = [users["staff1"], users["staff2"]]

    def move(p: Product, kind: str, qty: int, note: str, ts: datetime, by) -> None:
        ds.add("stock_movements", product_id=p.id, type=kind, qty=qty, note=note, created_by=by, created_at=ts.isoformat())
        p.stock += qty if kind in ("in", "adjust") else -qty

    def sell(ts: datetime, lines: list[tuple[Product, int, float]], total: float, by, channel: str, pay: str,
             customer: str | None = None, order_id: str | None = None) -> None:
        short = any(p.stock < q for p, q, _ in lines)
        cash = float(math.ceil(total / 10000) * 10000) if pay == "cash" and not order_id else None
        s = ds.add("sales", channel=channel, total=total, created_by=by, created_at=ts.isoformat(), payment_method=pay,
                   cash_received=cash, customer_name=customer, special_order_id=order_id, stock_warning=short)
        for p, q, price in lines:
            ds.add("sale_items", sale_id=s["id"], product_id=p.id, qty=q, price=price)
            move(p, "out", q, "Pesanan khusus" if order_id else "Penjualan", ts, by)

    def order(due: date, created: datetime, boxes: int, per_box: int, done: bool) -> dict:
        """Snack Box: isi dicatat per produk karena mengikuti budget pemesan."""
        content = rng.sample(arem[:4], per_box - 1) + rng.sample(kue, 1)
        value = sum(p.price for p in content) + 2000  # kemasan
        total = boxes * value
        o = ds.add("special_orders", customer_name=rng.choice(CUSTOMERS), title=f"Snack Box isi {per_box}",
                   due_date=due.isoformat(), due_time=f"{rng.choice([8, 9, 13]):02d}:00", box_count=boxes,
                   total_price=total, deposit=round(total / 2, -3), note=None,
                   status="completed" if done else "confirmed", sale_id=None, created_by=rng.choice(staff),
                   created_at=created.isoformat(), updated_at=created.isoformat())
        for p in content:
            ds.add("special_order_items", order_id=o["id"], product_id=p.id, qty=boxes)
        o["_content"] = [(p, boxes) for p in content]
        return o

    for d in range(DAYS + 1):
        day = start + timedelta(days=d)
        if not is_open(day):
            continue
        live = day == today
        busy = {4: 1.15, 5: 1.25}.get(day.weekday(), 1.0)
        orders = []
        if not live and d > 3 and rng.random() < 0.18:
            orders.append(order(day, at(day - timedelta(days=3), 15), rng.choice([20, 25, 30, 40]), rng.choice([2, 3]), True))
        reserved = defaultdict(int)
        for o in orders:
            for p, q in o["_content"]:
                reserved[p.id] += q

        # Rencana pemilik + produksi pagi
        qty = {}
        for p in made:
            target = p.weight * BIAS.get(p.name, 1.2) * (1 if live else busy)
            leftover = max(0, p.stock)
            retail = max(0, round((target - leftover) * rng.uniform(0.95, 1.05)))
            qty[p.id] = (round(p.weight), leftover, retail + reserved[p.id])
        planned_at = at(day - timedelta(days=1), 20)
        if d > DAYS - 21 and planned_at <= now:
            plan = ds.add("production_plans", target_date=day.isoformat(), status="approved", note=None,
                          context={"warnings": [], "orders": []}, created_by=users["owner"], approved_by=users["owner"],
                          approved_at=planned_at.isoformat(), created_at=planned_at.isoformat())
            for p in made:
                f, left, q = qty[p.id]
                ds.add("production_plan_items", plan_id=plan["id"], product_id=p.id, forecast_qty=f,
                       order_qty=reserved[p.id], leftover_qty=left, suggested_qty=q, final_qty=q, basis={})
        cook = at(day, 5, 30)
        if cook <= now:
            for p in made:
                q = qty[p.id][2]
                if q > 0:
                    ds.add("production_entries", product_id=p.id, production_date=day.isoformat(), qty=q,
                           created_by=staff[0], created_at=cook.isoformat())
                    move(p, "in", q, "Produksi", cook, staff[0])
        for p in ds.products:
            if not p.produced and p.stock < p.weight * 3:
                ts = at(day, 6, 30)
                if ts <= now or d == 0:
                    move(p, "in", round(p.weight * 12), "Restok", ts, staff[1])

        for o in orders:
            ts = at(day, int(o["due_time"][:2]))
            base = sum(p.price * q for p, q in o["_content"])
            lines = [(p, q, round(o["total_price"] * p.price / base, 2)) for p, q in o["_content"]]
            sell(ts, lines, o["total_price"], rng.choice(staff), "whatsapp", "transfer", o["customer_name"], o["id"])
            o["updated_at"] = ts.isoformat()

        # Penjualan eceran: pembeli hanya mendapat yang masih ada
        times = sorted(at(day, rng.choices(range(7, 20), [3, 5, 5, 4, 4, 5, 4, 3, 3, 4, 4, 3, 2])[0], rng.randint(0, 59))
                       for _ in range(poisson(31 * busy)))
        for ts in times:
            if ts > now:
                break
            picks = rng.choices(ds.products, [p.weight for p in ds.products], k=rng.choices([1, 2, 3], [5, 4, 2])[0])
            lines = []
            for p in {p.id: p for p in picks}.values():
                q = min(rng.choices([1, 2, 3, 5], [5, 4, 2, 1])[0], p.stock)
                if q > 0:
                    lines.append((p, q, p.price))
            if lines:
                sell(ts, lines, sum(q * pr for _, q, pr in lines), rng.choice(staff),
                     rng.choices(["offline", "whatsapp", "online"], [85, 11, 4])[0],
                     rng.choices(["cash", "qris", "transfer"], [55, 38, 7])[0])

        # Tutup hari: sisa dihitung, sebagian masih layak jual besok
        if live:
            continue
        ts = at(day, 20, 30)
        closing = ds.add("daily_closings", closing_date=day.isoformat(), note=None, closed_by=rng.choice(staff),
                         closed_at=ts.isoformat())
        for p in made:
            expected = p.stock
            diff = rng.choices([0, -1], [96, 4])[0] if expected > 0 else 0
            counted = expected + diff
            keep = 0 if p.category == "Kue" or not is_open(day + timedelta(days=1)) else min(counted, round(p.weight * 0.15))
            waste = counted - keep
            ds.add("daily_closing_items", closing_id=closing["id"], product_id=p.id, expected_qty=expected,
                   kept_qty=keep, wasted_qty=waste)
            if diff:
                move(p, "adjust", diff, "Selisih hitung saat tutup hari", ts, closing["closed_by"])
            if waste:
                move(p, "out", waste, "Dibuang saat tutup hari", ts, closing["closed_by"])

    # Pesanan mendatang
    first = next_open(today)
    ordered = now - timedelta(hours=5)
    o1 = order(first, ordered, 30, 3, False)
    o1.update(customer_name="Bu Ratna", due_time="09:00", note="Diambil sendiri. Kemasan putih.")
    o2 = order(next_open(next_open(first)), ordered, 50, 2, False)
    o2.update(customer_name="Panitia Arisan (contoh)", due_time="13:00")
    for o in ds.rows["special_orders"]:
        o.pop("_content")
    return ds


def product_rows(ds: Dataset) -> list[dict]:
    return [
        {"id": p.id, "business_id": BUSINESS_ID, "sku": p.sku, "name": p.name, "category": p.category, "price": p.price,
         "cost": p.cost, "stock": p.stock, "min_stock": 0 if p.produced else round(p.weight * 3), "unit": p.unit,
         "is_active": True, "is_raw_material": False, "is_produced": p.produced}
        for p in ds.products
    ]


def summarize(ds: Dataset) -> None:
    sales = ds.rows["sales"]
    print(f"Usaha demo : {BUSINESS['name']} (semua data sintetis)")
    print(f"Jumlah     : {len(ds.products)} produk, {len(sales)} order, {len(ds.rows['production_entries'])} catatan produksi,"
          f" {len(ds.rows['daily_closings'])} tutup hari, {len(ds.rows['special_orders'])} pesanan khusus")
    last = [c["id"] for c in ds.rows["daily_closings"][-6:]]
    for p in (p for p in ds.products if p.produced):
        its = [i for i in ds.rows["daily_closing_items"] if i["product_id"] == p.id and i["closing_id"] in last]
        print(f"  {p.name:28} stok {p.stock:3}  6 hari terakhir: habis {sum(i['kept_qty'] + i['wasted_qty'] == 0 for i in its)}x,"
              f" terbuang {sum(i['wasted_qty'] for i in its)}")


# ---------------------------------------------------------------------------
# Kirim ke Supabase (memakai secret key di server/terminal, tidak pernah di browser)
# ---------------------------------------------------------------------------


def load_env() -> tuple[str, str, str]:
    env_file = Path(__file__).resolve().parents[2] / "backend" / "api" / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())
    url, key = os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    password = os.getenv("DEMO_PASSWORD", "")
    if not url or not key or "YOUR-PROJECT" in url or key.startswith("your-"):
        sys.exit("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diisi. Jalankan dulu: node scripts/siapkan.mjs")
    if len(password) < 10:
        sys.exit("DEMO_PASSWORD di backend/api/.env belum ada atau kurang dari 10 karakter.")
    return url.rstrip("/"), key, password


ACTIVE_WINDOW = timedelta(minutes=30)


def has_recent_activity(client, now: datetime) -> bool:
    """Ada yang sedang mencoba demo? Agent belum selesai, atau ada aksi tercatat, dalam 30 menit terakhir."""
    since = f"gte.{(now - ACTIVE_WINDOW).isoformat()}"
    for table, extra in (
        ("agent_runs", {"updated_at": since, "status": "in.(planning,running,awaiting_approval)"}),
        ("audit_logs", {"created_at": since}),
    ):
        res = client.get(f"/rest/v1/{table}", params={"select": "id", "limit": "1", "business_id": f"eq.{BUSINESS_ID}", **extra})
        # Gagal memeriksa: berhenti, jangan menebak bahwa demo sedang tidak dipakai
        if res.status_code >= 400:
            sys.exit(f"Gagal memeriksa aktivitas demo: {res.status_code} {res.text[:300]}")
        if res.json():
            return True
    return False


def connect():
    import httpx

    url, key, password = load_env()
    headers = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):  # key lama berbentuk JWT
        headers["Authorization"] = f"Bearer {key}"
    client = httpx.Client(base_url=url, headers=headers, timeout=httpx.Timeout(60, connect=15),
                          transport=httpx.HTTPTransport(retries=3))
    return client, password


def push(assume_yes: bool, skip_if_active: bool = False, connection=None, now: datetime | None = None) -> None:
    import httpx

    client, password = connection or connect()
    if skip_if_active and has_recent_activity(client, now or datetime.now(TZ)):
        print("Reset dilewati: demo dipakai dalam 30 menit terakhir.")
        return

    def send(method: str, path: str, what: str, **kw) -> httpx.Response:
        for attempt in range(4):
            try:
                res = client.request(method, path, **kw)
            except httpx.TransportError as e:
                print(f"  ! {what}: {type(e).__name__}, coba lagi ({attempt + 1}/3)")
                _time.sleep(2 * (attempt + 1))
                continue
            if attempt > 0 and res.status_code == 409:
                return res  # batch sudah tersimpan pada percobaan sebelumnya
            if res.status_code >= 400:
                hint = " (apakah supabase/semua-migrasi.sql sudah dijalankan?)" if res.status_code == 404 else ""
                sys.exit(f"Gagal {what}: {res.status_code}{hint} {res.text[:300]}")
            return res
        sys.exit(f"Gagal {what}: koneksi ke Supabase terus terputus.")

    found = send("GET", "/rest/v1/businesses", "memeriksa database", params={"id": f"eq.{BUSINESS_ID}", "select": "name"}).json()
    print(f"Proyek Supabase: {client.base_url}")
    if found and not assume_yes:
        print(f'Data demo "{found[0]["name"]}" sudah ada. Semua order dan catatan di dalamnya akan DIHAPUS lalu diisi ulang.')
        if input("Ketik RESET untuk lanjut: ").strip() != "RESET":
            sys.exit("Dibatalkan. Tidak ada yang diubah.")

    users = {u["email"]: u["id"] for u in
             send("GET", "/auth/v1/admin/users", "membaca akun", params={"per_page": 1000}).json().get("users", [])}
    ids: dict[str, str | None] = {}
    for k, (email, name, _role) in ACCOUNTS.items():
        if email in users:
            ids[k] = users[email]
            send("PUT", f"/auth/v1/admin/users/{ids[k]}", "memperbarui akun demo", json={"password": password})
        else:
            ids[k] = send("POST", "/auth/v1/admin/users", "membuat akun demo",
                          json={"email": email, "password": password, "email_confirm": True,
                                "user_metadata": {"full_name": name}}).json()["id"]

    ds = simulate(ids)
    summarize(ds)
    quiet = {"Prefer": "return=minimal"}
    listed = send("POST", "/storage/v1/object/list/reports", "daftar laporan", json={"prefix": BUSINESS_ID, "limit": 1000}).json()
    old = [f"{BUSINESS_ID}/{f['name']}" for f in listed if f.get("id")]
    if old:
        send("DELETE", "/storage/v1/object/reports", "hapus laporan demo lama", json={"prefixes": old})
    if found:
        # Isi pesanan & rencana menahan penghapusan produk, jadi dihapus lebih dulu
        for t in ("special_order_items", "production_plan_items"):
            send("DELETE", f"/rest/v1/{t}", f"reset {t}", params={"business_id": f"eq.{BUSINESS_ID}"}, headers=quiet)
        send("DELETE", "/rest/v1/businesses", "reset usaha demo", params={"id": f"eq.{BUSINESS_ID}"}, headers=quiet)

    def insert(table: str, rows: list[dict], upsert: bool = False) -> None:
        prefer = {"Prefer": "resolution=merge-duplicates,return=minimal"} if upsert else quiet
        for i in range(0, len(rows), 500):
            send("POST", f"/rest/v1/{table}", f"mengisi {table}", json=rows[i : i + 500], headers=prefer)

    insert("businesses", [{**BUSINESS, "owner_id": ids["owner"]}])
    insert("profiles", [{"id": ids[k], "business_id": BUSINESS_ID, "full_name": n, "role": r}
                        for k, (_e, n, r) in ACCOUNTS.items()], upsert=True)
    insert("products", product_rows(ds))
    for t in ("special_orders", "special_order_items", "sales", "sale_items", "stock_movements", "production_entries",
              "daily_closings", "daily_closing_items", "production_plans", "production_plan_items"):
        insert(t, ds.rows[t])
    sale_of = {s["special_order_id"]: s["id"] for s in ds.rows["sales"] if s["special_order_id"]}
    done = [{**o, "sale_id": sale_of[o["id"]]} for o in ds.rows["special_orders"] if o["id"] in sale_of]
    insert("special_orders", done, upsert=True)
    print("\nSelesai. Akun demo (kata sandi ada di DEMO_PASSWORD, berkas backend/api/.env):")
    for email, name, _ in ACCOUNTS.values():
        print(f"  {name:18} {email}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="ringkasan saja")
    ap.add_argument("--ya", action="store_true", help="lewati konfirmasi reset data demo")
    ap.add_argument("--skip-if-active", action="store_true", help="lewati bila demo dipakai dalam 30 menit terakhir")
    args = ap.parse_args()
    if args.dry_run:
        summarize(simulate({k: None for k in ACCOUNTS}))
    else:
        push(args.ya, args.skip_if_active)
