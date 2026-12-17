import { Capacitor } from '@capacitor/core';
import { App as Aplikasi } from '@capacitor/app';
import { createPortal } from 'react-dom';
import { BookOpen, Compass, Bell, Target, PenLine, Lock, LogIn, Home, Flame, Trash2, RefreshCw, ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import { Coordinates, CalculationParameters, PrayerTimes, Qibla } from 'adhan';
import { Halaman, Alarm, AWAL_JUZ, SURAH } from './Mushaf.jsx';
import './beranda.css';

const baca = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const jam = t => t.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

// Parameter mendekati Kemenag: Subuh 20°, Isya 18°, ihtiyat 2 menit
function jadwal([lat, lon]) {
  const p = new CalculationParameters('Other', 20, 18);
  p.adjustments = { fajr: 2, sunrise: -2, dhuhr: 2, asr: 2, maghrib: 2, isha: 2 };
  const t = new PrayerTimes(new Coordinates(lat, lon), new Date(), p);
  return [['Subuh', t.fajr], ['Dzuhur', t.dhuhr], ['Asar', t.asr], ['Maghrib', t.maghrib], ['Isya', t.isha]];
}

const API_SHOLAT = 'https://api.myquran.com/v3/sholat/jadwal/eda80a3d5b344bc40f3bc04f65b7a357/today';

const KOTA = [
  ['Lokasi perangkat', null],
  ['Jakarta', [-6.2088, 106.8456]],
  ['Bandung', [-6.9175, 107.6191]],
  ['Semarang', [-6.9667, 110.4167]],
  ['Yogyakarta', [-7.7956, 110.3695]],
  ['Surabaya', [-7.2504, 112.7688]],
  ['Malang', [-7.9826, 112.6308]],
  ['Kediri', [-7.8481, 111.9960]],
];

function Sholat({ lokasi, lokasiNama, cari, pilihLokasi, info }) {
  const hariIni = new Date().toLocaleDateString('sv');
  const [api, setApi] = useState(() => baca('sholat', null));
  useEffect(() => {
    if (lokasi) return;
    fetch(API_SHOLAT).then(r => r.json()).then(({ data }) => {
      const j = data.jadwal[hariIni];
      if (!j) return;
      const v = { tgl: hariIni, kota: data.kabko, j };
      setApi(v);
      try { localStorage.setItem('sholat', JSON.stringify(v)); } catch {}
    }).catch(() => {});
  }, [lokasi, hariIni]);
  const resmi = !lokasi && api?.tgl === hariIni;
  const daftar = resmi ? [['Subuh', api.j.subuh], ['Dzuhur', api.j.dzuhur], ['Asar', api.j.ashar], ['Maghrib', api.j.maghrib], ['Isya', api.j.isya]]
    : lokasi ? jadwal(lokasi).map(([n, t]) => [n, jam(t)]) : [];
  let tanggalHijriah = '';
  try {
    tanggalHijriah = new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date()).replace(/\bAH\b/i, '').trim();
  } catch {}
  const tanggalMasehi = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const namaLokasi = lokasiNama || (lokasi ? 'Lokasi perangkat' : 'Kediri');
  return (
    <div className="langit">
      <div className="tanggal-sholat">
        {tanggalHijriah && <small>{tanggalHijriah} Hijriah</small>}
        <small>{tanggalMasehi} Masehi</small>
      </div>
      <div className="waktu">{daftar.map(([n, t]) => <span key={n}>{n}<b>{t}</b></span>)}</div>
      <div className="lokasi-sholat">
        <select aria-label="Lokasi sholat" value={lokasiNama || (lokasi ? 'Lokasi perangkat' : 'Kediri')} onChange={e => {
          if (e.target.value === 'Lokasi perangkat') cari();
          else {
            const kota = KOTA.find(([nama]) => nama === e.target.value);
            if (kota) pilihLokasi(kota[1], kota[0]);
          }
        }}>
          <option>Lokasi perangkat</option>
          {KOTA.slice(1).map(([nama]) => <option key={nama}>{nama}</option>)}
        </select>
        <small>{namaLokasi}</small>
      </div>
      {info && <small className="lokasi-info">{info}</small>}
    </div>
  );
}

