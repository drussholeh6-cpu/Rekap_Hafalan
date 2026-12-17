import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import '@fontsource/amiri-quran';
import './mushaf.css';

const API = 'https://api.alquran.cloud/v1';
const baca = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const tulis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const ringkas = (a, surah) => ({ id: a.number, surah, no: a.numberInSurah, teks: a.text });
const AWAL_JUZ = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];

function susun15Baris(ayat) {
  const tokens = ayat.flatMap((a) => {
    const teks = `${a.teks} ﴿${a.no.toLocaleString('ar-EG')}﴾`;
    return teks.trim().split(/\s+/).map((token, index, all) => ({
      token,
      id: a.id,
      akhirAyat: index === all.length - 1,
    }));
  });
  if (!tokens.length) return [];
  const total = tokens.reduce((n, item) => n + item.token.length + 1, 0);
  const target = total / 15;
  const baris = [];
  let cur = [];
  let ids = [];
  let panjang = 0;
  tokens.forEach((item, i) => {
    cur.push(item.token);
    if (!ids.includes(item.id)) ids.push(item.id);
    panjang += item.token.length + 1;
    const tersisa = tokens.length - i - 1;
    const barisSisa = 15 - baris.length - 1;
    if (baris.length < 14 && (panjang >= target || (barisSisa > tersisa))) {
      baris.push({ teks: cur.join(' '), ids });
      cur = [];
      ids = [];
      panjang = 0;
    }
  });
  if (cur.length) baris.push({ teks: cur.join(' '), ids });
  while (baris.length < 15) baris.push({ teks: '', ids: [] });
  return baris.slice(0, 15);
}

async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('gagal');
  return (await r.json()).data;
}
async function ambil(p) {
  const simpan = baca(`hal:${p}`);
  if (simpan) return simpan;
  const ayat = (await json(`${API}/page/${p}/quran-uthmani`)).ayahs.map(a => ringkas(a, a.surah.englishName));
  tulis(`hal:${p}`, ayat);
  return ayat;
}
async function unduhSemua() {
  const hal = {};
  for (const s of (await json(`${API}/quran/quran-uthmani`)).surahs)
    for (const a of s.ayahs) (hal[a.page] ||= []).push(ringkas(a, s.englishName));
  // Hapus cache versi lama agar ruang cukup
  Object.keys(localStorage).filter(k => k.startsWith('mushaf:')).forEach(k => localStorage.removeItem(k));
  return Object.entries(hal).every(([p, v]) => tulis(`hal:${p}`, v));
}

