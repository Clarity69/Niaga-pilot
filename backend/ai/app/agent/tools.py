"""Registry tool agent (AGENT.md §5.2).

Kategori menentukan perilaku loop:
- read       : membaca data / model.
- write_safe : membuat DRAF (tidak berdampak ke luar).
- critical   : HANYA membuat pending_action; loop berhenti menunggu keputusan owner.
LLM tidak pernah menulis SQL — setiap tool berupa fungsi dengan argumen pydantic tervalidasi.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from ..config import settings
from ..ml.model import classify
from ..ml.schemas import ProductSeries
from .internal_api import InternalApi
from .schema import to_gemini_schema

DATE = r"^\d{4}-\d{2}-\d{2}$"

Kind = Literal["read", "write_safe", "critical"]


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------------------------------------------------------------- argumen


class SalesSummaryArgs(Args):
    period_days: int = Field(7, ge=1, le=90, description="Panjang periode dalam hari (mis. 7 = 7 hari terakhir)")
    compare_previous: bool = Field(True, description="Bandingkan dengan periode sebelumnya yang sama panjang")


class TopProductsArgs(Args):
    period_days: int = Field(7, ge=1, le=90, description="Panjang periode dalam hari")
    limit: int = Field(5, ge=1, le=30, description="Jumlah produk")
    order: Literal["desc", "asc", "decline"] = Field(
        "desc", description="desc = terlaris, asc = paling lemah, decline = penurunan unit terbesar vs periode lalu"
    )


class StockLevelsArgs(Args):
    filter: Literal["all", "critical", "out_of_stock"] = Field(
        "critical", description="critical = stok ≤ minimum, out_of_stock = stok 0"
    )


class ProductIdsArgs(Args):
    product_ids: list[str] | None = Field(None, description="Daftar product_id; kosongkan untuk semua produk aktif")


class SalesByAreaArgs(Args):
    period_days: int = Field(30, ge=1, le=90, description="Panjang periode dalam hari")


class ReportArgs(Args):
    period_days: int = Field(7, ge=1, le=90, description="Periode laporan dalam hari (7 = mingguan, 30 = bulanan)")


class SuppliersArgs(Args):
    product_id: str | None = Field(None, description="Opsional: hanya supplier yang memasok produk ini")


class PoItem(Args):
    product_id: str = Field(description="product_id dari hasil tool")
    qty: int = Field(ge=1, le=1000, description="Jumlah unit yang dipesan")


class DraftPoArgs(Args):
    supplier_id: str = Field(description="supplier_id dari get_suppliers")
    items: list[PoItem] = Field(min_length=1, max_length=30, description="Item PO; semua harus dipasok supplier ini")
    note: str | None = Field(None, max_length=500, description="Catatan untuk supplier")


class DraftPromoArgs(Args):
    product_id: str
    discount_pct: float = Field(ge=5, le=50, description="Diskon persen (5–50)")
    days: int = Field(ge=1, le=30, description="Lama promo dalam hari")


class SendPoArgs(Args):
    po_id: str = Field(description="po_id dari create_draft_po")
    reason: str = Field(min_length=10, description="Alasan berbasis angka untuk pemilik")


class ApplyPromoArgs(Args):
    promo_id: str = Field(description="promo_id dari create_draft_promo")
    reason: str = Field(min_length=10, description="Alasan berbasis angka untuk pemilik")


class UpdatePriceArgs(Args):
    product_id: str
    new_price: float = Field(gt=0, description="Harga jual baru dalam rupiah")
    reason: str = Field(min_length=10, description="Alasan berbasis angka untuk pemilik")


class AdjustStockArgs(Args):
    product_id: str
    qty: int = Field(ge=0, description="Stok fisik hasil hitung (bukan selisih)")
    reason: str = Field(min_length=10, description="Alasan koreksi untuk pemilik")


class ProductionContextArgs(Args):
    target_date: str | None = Field(
        None, pattern=DATE, description="Tanggal produksi YYYY-MM-DD; kosongkan untuk hari produksi berikutnya"
    )


class ExtraOrder(Args):
    label: str = Field(min_length=1, max_length=80, description="Nama pesanan, mis. 'Snack Box 50 box isi 3'")
    box_count: int | None = Field(None, ge=1, le=2000, description="Jumlah box")
    pieces_per_box: int | None = Field(None, ge=1, le=50, description="Jumlah buah per box")
    total_pieces: int | None = Field(None, ge=1, le=5000, description="Jumlah buah total bila bukan per box")
    product_ids: list[str] = Field(min_length=1, max_length=30, description="Isi pesanan; jumlah dibagi rata")
    not_duplicate: bool | None = Field(
        None, description="true hanya bila pemilik memastikan ini pesanan lain dari yang sudah tercatat"
    )


class PlanConstraint(Args):
    product_id: str
    action: Literal["exclude", "min", "max", "set"] = Field(
        description="exclude = jangan dibuat, min/max = batas bawah/atas, set = jumlah tepat"
    )
    qty: int | None = Field(None, ge=0, le=5000, description="Wajib untuk min, max, set")
    reason: str | None = Field(None, max_length=200, description="Permintaan pemilik, singkat")


class DraftPlanArgs(Args):
    target_date: str = Field(pattern=DATE, description="target_date dari get_production_context")
    extra_orders: list[ExtraOrder] | None = Field(
        None, max_length=10, description="HANYA pesanan dari instruksi yang belum ada di recorded_orders"
    )
    constraints: list[PlanConstraint] | None = Field(None, max_length=50, description="Batasan per produk dari pemilik")
    max_total: int | None = Field(None, ge=1, le=100_000, description="Batas jumlah semua produk")
    max_cost: float | None = Field(None, gt=0, description="Batas modal dalam rupiah")
    use_leftover: bool | None = Field(None, description="false bila pemilik tidak mau memakai sisa kemarin")


class RequestPlanArgs(Args):
    plan_id: str = Field(description="plan_id dari create_draft_plan")
    reason: str = Field(min_length=10, max_length=1000, description="Alasan berbasis angka untuk pemilik")


class UpdatePlanArgs(Args):
    reason: str = Field(min_length=5, description="Mengapa rencana diubah (berdasarkan hasil tool/keputusan pemilik)")
    steps: list[str] = Field(min_length=1, max_length=10, description="Sisa langkah rencana yang baru, berurutan")


# ---------------------------------------------------------------- handler


async def _sales_summary(api: InternalApi, a: SalesSummaryArgs) -> Any:
    s = await api.get("/sales-summary", {"days": a.period_days})
    if not a.compare_previous:
        s = {k: v for k, v in s.items() if not k.endswith(("_prev", "_change_pct"))}
    return s


async def _top_products(api: InternalApi, a: TopProductsArgs) -> Any:
    return await api.get("/top-products", {"days": a.period_days, "limit": a.limit, "order": a.order})


async def _stock_levels(api: InternalApi, a: StockLevelsArgs) -> Any:
    return await api.get("/stock-levels", {"filter": a.filter})


async def _classify(api: InternalApi, a: ProductIdsArgs) -> Any:
    rows = (await api.get("/product-series"))["products"]
    if not rows:
        return {"products": []}
    series = [ProductSeries(**{**r, "price": float(r["price"]), "cost": float(r["cost"])}) for r in rows]
    version, results = classify(series)  # model lokal di AI service (bukan HTTP)
    names = {r["product_id"]: r["name"] for r in rows}
    wanted = set(a.product_ids or [])
    out = [
        {
            "product_id": c.product_id,
            "name": names[c.product_id],
            "label": c.label,
            "confidence": c.confidence,
            "reason": c.reason,
        }
        for c in results
        if not wanted or c.product_id in wanted
    ]
    counts: dict[str, int] = {}
    for c in out:
        counts[c["label"]] = counts.get(c["label"], 0) + 1
    return {"model_version": version, "counts": counts, "products": out}


async def _stockout(api: InternalApi, a: ProductIdsArgs) -> Any:
    return await api.get("/stockout", {"product_ids": ",".join(a.product_ids) if a.product_ids else None})


async def _by_area(api: InternalApi, a: SalesByAreaArgs) -> Any:
    return await api.get("/sales-by-area", {"days": a.period_days})


async def _suppliers(api: InternalApi, a: SuppliersArgs) -> Any:
    return await api.get("/suppliers", {"product_id": a.product_id})


async def _report(api: InternalApi, a: ReportArgs) -> Any:
    return await api.post("/reports", a.model_dump())


async def _draft_po(api: InternalApi, a: DraftPoArgs) -> Any:
    return await api.post("/purchase-orders", a.model_dump(exclude_none=True))


async def _draft_promo(api: InternalApi, a: DraftPromoArgs) -> Any:
    return await api.post("/promotions", a.model_dump())


async def _production_context(api: InternalApi, a: ProductionContextArgs) -> Any:
    return await api.get("/production-context", {"target_date": a.target_date})


async def _draft_plan(api: InternalApi, a: DraftPlanArgs) -> Any:
    return await api.post("/production-plans", a.model_dump(exclude_none=True))


async def _request_plan(api: InternalApi, a: RequestPlanArgs) -> Any:
    return await api.post("/production-plans/submit", a.model_dump())


def _pending(action_type: str) -> Callable[[InternalApi, Args], Awaitable[Any]]:
    async def handler(api: InternalApi, a: Args) -> Any:
        return await api.post("/pending-actions", {"action_type": action_type, **a.model_dump()})

    return handler


# ---------------------------------------------------------------- registry


@dataclass(frozen=True)
class Tool:
    name: str
    kind: Kind
    description: str
    args: type[Args]
    handler: Callable[[InternalApi, Any], Awaitable[Any]]

    def declaration(self) -> dict[str, Any]:
        d: dict[str, Any] = {"name": self.name, "description": self.description}
        schema = to_gemini_schema(self.args)
        if schema.get("properties"):
            d["parameters"] = schema
        return d


TOOLS: dict[str, Tool] = {
    t.name: t
    for t in [
        Tool(
            "get_production_context",
            "read",
            "Saran produksi yang sudah dihitung server untuk satu tanggal: per produk perkiraan eceran (forecast_qty), "
            "pesanan (order_qty), sisa layak jual (leftover_qty), saran (suggested_qty), plus recorded_orders dan "
            "warnings. Panggil ini lebih dulu untuk pertanyaan berapa yang harus dibuat.",
            ProductionContextArgs,
            _production_context,
        ),
        Tool(
            "create_draft_plan",
            "write_safe",
            "Susun draf rencana produksi. Kirim hanya maksud pemilik (pesanan yang belum tercatat, batasan); "
            "semua jumlah dihitung ulang oleh server. Tanpa batasan berarti memakai saran apa adanya.",
            DraftPlanArgs,
            _draft_plan,
        ),
        Tool(
            "request_production_plan",
            "critical",
            "KRITIS: ajukan draf rencana produksi ke pemilik. Pemilik bisa mengoreksi jumlah sebelum menyetujui. "
            "Rencana tidak berlaku sebelum disetujui.",
            RequestPlanArgs,
            _request_plan,
        ),
        Tool(
            "get_sales_summary",
            "read",
            "Omzet, jumlah transaksi, unit terjual, dan perbandingan dengan periode sebelumnya (persen perubahan).",
            SalesSummaryArgs,
            _sales_summary,
        ),
        Tool(
            "get_top_products",
            "read",
            "Produk terlaris, paling lemah, atau dengan penurunan unit terbesar; "
            "termasuk unit periode lalu dan stok saat ini.",
            TopProductsArgs,
            _top_products,
        ),
        Tool(
            "get_stock_levels",
            "read",
            "Stok minuman dan barang lain (bukan produk buatan harian): stok saat ini vs stok minimum per produk, "
            "rata-rata terjual per hari (14 hari), harga, modal, "
            "supplier (supplier_id, nama, lokal atau tidak), on_order (sudah dipesan, belum diterima), dan "
            "restock_qty (saran restok 7 hari, sudah dikurangi on_order; 0 berarti tidak perlu PO baru).",
            StockLevelsArgs,
            _stock_levels,
        ),
        Tool(
            "classify_products",
            "read",
            "Model machine learning: label laris/stabil/lambat/berisiko_habis per "
            "produk dengan tingkat keyakinan dan alasan.",
            ProductIdsArgs,
            _classify,
        ),
        Tool(
            "forecast_stockout",
            "read",
            "Perkiraan hari sampai stok habis dari rata-rata penjualan 14 hari. "
            "Tanpa product_ids: hanya produk yang habis/kritis/segera habis.",
            ProductIdsArgs,
            _stockout,
        ),
        Tool(
            "get_sales_by_area",
            "read",
            "Jumlah pelanggan, transaksi, dan omzet per area/kelurahan.",
            SalesByAreaArgs,
            _by_area,
        ),
        Tool(
            "get_suppliers",
            "read",
            "Daftar semua supplier (lokal atau tidak) beserta produk yang mereka pasok dan harga modal per unit. "
            "Panggil sekali tanpa argumen bila perlu; jangan per produk.",
            SuppliersArgs,
            _suppliers,
        ),
        Tool(
            "create_draft_po",
            "write_safe",
            "Buat draf purchase order (status draft, belum dikirim). Harga beli dihitung otomatis dari modal produk.",
            DraftPoArgs,
            _draft_po,
        ),
        Tool(
            "generate_report",
            "write_safe",
            "Buat laporan penjualan & stok (PDF + CSV) yang tersimpan di halaman Laporan: KPI vs periode lalu, "
            "tren harian, produk terlaris, per kategori, dan stok yang perlu perhatian.",
            ReportArgs,
            _report,
        ),
        Tool(
            "create_draft_promo",
            "write_safe",
            "Buat draf promo diskon (status draft, belum berlaku).",
            DraftPromoArgs,
            _draft_promo,
        ),
        Tool(
            "request_send_po",
            "critical",
            "KRITIS: ajukan persetujuan pemilik untuk MENGIRIM draf PO ke "
            "supplier. Tidak mengirim apa pun sebelum disetujui.",
            SendPoArgs,
            _pending("send_po"),
        ),
        Tool(
            "request_apply_promo",
            "critical",
            "KRITIS: ajukan persetujuan pemilik untuk MENERAPKAN draf promo.",
            ApplyPromoArgs,
            _pending("apply_promo"),
        ),
        Tool(
            "request_update_price",
            "critical",
            "KRITIS: ajukan persetujuan pemilik untuk MENGUBAH harga jual produk (maks. ±50%, tidak di bawah modal).",
            UpdatePriceArgs,
            _pending("update_price"),
        ),
        Tool(
            "request_adjust_stock",
            "critical",
            "KRITIS: ajukan persetujuan pemilik untuk KOREKSI stok ke angka stok fisik.",
            AdjustStockArgs,
            _pending("adjust_stock"),
        ),
    ]
}

# Bukan tool bisnis: cara agent mencatat revisi rencana (langkah ADAPT). Tidak dihitung dalam batas tool.
UPDATE_PLAN = {
    "name": "update_plan",
    "description": "Perbarui sisa rencana bila hasil tool atau keputusan pemilik mengubah strategi. "
    "Sertakan alasan singkat.",
    "parameters": to_gemini_schema(UpdatePlanArgs),
}


CORE = (
    "get_production_context",
    "create_draft_plan",
    "request_production_plan",
    "get_sales_summary",
    "get_top_products",
    "get_stock_levels",
    "generate_report",
)


def active_tools() -> dict[str, Tool]:
    """Tool yang boleh dilihat dan dipanggil LLM. Tool lama hanya ikut bila LEGACY_FEATURES aktif."""
    return TOOLS if settings.legacy_features else {n: TOOLS[n] for n in CORE}


def declarations() -> list[dict[str, Any]]:
    return [t.declaration() for t in active_tools().values()] + [UPDATE_PLAN]
