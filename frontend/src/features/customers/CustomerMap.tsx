import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { tokenColor } from '../../lib/chart';
import { formatNumber, formatRupiah } from '../../lib/format';
import type { AreaSales } from '../../lib/types';

// Pusat default Bontang, zoom 13 (DESIGN.md §8)
const BONTANG: L.LatLngTuple = [0.1333, 117.495];

/** Isi popup dibuat dengan DOM + textContent (bukan string HTML) agar nama area aman dari XSS. */
function popupContent(a: AreaSales): HTMLElement {
  const root = document.createElement('div');
  root.style.fontFamily = 'inherit';
  const title = document.createElement('strong');
  title.textContent = a.area;
  root.appendChild(title);
  for (const line of [
    `${formatNumber(a.customers)} pelanggan (${formatNumber(a.active_customers)} aktif)`,
    `${formatNumber(a.transactions)} transaksi`,
    `Total belanja ${formatRupiah(Number(a.revenue))}`,
  ]) {
    const p = document.createElement('div');
    p.textContent = line;
    root.appendChild(p);
  }
  return root;
}

/**
 * Peta sebaran pelanggan per area memakai Leaflet langsung (BSD-2-Clause) + tile OpenStreetMap.
 * Setiap area = satu lingkaran berwarna primary; ukurannya sebanding dengan total belanja.
 */
export function CustomerMap({ areas }: { areas: AreaSales[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  // Buat peta sekali saat komponen dipasang
  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, { center: BONTANG, zoom: 13, scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Perbarui lingkaran setiap data area berubah
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const located = areas.filter((a) => a.lat !== null && a.lng !== null);
    const max = Math.max(1, ...located.map((a) => Number(a.revenue)));
    for (const a of located) {
      const radius = 8 + Math.sqrt(Number(a.revenue) / max) * 22;
      L.circleMarker([a.lat!, a.lng!], {
        radius,
        color: tokenColor('--color-chart-1'),
        weight: 2,
        fillColor: tokenColor('--color-chart-1'),
        fillOpacity: 0.35,
      })
        .bindPopup(popupContent(a))
        .bindTooltip(a.area, { direction: 'top' })
        .addTo(layer);
    }
    if (located.length > 1) {
      map.fitBounds(L.latLngBounds(located.map((a) => [a.lat!, a.lng!] as L.LatLngTuple)), {
        padding: [40, 40],
        maxZoom: 14,
      });
    }
  }, [areas]);

  return (
    // `isolate` membatasi z-index internal Leaflet agar tidak menutupi header/drawer/modal
    <div className="relative isolate h-full min-h-80 overflow-hidden rounded-xl border border-border">
      <div
        ref={containerRef}
        className="h-full w-full"
        role="img"
        aria-label="Peta sebaran pelanggan per area di Bontang. Rincian tersedia di daftar area."
      />
      <div className="pointer-events-none absolute bottom-6 left-2 z-[1000] rounded-xl bg-surface/95 px-3 py-2 text-xs text-ink-900 shadow-sm">
        <p className="mb-1 font-semibold">Legenda</p>
        <p className="flex items-center gap-2">
          <span
            className="inline-block h-3 w-3 rounded-full border-2 border-primary-600 bg-primary-600/35"
            aria-hidden
          />{' '}
          Satu area
        </p>
        <p className="text-ink-500">Lingkaran besar = total belanja tinggi</p>
      </div>
    </div>
  );
}