export function Halaman({ tutup }) {
  const [p, setP] = useState(() => baca('hal-terakhir', 582));
  const [ayat, setAyat] = useState([]);
  const [info, setInfo] = useState('');
  const [uji, setUji] = useState(false);
  const [buka, setBuka] = useState({});
  const [pilih, setPilih] = useState(null);
  const [detik, setDetik] = useState(0);
  const [unduh, setUnduh] = useState('');
  const sentuh = useRef(null);
  const audio = useRef(null);
  const [jenis, setJenis] = useState(() => baca('mushaf-jenis', 'utsmani'));
  const [gagal, setGagal] = useState(false);
  const ke = n => setP(Math.min(604, Math.max(1, n)));

  useEffect(() => {
    let batal = false;
    setAyat([]); setBuka({}); setPilih(null); setDetik(0); setInfo('Memuat…');
    tulis('hal-terakhir', p);
    ambil(p).then(a => { if (!batal) { setAyat(a); setInfo(''); } })
      .catch(() => { if (!batal) setInfo('Halaman ini belum tersimpan. Sambungkan internet.'); });
    return () => { batal = true; audio.current?.pause(); };
  }, [p]);

  useEffect(() => {
    if (!ayat.length) return;
    const t = setInterval(() => { if (!document.hidden) setDetik(d => d + 1); }, 1000);
    return () => clearInterval(t);
  }, [ayat]);

  useEffect(() => { setGagal(false); }, [p, jenis]);
  // Catat halaman yang sudah dibaca 2 menit untuk rekap pekanan
  useEffect(() => {
    if (detik < 120) return;
    const k = `baca:${new Date().toLocaleDateString('sv')}`;
    tulis(k, [...new Set([...baca(k, []), p])]);
  }, [detik >= 120]);

  function putar(id) {
    audio.current?.pause();
    let sisa = 3;
    const s = new Audio(`https://cdn.islamic.network/quran/audio/128/ar.alafasy/${id}.mp3`);
    s.onended = () => { if (--sisa > 0) s.play(); };
    s.play().catch(() => setInfo('Audio butuh internet.'));
    audio.current = s;
  }
  // Seperti buku Arab: geser ke kanan = halaman berikutnya
  function lepas(e) {
    const dx = e.changedTouches[0].clientX - sentuh.current;
    if (Math.abs(dx) > 60) ke(p + (dx > 0 ? 1 : -1));
  }
  const kurang = Math.max(0, 120 - detik);

  return (
    <div className="layar">
      <header>
        <button onClick={tutup}>Tutup</button>
        <select value={AWAL_JUZ.filter(a => a <= p).length} onChange={e => ke(AWAL_JUZ[e.target.value - 1])}>
          {AWAL_JUZ.map((_, i) => <option key={i} value={i + 1}>Juz {i + 1}</option>)}
        </select>
        <select value={jenis} onChange={e => { setJenis(e.target.value); tulis('mushaf-jenis', e.target.value); }}>
          <option value="utsmani">Utsmani</option><option value="kudus">Kudus</option>
        </select>
        <button onClick={() => { setUji(!uji); setBuka({}); }}>{uji ? 'Tampilkan' : 'Uji hafalan'}</button>
        <button disabled={unduh === 'Mengunduh…'} onClick={() => {
          setUnduh('Mengunduh…');
          unduhSemua().then(ok => setUnduh(ok ? 'Tersimpan offline' : 'Memori penuh')).catch(() => setUnduh('Gagal, coba lagi'));
        }}>{unduh || 'Unduh offline'}</button>
      </header>
      <main onTouchStart={e => { sentuh.current = e.touches[0].clientX; }} onTouchEnd={lepas}>
        {info && <p>{info}</p>}
        {jenis === 'kudus' ? (gagal ? <p>Gambar halaman {p} belum tersedia.</p> :
          <img className="gambar" alt={`Mushaf Kudus halaman ${p}`} src={`/mushaf/kudus/${String(p).padStart(3, '0')}.jpg`} onError={() => setGagal(true)} />) :
        <div className="lembar lembar-15" dir="rtl" lang="ar">
          {susun15Baris(ayat).map((baris, i) => (
            <div key={i}
              className={`baris-quran ${uji && baris.ids.some(id => !buka[id]) ? 'samar' : ''} ${baris.ids.includes(pilih) ? 'aktif' : ''}`}
              onClick={() => {
                if (!baris.ids.length) return;
                setPilih(baris.ids[0]);
                setBuka(current => ({ ...current, ...Object.fromEntries(baris.ids.map(id => [id, true])) }));
              }}>{baris.teks}</div>
          ))}
        </div>}
      </main>
      <footer>
        <button onClick={() => ke(p + 1)}>‹ Lanjut</button>
        {pilih && <button onClick={() => putar(pilih)}>Putar 3x</button>}
        <b>Hal {p}</b>
        <span>{kurang ? `${Math.floor(kurang / 60)}:${String(kurang % 60).padStart(2, '0')}` : '✓ 2 menit'}</span>
        <button onClick={() => ke(p - 1)}>Balik ›</button>
      </footer>
    </div>
  );
}

export function Alarm({ tutup }) {
  const [jam, setJam] = useState(() => baca('alarm-jam', '05:00'));
  const [info, setInfo] = useState('');
  async function pasang(aktif) {
    if (!Capacitor.isNativePlatform()) return setInfo('Alarm hanya berjalan di aplikasi Android.');
    try {
      await LocalNotifications.cancel({ notifications: [{ id: 1 }] });
      if (!aktif) return setInfo('Alarm dimatikan.');
      if ((await LocalNotifications.requestPermissions()).display !== 'granted') return setInfo('Izin notifikasi ditolak.');
      const [hour, minute] = jam.split(':').map(Number);
      await LocalNotifications.schedule({ notifications: [{ id: 1, title: 'Waktunya mengaji', body: 'Buka HafalanKu dan lanjutkan hafalanmu.', schedule: { on: { hour, minute }, allowWhileIdle: true } }] });
      tulis('alarm-jam', jam);
      setInfo(`Pengingat harian pukul ${jam} aktif.`);
    } catch { setInfo('Alarm gagal dipasang.'); }
  }
  return (
    <div className="layar">
      <header><button onClick={tutup}>Tutup</button><b>Pengingat mengaji</b></header>
      <main>
        <input type="time" value={jam} onChange={e => setJam(e.target.value)} />
        <button onClick={() => pasang(true)} disabled={!jam}>Aktifkan</button>
        <button onClick={() => pasang(false)}>Matikan</button>
        <p>{info}</p>
      </main>
    </div>
  );
}