function Kiblat({ lokasi }) {
  const [arah, setArah] = useState(null);
  useEffect(() => {
    const f = e => { if (e.alpha != null) setArah((360 - e.alpha) % 360); };
    window.addEventListener('deviceorientationabsolute', f);
    return () => window.removeEventListener('deviceorientationabsolute', f);
  }, []);
  if (!lokasi) return <p>Aktifkan lokasi terlebih dahulu.</p>;
  const q = Qibla(new Coordinates(...lokasi));
  return (
    <div className="kiblat">
      <div className="piring"><div className="jarum" style={{ transform: `rotate(${q - (arah ?? 0)}deg)` }}>▲<br />🕋</div></div>
      <p>Kiblat {Math.round(q)}° dari utara</p>
      <small>{arah == null ? 'Kompas tidak terbaca. Panah dihitung dengan bagian atas layar menghadap utara.' : 'Pegang HP mendatar, jauhkan dari logam.'}</small>
    </div>
  );
}

const tgl = (mundur = 0) => { const d = new Date(); d.setDate(d.getDate() - mundur); return d.toLocaleDateString('sv'); };
const dibaca = mundur => baca(`baca:${tgl(mundur)}`, []).length;
const simpan = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

function Ringkasan() {
  const [, perbarui] = useState(0);
  useEffect(() => {
    const refresh = () => perbarui(n => n + 1);
    window.addEventListener('storage', refresh);
    window.addEventListener('hafalan-data', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('hafalan-data', refresh);
    };
  }, []);
  const target = baca('target', 2);
  const hariIni = dibaca(0);
  const persen = Math.min(100, Math.round(hariIni / target * 100));
  let streak = 0;
  for (let i = dibaca(0) >= target ? 0 : 1; i < 366 && dibaca(i) >= target; i++) streak++;
  return (
    <div className="kaca">
      <small className="ringkasan-keterangan">Satu halaman dihitung setelah dibaca 30 detik atau ditandai selesai.</small>
      <div className="ringkas">
        <div className="cincin" style={{ background: `conic-gradient(var(--g) ${persen}%, var(--line) 0)` }}><span>{persen}%</span></div>
        <div><b>{hariIni} / {target} halaman</b><small>dibaca hari ini</small><small><Flame size={14} /> {streak} hari berturut-turut</small></div>
      </div>
      <div className="pekan">{[6, 5, 4, 3, 2, 1, 0].map(m => { const n = dibaca(m); const d = new Date(); d.setDate(d.getDate() - m);
        return <span key={m}>{n || ''}<i className={n ? 'isi' : ''} />{d.toLocaleDateString('id-ID', { weekday: 'narrow' })}</span>; })}</div>
    </div>
  );
}

