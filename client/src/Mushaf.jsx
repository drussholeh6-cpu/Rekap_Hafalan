import { ArrowLeft, Eye, EyeOff, ChevronLeft, ChevronRight, Play, Check, Timer } from 'lucide-react';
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

export const AWAL_JUZ = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];

export const SURAH = [
  ['Al-Fatihah',1],['Al-Baqarah',2],['Ali ‘Imran',50],['An-Nisa',77],['Al-Ma’idah',106],['Al-An’am',128],['Al-A’raf',151],['Al-Anfal',177],['At-Taubah',187],['Yunus',208],['Hud',221],['Yusuf',235],['Ar-Ra’d',249],['Ibrahim',255],['Al-Hijr',262],['An-Nahl',267],['Al-Isra',282],['Al-Kahf',293],['Maryam',305],['Taha',312],['Al-Anbiya',322],['Al-Hajj',332],['Al-Mu’minun',342],['An-Nur',350],['Al-Furqan',359],['Asy-Syu’ara',367],['An-Naml',377],['Al-Qasas',385],['Al-‘Ankabut',396],['Ar-Rum',404],['Luqman',411],['As-Sajdah',415],['Al-Ahzab',418],['Saba',428],['Fatir',434],['Ya Sin',440],['As-Saffat',446],['Sad',453],['Az-Zumar',457],['Ghafir',467],['Fussilat',477],['Asy-Syura',483],['Az-Zukhruf',489],['Ad-Dukhan',496],['Al-Jatsiyah',499],['Al-Ahqaf',502],['Muhammad',507],['Al-Fath',511],['Al-Hujurat',515],['Qaf',518],['Az-Zariyat',520],['At-Tur',523],['An-Najm',526],['Al-Qamar',528],['Ar-Rahman',531],['Al-Waqi’ah',534],['Al-Hadid',537],['Al-Mujadilah',542],['Al-Hasyr',545],['Al-Mumtahanah',549],['As-Saff',551],['Al-Jumu’ah',553],['Al-Munafiqun',554],['At-Taghabun',556],['At-Talaq',558],['At-Tahrim',560],['Al-Mulk',562],['Al-Qalam',564],['Al-Haqqah',566],['Al-Ma’arij',568],['Nuh',570],['Al-Jinn',572],['Al-Muzzammil',574],['Al-Muddassir',575],['Al-Qiyamah',577],['Al-Insan',578],['Al-Mursalat',580],['An-Naba',582],['An-Nazi’at',583],['‘Abasa',585],['At-Takwir',586],['Al-Infitar',587],['Al-Mutaffifin',587],['Al-Insyiqaq',589],['Al-Buruj',590],['At-Tariq',591],['Al-A’la',592],['Al-Gasyiyah',592],['Al-Fajr',593],['Al-Balad',594],['Asy-Syams',595],['Al-Lail',595],['Ad-Duha',596],['Al-Insyirah',596],['At-Tin',597],['Al-‘Alaq',597],['Al-Qadr',598],['Al-Bayyinah',598],['Az-Zalzalah',599],['Al-‘Adiyat',599],['Al-Qari’ah',600],['At-Takasur',601],['Al-‘Asr',601],['Al-Humazah',601],['Al-Fil',602],['Quraisy',602],['Al-Ma’un',602],['Al-Kausar',602],['Al-Kafirun',603],['An-Nasr',603],['Al-Lahab',603],['Al-Ikhlas',604],['Al-Falaq',604],['An-Nas',604]
];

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
  const [dicatat, setDicatat] = useState(false);
  const ke = n => setP(Math.min(604, Math.max(1, n)));
  const catatHalaman = () => {
    const k = `baca:${new Date().toLocaleDateString('sv')}`;
    const sudah = baca(k, []);
    if (!sudah.includes(p)) tulis(k, [...sudah, p]);
    setDicatat(true);
    window.dispatchEvent(new Event('hafalan-data'));
  };

  useEffect(() => {
    let batal = false;
    setAyat([]); setBuka({}); setPilih(null); setDetik(0); setInfo('Memuat…');
    setDicatat(baca(`baca:${new Date().toLocaleDateString('sv')}`, []).includes(p));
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
  // Catat halaman setelah dibaca 30 detik untuk rekap dan capaian harian
  useEffect(() => {
    if (detik !== 30) return;
    catatHalaman();
  }, [detik, p]);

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
  const kurang = Math.max(0, 30 - detik);
  const indeksSurah = SURAH.reduce((terpilih, [, mulai], i) => mulai <= p ? i : terpilih, 0);

  return (
    <div className="layar">
      <header className="atas">
        <button className="keluar" onClick={tutup} aria-label="Kembali"><ArrowLeft size={22} /></button>
        <div className="mushaf-judul"><small>Al-Qur’an</small><b>Halaman {p}</b></div>
        <button aria-label="Uji hafalan" onClick={() => { setUji(!uji); setBuka({}); }}>{uji ? <EyeOff size={20} /> : <Eye size={20} />}</button>
      </header>
      <div className="mushaf-pilihan">
        <label><span>Juz</span><select aria-label="Juz" value={AWAL_JUZ.filter(a => a <= p).length} onChange={e => ke(AWAL_JUZ[e.target.value - 1])}>
          {AWAL_JUZ.map((_, i) => <option key={i} value={i + 1}>Juz {i + 1}</option>)}
        </select></label>
        <label><span>Surat</span><select aria-label="Surat" value={indeksSurah} onChange={e => ke(SURAH[+e.target.value][1])}>
          {SURAH.map(([nama], i) => <option key={nama} value={i}>{i + 1}. {nama}</option>)}
        </select></label>
        <label className="halaman-pilih"><span>Halaman</span><input aria-label="Nomor halaman" type="number" min="1" max="604" value={p} onChange={e => ke(+e.target.value || 1)} /></label>
      </div>
      <main onTouchStart={e => { sentuh.current = e.touches[0].clientX; }} onTouchEnd={lepas}>
        {info && <p>{info}</p>}
        {jenis === 'kudus' ? (gagal ? <p>Gambar halaman {p} belum tersedia.</p> :
          <img className="gambar" alt={`Mushaf Kudus halaman ${p}`} src={`/mushaf/kudus/${String(p).padStart(3, '0')}.jpg`} onError={() => setGagal(true)} />) :
        <div className="lembar" dir="rtl" lang="ar" ref={lembar}>
          {ayat.map(([tipe, isi], i) => tipe !== 'text' ? <div key={i} className={`baris ${tipe}`}>{isi}</div> :
            <div key={i} className={`baris ${p < 3 ? 'tengah' : ''}`}>
              {isi.map(([id, kata], j) => {
                const penanda = kata.match(/([0-9٠-٩]+)$/);
                const teks = penanda ? kata.slice(0, penanda.index).trimEnd() : kata;
                const nomor = penanda ? penanda[1].replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : '';
                return <span key={j} className={`${uji && !buka[id] ? 'samar' : ''} ${pilih === id ? 'aktif' : ''}`}
                  onClick={() => { setPilih(id); setBuka({ ...buka, [id]: true }); }}>{teks}{nomor && <b className="ayat-marka" aria-label={`Ayat ${nomor}`}>{nomor}</b>}</span>;
              })}
            </div>)}
        </div>}
      </main>
      <footer className="kendali">
        <button aria-label="Halaman berikutnya" onClick={() => ke(p + 1)}><ChevronLeft /></button>
        <button aria-label="Putar ayat 3 kali" disabled={!pilih} onClick={() => putar(pilih)}><Play size={20} /></button>
        <button
          className={dicatat ? 'selesai' : ''}
          aria-label="Tandai halaman selesai"
          title={dicatat ? 'Halaman sudah tercatat' : 'Tandai halaman selesai'}
          onClick={catatHalaman}
        ><Check size={20} /></button>
        <span>{kurang ? <><Timer size={16} /> 0:{String(kurang).padStart(2, '0')}</> : <small>Tercatat</small>}</span>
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
    <div className="layar alarm-layar">
      <header className="atas"><button className="keluar" onClick={tutup} aria-label="Kembali"><ArrowLeft size={22} /></button><div className="mushaf-judul"><small>Pengingat</small><b>Alarm mengaji</b></div><span aria-hidden="true" /></header>
      <main>
        <section className="alarm-panel">
          <small>Waktu pengingat harian</small>
          <input className="alarm-jam" type="time" value={jam} onChange={e => setJam(e.target.value)} />
          <div className="alarm-actions">
            <button className="alarm-aktif" onClick={() => pasang(true)} disabled={!jam}>Aktifkan</button>
            <button onClick={() => pasang(false)}>Matikan</button>
          </div>
          {info && <p className="alarm-info" role="status">{info}</p>}
        </section>
      </main>
    </div>
  );
}

