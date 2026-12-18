import { api } from '../../lib/api';

/** Minta signed URL berumur pendek dari server, lalu unduh lewat tautan sementara. */
export async function downloadReport(id: string) {
  const { url } = await api<{ url: string; filename: string }>(`/api/reports/${id}/download`);
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