function TargetPribadi({ mengaji }) {
  const [target, setTarget] = useState(() => baca('target', 2));
  const [cek, setCek] = useState(() => baca('checkpoint', []));
  const [teks, setTeks] = useState('');
  const [mode, setMode] = useState('juz');
  const [surah, setSurah] = useState(1);
  const [juz, setJuz] = useState(1);
  const [awal, setAwal] = useState(1);
  const [akhir, setAkhir] = useState(20);
  const ubah = v => { setCek(v); simpan('checkpoint', v); };
  const bukaRentang = () => {
    const halaman = mode === 'surah' ? SURAH[surah - 1][1] : mode === 'juz' ? AWAL_JUZ[juz - 1] : Math.min(604, Math.max(1, awal));
    simpan('hal-terakhir', halaman);
    simpan('target-rentang', { mode, dari: halaman, sampai: mode === 'halaman' ? Math.min(604, Math.max(halaman, akhir)) : null });
    mengaji();
  };
  return (
    <>
      <div className="kaca">
        <b>Target harian: {target} halaman</b>
        <input type="range" min="1" max="20" value={target} onChange={e => { setTarget(+e.target.value); simpan('target', +e.target.value); window.dispatchEvent(new Event('hafalan-data')); }} />
      </div>
      <Ringkasan />
      <div className="kaca target-rentang">
        <b>Pilih bacaan target</b>
        <div className="target-mode">
          <button className={mode === 'surah' ? 'aktif' : ''} onClick={() => setMode('surah')}>Surat</button>
          <button className={mode === 'juz' ? 'aktif' : ''} onClick={() => setMode('juz')}>Juz</button>
          <button className={mode === 'halaman' ? 'aktif' : ''} onClick={() => setMode('halaman')}>Halaman</button>
        </div>
        {mode === 'surah' && <label>Surat<select value={surah} onChange={e => setSurah(+e.target.value)}>{SURAH.map(([nama], i) => <option key={nama} value={i + 1}>{i + 1}. {nama}</option>)}</select></label>}
        {mode === 'juz' && <label>Juz<select value={juz} onChange={e => setJuz(+e.target.value)}>{AWAL_JUZ.map((_, i) => <option key={i} value={i + 1}>Juz {i + 1}</option>)}</select></label>}
        {mode === 'halaman' && <div className="target-halaman"><label>Dari<input type="number" min="1" max="604" value={awal} onChange={e => setAwal(+e.target.value)} /></label><label>Sampai<input type="number" min="1" max="604" value={akhir} onChange={e => setAkhir(+e.target.value)} /></label></div>}
        <button className="utama" onClick={bukaRentang}>Buka mushaf</button>
      </div>
      <button className="utama" onClick={mengaji}>Lanjutkan dari halaman {baca('hal-terakhir', 582)}</button>
      <div className="kaca">
        <b>Checkpoint hafalan</b>
        <div className="baru">
          <input value={teks} placeholder="Mis. Hafal An-Naba 1–20" onChange={e => setTeks(e.target.value)} />
          <button disabled={!teks.trim()} onClick={() => { ubah([...cek, { id: Date.now(), teks: teks.trim(), ok: false }]); setTeks(''); }}>Tambah</button>
        </div>
        {!cek.length && <small>Belum ada checkpoint.</small>}
        {cek.map(c => <div className="butir" key={c.id}>
          <label><input type="checkbox" checked={c.ok} onChange={() => ubah(cek.map(x => x.id === c.id ? { ...x, ok: !x.ok } : x))} /> <span className={c.ok ? 'coret' : ''}>{c.teks}</span></label>
          <button aria-label="Hapus" onClick={() => ubah(cek.filter(x => x.id !== c.id))}><Trash2 size={16} /></button>
        </div>)}
      </div>
    </>
  );
}

