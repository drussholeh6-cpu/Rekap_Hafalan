import { X, Eye, EyeOff, ChevronLeft, ChevronRight, Play, Check, Timer } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import '@fontsource/amiri-quran';
import './mushaf.css';

const baca = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
};
const tulis = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
};

const AWAL_JUZ = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];

async function ambil(p) {
  const r = await fetch(`/mushaf/utsmani/${String(p).padStart(3, '0')}.json`);
  if (!r.ok) throw new Error('gagal');
  return r.json();
}

export function Halaman({ tutup }) {
  const [p, setP] = useState(() => {
    const tersimpan = Number(baca('hal-terakhir', 582));
    return Number.isInteger(tersimpan) ? Math.min(604, Math.max(1, tersimpan)) : 582;
  });
  const [ayat, setAyat] = useState([]);
  const [info, setInfo] = useState('');
  const [uji, setUji] = useState(false);
  const [buka, setBuka] = useState({});
  const [pilih, setPilih] = useState(null);
  const [detik, setDetik] = useState(0);
  const lembar = useRef(null);
  const sentuh = useRef(null);
  const audio = useRef(null);
  const [jenis, setJenis] = useState('utsmani');
  const [gagal, setGagal] = useState(false);
  const ke = n => setP(Math.min(604, Math.max(1, n)));

  useEffect(() => {
    let batal = false;
    setAyat([]); setBuka({}); setPilih(null); setDetik(0); setInfo('Memuat…');
    tulis('hal-terakhir', p);
    ambil(p).then(a => { if (!batal) { setAyat(a); setInfo(''); } })
      .catch(() => { if (!batal) setInfo('Halaman gagal dimuat.'); });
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

  // Kecilkan huruf baris yang terlalu panjang agar tetap satu baris
  useLayoutEffect(() => {
    const pas = () => lembar.current?.querySelectorAll('.baris').forEach(b => {
      b.style.fontSize = '';
      let u = parseFloat(getComputedStyle(b).fontSize);
      while (b.scrollWidth > b.clientWidth && u > 10) b.style.fontSize = `${(u -= 0.5)}px`;
    });
    pas(); document.fonts?.ready.then(pas);
  }, [ayat, jenis]);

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
      <header className="atas">
        <button className="keluar" onClick={tutup} aria-label="Keluar dari mushaf"><X size={22} /></button>
        <select aria-label="Juz" value={AWAL_JUZ.filter(a => a <= p).length} onChange={e => ke(AWAL_JUZ[e.target.value - 1])}>
          {AWAL_JUZ.map((_, i) => <option key={i} value={i + 1}>Juz {i + 1}</option>)}
        </select>
        <b>{p}</b>
        <button aria-label="Uji hafalan" onClick={() => { setUji(!uji); setBuka({}); }}>{uji ? <EyeOff size={20} /> : <Eye size={20} />}</button>
      </header>
      <main onTouchStart={e => { sentuh.current = e.touches[0].clientX; }} onTouchEnd={lepas}>
        {info && <p>{info}</p>}
        {jenis === 'kudus' ? (gagal ? <p>Gambar halaman {p} belum tersedia.</p> :
          <img className="gambar" alt={`Mushaf Kudus halaman ${p}`} src={`/mushaf/kudus/${String(p).padStart(3, '0')}.jpg`} onError={() => setGagal(true)} />) :
        <div className="lembar" dir="rtl" lang="ar" ref={lembar}>
          {ayat.map(([tipe, isi], i) => tipe !== 'text' ? <div key={i} className={`baris ${tipe}`}>{isi}</div> :
            <div key={i} className={`baris ${p < 3 ? 'tengah' : ''}`}>
              {isi.map(([id, kata], j) => <span key={j} className={`${uji && !buka[id] ? 'samar' : ''} ${pilih === id ? 'aktif' : ''}`}
                onClick={() => { setPilih(id); setBuka({ ...buka, [id]: true }); }}>{kata}</span>)}
            </div>)}
        </div>}
      </main>
      <footer className="kendali">
        <button aria-label="Halaman berikutnya" onClick={() => ke(p + 1)}><ChevronLeft /></button>
        <button aria-label="Putar ayat 3 kali" disabled={!pilih} onClick={() => putar(pilih)}><Play size={20} /></button>
        <span>{kurang ? <><Timer size={16} /> {Math.floor(kurang / 60)}:{String(kurang % 60).padStart(2, '0')}</> : <Check size={20} />}</span>
        <button aria-label="Halaman sebelumnya" onClick={() => ke(p - 1)}><ChevronRight /></button>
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
      const izinAlarm = await LocalNotifications.checkExactNotificationSetting();
      if (izinAlarm.exact_alarm !== 'granted') {
        await LocalNotifications.changeExactNotificationSetting();
        return setInfo('Aktifkan izin alarm tepat waktu, lalu tekan Aktifkan lagi.');
      }
      const [hour, minute] = jam.split(':').map(Number);
      await LocalNotifications.schedule({ notifications: [{ id: 1, title: 'Waktunya mengaji', body: 'Buka HafalanKu dan lanjutkan hafalanmu.', schedule: { on: { hour, minute }, allowWhileIdle: true } }] });
      tulis('alarm-jam', jam);
      setInfo(`Pengingat harian pukul ${jam} aktif.`);
    } catch (error) {
      console.error('Alarm gagal dipasang', error);
      setInfo('Alarm gagal dipasang.');
    }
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

