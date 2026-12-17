import { useEffect, useState } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import { Coordinates, CalculationParameters, PrayerTimes, Qibla } from 'adhan';
import { Halaman, Alarm } from './Mushaf.jsx';
import { BookOpen, Compass, BellRing, NotebookPen, Home, UserRound } from 'lucide-react';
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

function Rekap() {
  const hari = new Date();
  const data = [...Array(7)].map((_, i) => {
    const d = new Date(hari); d.setDate(hari.getDate() - hari.getDay() + i);
    return baca(`baca:${d.toLocaleDateString('sv')}`, []).length;
  });
  return (
    <div className="kartu">
      <p>Pekan ini kamu telah ngaji <b>{data.reduce((a, b) => a + b)}</b> halaman</p>
      <div className="pekan">{data.map((n, i) => <span key={i}>{n || ''}<i className={n ? 'isi' : ''} />{'ASSRKJS'[i]}</span>)}</div>
    </div>
  );
}

export default function Beranda() {
  const [aktif, setAktif] = useState(true);
  const [layar, setLayar] = useState('beranda');
  const [lokasi, setLokasi] = useState(() => baca('lokasi', null));
  const [info, setInfo] = useState('');
  async function cari() {
    setInfo('Mencari lokasi…');
    try {
      const { coords } = await Geolocation.getCurrentPosition();
      const l = [coords.latitude, coords.longitude];
      setLokasi(l); setInfo('');
      try { localStorage.setItem('lokasi', JSON.stringify(l)); } catch {}
    } catch { setInfo('Lokasi gagal. Nyalakan GPS dan beri izin.'); }
  }
  useEffect(() => { if (!lokasi) cari(); }, []);
  useEffect(() => { document.body.style.paddingBottom = '72px'; }, []);
  useEffect(() => {
    const bukaBeranda = () => { setAktif(true); setLayar('beranda'); };
    window.addEventListener('hafalan-open-beranda', bukaBeranda);
    return () => window.removeEventListener('hafalan-open-beranda', bukaBeranda);
  }, []);
  const kembali = () => setLayar('beranda');
  const menu = [['mushaf', 'Al-Qur’an', 'mushaf', BookOpen], ['kiblat', 'Kiblat', 'kiblat', Compass], ['alarm', 'Pengingat', 'alarm', BellRing], ['app', 'Akun & Setoran', 'app', NotebookPen]];
  const buka = (tujuan) => {
    if (tujuan === 'app') {
      setAktif(false);
      window.dispatchEvent(new CustomEvent('hafalan-open-account'));
      return;
    }
    setLayar(tujuan);
  };

  if (!aktif) return null;

  return (
    <>
      {layar === 'mushaf' && <Halaman tutup={kembali} />}
      {layar === 'alarm' && <Alarm tutup={kembali} />}
      {(layar === 'beranda' || layar === 'kiblat') && (
        <div className="beranda">
          {layar === 'kiblat' ? <Kiblat lokasi={lokasi} /> : <>
            <div className="langit">
              <div className="tanggal">
                <small>{new Date().toLocaleDateString('id-ID-u-ca-islamic-umalqura', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} H</small>
                <b>{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b>
              </div>
              <div className="waktu">{lokasi && jadwal(lokasi).map(([n, t]) => <span key={n}>{n}<b>{jam(t)}</b></span>)}</div>
              <button onClick={cari}>{info || '📍 Perbarui lokasi'}</button>
            </div>
            <Rekap />
            <div className="menu">{menu.map(([k, nama, ke, I]) => <button key={k} onClick={() => buka(ke)}><i><I size={24} /></i>{nama}</button>)}</div>
          </>}
        </div>
      )}
      {layar !== 'mushaf' && (
        <nav className="bawah">
          {[['beranda', 'Beranda', Home], ['mushaf', 'Mushaf', BookOpen], ['app', 'Akun & Setoran', UserRound]].map(([k, n, I]) =>
            <button key={k} className={layar === k ? 'aktif' : ''} onClick={() => k === 'app' ? buka('app') : setLayar(k)}><I size={20} /><span>{n}</span></button>)}
        </nav>
      )}
    </>
  );
}