export default function Ibadah({ items = [], page, go, onLogin }) {
  const [layar, setLayar] = useState(null);
  const [lokasi, setLokasi] = useState(() => baca('lokasi', null));
  const [lokasiNama, setLokasiNama] = useState(() => baca('lokasi-nama', ''));
  const [info, setInfo] = useState('');
  const [updateInfo, setUpdateInfo] = useState('');
  async function cari() {
    setInfo('Mencari lokasi…');
    try {
      const { coords } = await Geolocation.getCurrentPosition();
      const l = [coords.latitude, coords.longitude];
      setLokasi(l); setLokasiNama('Lokasi perangkat'); setInfo('Lokasi perangkat digunakan.');
      simpan('lokasi', l); simpan('lokasi-nama', 'Lokasi perangkat');
    } catch { setInfo('Lokasi gagal. Nyalakan GPS dan beri izin.'); }
  }
  const pilihLokasi = (koordinat, nama) => {
    setLokasi(koordinat); setLokasiNama(nama); setInfo('');
    simpan('lokasi', koordinat); simpan('lokasi-nama', nama);
  };
  const tutup = () => setLayar(null);
  // Tombol kembali HP menutup layar yang terbuka, bukan langsung keluar aplikasi
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const h = Aplikasi.addListener('backButton', () => { if (layar) setLayar(null); else Aplikasi.exitApp(); });
    return () => { h.then(x => x.remove()); };
  }, [layar]);
  const buka = k => { setLayar(k); if (k === 'kiblat' && !lokasi) cari(); };
  const periksaPembaruan = async () => {
    if (!Capacitor.isNativePlatform()) return;
    setUpdateInfo('Memeriksa pembaruan…');
    try {
      const infoAplikasi = await Aplikasi.getInfo();
      const manifestUrl = import.meta.env.VITE_APP_UPDATE_URL || '/app-update.json';
      const r = await fetch(manifestUrl);
      if (!r.ok) throw new Error('Manifest pembaruan tidak tersedia.');
      const manifest = await r.json();
      if (String(manifest.versionName || '') !== String(infoAplikasi.version)) {
        setUpdateInfo(`Versi baru ${manifest.versionName} tersedia.`);
        if (window.confirm(`Versi ${manifest.versionName} tersedia. Unduh pembaruan sekarang?`)) {
          window.location.href = manifest.apkUrl || import.meta.env.VITE_APK_URL || '/HafalanKu.apk';
        }
      } else {
        setUpdateInfo(`Aplikasi sudah versi terbaru (${infoAplikasi.version}).`);
      }
    } catch (error) {
      setUpdateInfo(error.message || 'Pembaruan gagal diperiksa.');
    }
  };
  const pindah = k => { tutup(); go?.(k); window.scrollTo(0, 0); };
  const lain = items.filter(([k]) => k !== 'dash');
  const setoran = lain.find(([k]) => k === 'setoran');
  const keSetoran = () => onLogin ? onLogin() : setoran && pindah('setoran');
  const tile = (key, Ikon, nama, klik, kunci) => <button key={key} onClick={klik}><i><Ikon size={26} />{kunci && <Lock size={13} className="gembok" />}</i>{nama}</button>;
  const nav = (Ikon, nama, klik, aktif) => <button className={aktif ? 'aktif' : ''} aria-label={nama} onClick={klik}><Ikon size={23} /></button>;
  const diBeranda = !page || page === 'dash';

  return (
    <div className="ibadah">
      {diBeranda && <>
        <div className="ibadah-header">
          <div><small>Selamat datang</small><b>HafalanKu</b></div>
          <span>{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
        <Sholat lokasi={lokasi} lokasiNama={lokasiNama} cari={cari} pilihLokasi={pilihLokasi} info={info} />
        <Ringkasan />
        
        <div className="menu">
          {tile('q', BookOpen, 'Al-Qur’an', () => buka('mushaf'))}
          {tile('k', Compass, 'Kiblat', () => buka('kiblat'))}
          {tile('a', Bell, 'Alarm', () => buka('alarm'))}
          {tile('t', Target, 'Target', () => buka('target'))}
          {Capacitor.isNativePlatform() && tile('u', RefreshCw, 'Perbarui', periksaPembaruan)}
        </div>
        {updateInfo && <small className="update-status" role="status">{updateInfo}</small>}
        <hr />
        <div className="menu">
          {onLogin ? <>{tile('s', PenLine, 'Input Setoran', onLogin, true)}{tile('l', LogIn, 'Masuk', onLogin)}</>
            : lain.map(([k, Ikon, nama]) => tile(k, Ikon, nama, () => pindah(k)))}
        </div>
      </>}
      {createPortal(<>
        {layar === 'mushaf' && <Halaman tutup={tutup} />}
        {layar === 'alarm' && <Alarm tutup={tutup} />}
        {(layar === 'kiblat' || layar === 'target') && <div className={`layar ${layar === 'target' ? 'target-layar' : ''}`}><header className="atas"><button className="keluar" onClick={tutup} aria-label="Kembali"><ArrowLeft size={22} /></button><div className="mushaf-judul"><small>{layar === 'kiblat' ? 'Arah' : 'Hafalan'}</small><b>{layar === 'kiblat' ? 'Kiblat' : 'Target pribadi'}</b></div><span aria-hidden="true" /></header>
          <main>{layar === 'kiblat' ? <section className="target-panel"><Kiblat lokasi={lokasi} /></section> : <section className="target-panel"><TargetPribadi mengaji={() => setLayar('mushaf')} /></section>}</main></div>}
        <nav className="bawah">
          {nav(Home, 'Beranda', () => pindah('dash'), diBeranda && !layar)}
          {nav(BookOpen, 'Mushaf', () => buka('mushaf'))}
          {(onLogin || setoran) && nav(onLogin ? Lock : PenLine, 'Setoran', keSetoran, page === 'setoran')}
          {nav(Target, 'Target', () => buka('target'), layar === 'target')}
        </nav>
      </>, document.body)}
    </div>
  );
}
