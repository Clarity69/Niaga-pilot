import { ClipboardList, Hand, Wrench } from 'lucide-react';
import { Term } from '../../components/ui/Term';

const STEPS = [
  {
    icon: ClipboardList,
    title: '1. Menyusun rencana',
    text: 'Instruksi Anda dipecah menjadi langkah-langkah yang bisa dilihat di panel Rencana.',
  },
  {
    icon: Wrench,
    title: '2. Memakai data usaha',
    text: 'Agent membaca penjualan, stok, dan supplier, lalu menyiapkan draf PO, promo, atau laporan.',
  },
  {
    icon: Hand,
    title: '3. Meminta persetujuan Anda',
    text: 'Aksi penting (kirim PO, ubah harga) tidak dijalankan sebelum Anda menyetujuinya.',
  },
];

/** Penjelasan singkat cara kerja agent, tampil sebelum instruksi pertama. */
export function HowItWorks() {
  return (
    <section
      aria-labelledby="how-title"
      className="rounded-2xl border border-dashed border-border bg-surface p-5"
    >
      <h2 id="how-title" className="mb-4 font-semibold text-ink-900">
        Cara kerja <Term>agent</Term>
      </h2>
      <ol className="grid gap-4 sm:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.title} className="flex gap-3 sm:flex-col">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <s.icon size={20} aria-hidden />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink-900">{s.title}</p>
              <p className="mt-0.5 text-sm text-ink-500">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
