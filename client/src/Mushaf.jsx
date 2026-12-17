import { useEffect, useRef, useState } from 'react';
import './mushaf.css';

// Halaman awal tiap juz pada mushaf Madinah (604 halaman)
const AWAL = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582,605];

// Halaman 20 memuat sisa halaman juz, supaya tidak ada ayat terlewat
function halamanMushaf(juz, hal) {
  const semua = [];
  for (let p = AWAL[juz - 1]; p < AWAL[juz]; p++) semua.push(p);
  return hal < 20 ? semua.slice(hal - 1, hal) : semua.slice(19);
}

async function ambil(p) {
  const kunci = `mushaf:${p}`;
  try { const c = localStorage.getItem(kunci); if (c) return JSON.parse(c); } catch {}
  const r = await fetch(`https://api.alquran.cloud/v1/page/${p}/ar.alafasy`);
  if (!r.ok) throw new Error('gagal');
  const ayat = (await r.json()).data.ayahs.map(a => ({
    id: a.number, surah: a.surah.englishName, no: a.numberInSurah, teks: a.text, audio: a.audio
  }));
  try { localStorage.setItem(kunci, JSON.stringify(ayat)); } catch {}
  return ayat;
}

function Isi({ tutup }) {
  const [pos, setPos] = useState({ juz: 30, hal: 1 });
  const [ayat, setAyat] = useState([]);
  const [status, setStatus] = useState('');
  const [sembunyi, setSembunyi] = useState(false);
  const [terbuka, setTerbuka] = useState({});
  const [ulang, setUlang] = useState(3);
  const [main, setMain] = useState(null);
  const [detik, setDetik] = useState(0);
  const [selesai, setSelesai] = useState(false);
  const audio = useRef(null);
  const daftar = halamanMushaf(pos.juz, pos.hal);
  const jumlahHal = Math.min(20, AWAL[pos.juz] - AWAL[pos.juz - 1]);
  const target = 120 * daftar.length;

  function stop() { audio.current?.pause(); setMain(null); }

  useEffect(() => {
    let batal = false;
    stop(); setAyat([]); setTerbuka({}); setDetik(0); setSelesai(false); setStatus('Memuat…');
    Promise.all(daftar.map(ambil))
      .then(h => { if (!batal) { setAyat(h.flat()); setStatus(''); } })
      .catch(() => { if (!batal) setStatus('Gagal memuat. Sambungkan internet, lalu buka lagi.'); });
    return () => { batal = true; audio.current?.pause(); };
  }, [pos.juz, pos.hal]);

  // Timer hanya berjalan saat teks sudah tampil dan layar aktif
  useEffect(() => {
    if (!ayat.length) return;
    const t = setInterval(() => { if (!document.hidden) setDetik(d => d + 1); }, 1000);
    return () => clearInterval(t);
  }, [ayat]);

  function putar(a) {
    if (main === a.id) return stop();
    audio.current?.pause();
    let sisa = ulang;
    const s = new Audio(a.audio);
    s.onended = () => { if (--sisa > 0) s.play(); else setMain(null); };
    s.play().catch(() => setMain(null));
    audio.current = s; setMain(a.id);
  }

  const kurang = Math.max(0, target - detik);
  return (
    <div className="mushaf">
      <header>
        <button onClick={tutup}>Tutup</button>
        <select value={pos.juz} onChange={e => setPos({ juz: +e.target.value, hal: 1 })}>
          {Array.from({ length: 30 }, (_, i) => <option key={i} value={i + 1}>Juz {i + 1}</option>)}
        </select>
        <select value={pos.hal} onChange={e => setPos({ ...pos, hal: +e.target.value })}>
          {Array.from({ length: jumlahHal }, (_, i) => <option key={i} value={i + 1}>Hal {i + 1}</option>)}
        </select>
        <select value={ulang} onChange={e => setUlang(+e.target.value)}>
          {[1, 3, 5, 10].map(n => <option key={n} value={n}>Ulang {n}x</option>)}
        </select>
        <label><input type="checkbox" checked={sembunyi} onChange={e => { setSembunyi(e.target.checked); setTerbuka({}); }} /> Uji hafalan</label>
      </header>
      <main>
        {status && <p>{status}</p>}
        {ayat.map(a => (
          <section key={a.id}>
            <small>{a.surah} : {a.no} <button onClick={() => putar(a)}>{main === a.id ? 'Berhenti' : 'Putar'}</button></small>
            <p dir="rtl" lang="ar" className={sembunyi && !terbuka[a.id] ? 'samar' : ''}
              onClick={() => setTerbuka({ ...terbuka, [a.id]: !terbuka[a.id] })}>{a.teks}</p>
          </section>
        ))}
      </main>
      <footer>
        <button disabled={!ayat.length || kurang > 0 || selesai} onClick={() => setSelesai(true)}>
          {selesai ? 'Alhamdulillah, selesai' : kurang ? `Tunggu ${Math.floor(kurang / 60)}:${String(kurang % 60).padStart(2, '0')}` : 'Selesai Mengaji 1 Halaman'}
        </button>
      </footer>
    </div>
  );
}

export default function Mushaf() {
  const [buka, setBuka] = useState(false);
  return buka ? <Isi tutup={() => setBuka(false)} /> : <button className="mushaf-fab" onClick={() => setBuka(true)}>Mushaf</button>;
}
