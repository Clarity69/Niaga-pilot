import { callAi } from './aiService.js';
import { unwrap } from './db.js';
import { supabaseAdmin } from './supabase.js';

export type ProductLabel = 'laris' | 'stabil' | 'lambat' | 'berisiko_habis';

export interface ProductClassification {
  product_id: string;
  name: string;
  label: ProductLabel;
  confidence: number;
  reason: string;
  features: Record<string, number>;
}

interface SeriesRow {
  product_id: string;
  name: string;
  stock: number;
  min_stock: number;
  price: number;
  cost: number;
  daily_units: number[];
  days_since_last_sale: number | null;
}

/**
 * Klasifikasi seluruh produk aktif satu usaha. Data mentah dari fungsi SQL
 * `product_sales_series`, fitur & prediksi di AI service (POST /ml/classify).
 * Dipakai halaman Produk dan (F7) tool agent `classify_products`.
 */
export async function classifyCatalog(businessId: string) {
  const rows = unwrap(
    await supabaseAdmin.rpc('product_sales_series', { p_business_id: businessId, p_days: 30 }),
  ) as SeriesRow[];
  if (rows.length === 0) return { model_version: null, results: [] as ProductClassification[] };

  const out = await callAi<{
    model_version: string;
    results: Omit<ProductClassification, 'name'>[];
  }>('/ml/classify', {
    products: rows.map((r) => ({
      product_id: r.product_id,
      name: r.name,
      daily_units: r.daily_units,
      stock: r.stock,
      min_stock: r.min_stock,
      price: Number(r.price),
      cost: Number(r.cost),
      days_since_last_sale: r.days_since_last_sale,
    })),
  });
  const names = new Map(rows.map((r) => [r.product_id, r.name]));
  return {
    model_version: out.model_version,
    results: out.results.map((c) => ({ ...c, name: names.get(c.product_id) ?? '' })),
  };
}
