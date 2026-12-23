import { useCallback, useEffect, useState } from 'react';

export default function SheetsCard({ call }) {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => call('/api/sheets').then(setInfo).catch(() => setInfo(null)), [call]);
  useEffect(() => { load(); }, [load]);
  if (!info?.configured) return null;

  const run = async (task) => {
    setBusy(true);
    try { await task(); } catch (error) { window.toast(error.message || 'Gagal. Coba lagi.'); }
    await load();
    setBusy(false);
  };
  const connect = () => run(async () => { window.location.assign((await call('/api/sheets/connect', { method: 'POST' })).url); });
  const sync = () => run(async () => { await call('/api/sheets/sync', { method: 'POST' }); window.toast('Google Sheets sudah diperbarui'); });
  const disconnect = () => {
    if (!window.confirm('Putuskan Google Sheets? File di Google Drive tetap ada.')) return;
    run(() => call('/api/sheets', { method: 'DELETE' }));
  };

  return (
    <section className="institution-link-card">
      <div><b>Google Sheets</b><small>{info.error || (info.connected
        ? `Terhubung. Diperbarui otomatis${info.lastSync ? `, terakhir ${new Date(info.lastSync).toLocaleString('id-ID')}` : ''}.`
        : 'Simpan rekap setoran otomatis ke Google Drive lembaga.')}</small></div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(!info.connected || info.error) && <button type="button" className="gb sm" disabled={busy} onClick={connect}>Hubungkan Google</button>}
        {info.connected && <>
          <a className="gb sm" href={info.url} target="_blank" rel="noreferrer">Buka Sheet</a>
          <button type="button" className="gb sm" disabled={busy} onClick={sync}>Sinkron sekarang</button>
          <button type="button" className="gb sm" disabled={busy} onClick={disconnect}>Putuskan</button>
        </>}
      </div>
    </section>
  );
}
