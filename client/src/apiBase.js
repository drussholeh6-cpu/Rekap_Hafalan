// Di APK, path relatif /api/* diarahkan ke server produksi. Di web, variabel ini kosong.
const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
if (base) {
  const asli = window.fetch.bind(window);
  window.fetch = (url, opsi) =>
    asli(typeof url === 'string' && url.startsWith('/api') ? base + url : url, opsi);
}
