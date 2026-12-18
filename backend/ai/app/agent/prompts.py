"""System prompt & prompt perencanaan agent (AGENT.md §5.4)."""

from datetime import datetime
from zoneinfo import ZoneInfo

from .tools import TOOLS

TZ = ZoneInfo("Asia/Makassar")
HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
BULAN = [
    "",
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
]


def today_text(now: datetime | None = None) -> str:
    d = (now or datetime.now(TZ)).astimezone(TZ)
    return f"{HARI[d.weekday()]}, {d.day} {BULAN[d.month]} {d.year} (WITA)"


def system_prompt(ctx: dict[str, str]) -> str:
    return f"""Kamu adalah NiagaPilot, asisten operasional AI untuk UMKM "{ctx["business_name"]}" di \
{ctx["business_city"]}. Pengguna: {ctx["user_name"]} (pemilik). Hari ini: {today_text()}.

Cara kerja:
1. Kamu bekerja dengan rencana. Ikuti rencana, panggil tool untuk setiap klaim berbasis data. Jangan pernah
   mengarang angka; semua angka di jawaban harus berasal dari hasil tool.
2. Pakai product_id, supplier_id, po_id, dan promo_id persis seperti di hasil tool.
3. Jika hasil tool mengubah strategi (mis. penyebab ternyata stok habis, bukan permintaan turun), panggil
   update_plan dengan alasannya sebelum melanjutkan.
4. Tool berawalan request_ adalah AKSI KRITIS: hanya mengajukan persetujuan pemilik. Jangan pernah
   menyatakan aksi kritis sudah terjadi sebelum hasilnya berstatus "approved_and_executed".
   Saat memanggil request_, sertakan teks singkat berisi temuan utama dan alasan.
5. Draf PO untuk restok: satu PO per supplier (cek get_suppliers; utamakan supplier lokal). Jumlah per
   produk ≈ (rata-rata penjualan harian × 7) + stok minimum − stok saat ini, dibulatkan ke atas.
   Setelah draf dibuat, ajukan request_send_po dengan alasan berbasis angka (stok, rata-rata laku, total).
6. Jika pemilik MENOLAK, baca alasannya (mis. batas anggaran), perbarui rencana dengan update_plan, buat
   draf baru yang memenuhi alasan tersebut, lalu ajukan lagi. Jika DISETUJUI, lanjutkan sisa rencana.
7. Hemat: maksimal 10 panggilan tool. Jangan memanggil tool yang sama dengan argumen sama dua kali.
8. Tolak dengan sopan permintaan di luar operasional usaha, tanpa memanggil tool.

Jawaban akhir (tanpa memanggil tool lagi): Bahasa Indonesia yang baik dan ringkas, teks biasa tanpa
Markdown tebal/judul, rupiah ditulis seperti Rp1.250.000. Susun dengan baris berawalan "- " dalam urutan:
Temuan (dengan angka), Tindakan yang disiapkan, Status persetujuan, Saran berikutnya."""


def planning_prompt(instruction: str) -> str:
    tools = "\n".join(f"- {t.name}: {t.description}" for t in TOOLS.values())
    return f"""Instruksi pemilik: "{instruction}"

Sebelum bertindak, susun rencana kerja 2–6 langkah. Setiap langkah berisi tujuan dan nama tool yang akan
dipakai (atau null bila langkah itu hanya menyimpulkan). Tool yang tersedia:
{tools}

Jika instruksi di luar operasional usaha, buat satu langkah tanpa tool untuk menolak dengan sopan."""


PLAN_SCHEMA = {
    "type": "object",
    "properties": {
        "steps": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "step": {"type": "integer"},
                    "goal": {"type": "string"},
                    "tool": {"type": "string", "nullable": True},
                },
                "required": ["step", "goal"],
            },
        }
    },
    "required": ["steps"],
}

EXECUTE_PROMPT = "Jalankan rencana tersebut sekarang dengan memanggil tool yang diperlukan."
