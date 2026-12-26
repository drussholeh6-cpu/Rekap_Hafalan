import Ibadah from './Beranda.jsx';
import { useEffect, useMemo, useState, useCallback } from 'react';
import { BookOpen, LayoutDashboard, PenLine, GraduationCap, Users, UserCheck, Layers, Database, ScrollText, FileText, LogOut, Menu, Check, Sparkles, Sun, Moon, Download, X, MessageCircle, Bot } from 'lucide-react';
import { ChatPage, AsistenPage, usePoll } from './Chat.jsx';
import './chat.css';
import Chart, { Bars } from './Chart.jsx';
import { SetoranPage, UjianPage, LaporanPage, LaporanUjianPage, DataPage, UsersPage, LogPage, LoginPage, ActivationPage, InstitutionRegistrationPage, InstitutionsPage, Table, stars } from './Pages.jsx';
import { friendlyErrorMessage } from './messages.js';

const ROLE_LABEL = { developer: 'Super Admin', admin: 'Admin', ustadz: "Ustadz/ah" };
const TITLE = { dash: 'Dashboard', setoran: 'Input Setoran', ujian: 'Input Ujian', laporan: 'Laporan Setoran', 'laporan-ujian': 'Laporan Ujian', users: 'Pengguna & Akses', data: 'Santri & Import', institutions: 'Lembaga', log: 'Log Sistem', chat: 'Chat', asisten: 'Asisten Fitur' };
const INFO = {
  new: ['Apa yang baru', ['Waktu setoran dicatat otomatis oleh sistem dan tidak bisa diubah', 'Laporan statistik: jumlah santri yang setor per hari dan rata-rata halaman per setoran', 'Laporan Setoran menyediakan pencarian dan riwayat per santri', "Admin dapat mengatur akses Ustadz/ah di Pengguna & Akses"]],
  guideU: ['Panduan aplikasi', ['Buka Input Setoran, lalu pilih santri bimbingan Anda', 'Pilih jenis setoran, juz, dan rentang halaman mulai-sampai', 'Untuk Ziyadah, aplikasi menyarankan halaman lanjutan dari setoran sebelumnya; halaman tetap bisa diubah', 'Simpan. Waktu tercatat otomatis', 'Catat tasmi\u2019 dan ujian di menu Ujian Hafalan']],
  guideA: ['Panduan aplikasi', ["Tambah atau impor Ustadz/ah di Pengguna & Akses", "Impor santri dari template Excel di Santri & Import, lalu tinjau pratinjau sebelum menyimpan", 'Pantau laporan harian di Dashboard']],
};
const groups = (role) => [
  ['Utama', [['dash', LayoutDashboard]]], ['Hafalan', [['setoran', PenLine], ['ujian', GraduationCap], ['laporan', FileText], ['laporan-ujian', GraduationCap]]],
  ...(role !== 'ustadz' && role !== 'santri' ? [['Pengelolaan', [['users', Users], ['data', Database], ['institutions', Users]]]] : []),
  ...(role === 'developer' ? [['Sistem', [['log', ScrollText]]]] : []),
];
const ymd = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const f1 = (v) => String(v).replace('.', ',');
const sum = (a) => a.reduce((x, y) => x + y, 0);
const pageCount = (row) => Math.max(1, (row.h_akhir ?? row.h) - row.h + 1);
const pageRange = (row) => row.h_akhir != null && row.h_akhir !== row.h ? `${row.h}-${row.h_akhir}` : String(row.h);
const circ = 2 * Math.PI * 34;
const localizeTeacherLabel = (info, teacherLabel) =>
  [info[0], info[1].map((text) => text.replaceAll("Ustadz/ah", teacherLabel))];

export default function App() {
  const institutionSlug = window.location.pathname.split('/').filter(Boolean)[0] || '';
  const fragmentChatId = window.location.hash.startsWith('#chat=') ? window.location.hash.slice(6) : '';
  const fragmentPage = window.location.hash.startsWith('#page=') ? window.location.hash.slice(6) : '';
  const [auth, setAuth] = useState(null); const [authLoading, setAuthLoading] = useState(true);
  const [loginNotice, setLoginNotice] = useState('');
  const [routeInstitution, setRouteInstitution] = useState(null);
  const [routeInstitutionLoading, setRouteInstitutionLoading] = useState(Boolean(institutionSlug));
  const [routeInstitutionError, setRouteInstitutionError] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installHelp, setInstallHelp] = useState('');
  const [isInstalled, setIsInstalled] = useState(false);
  const [activationToken, setActivationToken] = useState(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    return fragment.get('type') === 'invite' ? fragment.get('access_token') || '' : '';
  });
  const [registrationView, setRegistrationView] = useState(false);
  const [institution, setInstitution] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('hafalanku-theme') === 'dark' ? 'dark' : 'light');
  const role = auth?.profile?.role; const [page, setPage] = useState(fragmentPage === 'institutions' ? 'institutions' : 'setoran'); const [side, setSide] = useState(false);
  const [perluLogin, setPerluLogin] = useState(false);
  useEffect(() => { if (auth) setPerluLogin(false); }, [auth]);
  const teacherLabel = institution?.teacher_label || "Ustadz/ah";
  const roleLabel = role === 'ustadz' ? teacherLabel : ROLE_LABEL[role];
  const [santri, setSantri] = useState([]); const [setoran, setSetoran] = useState([]); const [ujian, setUjian] = useState([]); const [users, setUsers] = useState([]);
  const [blocked, setBlocked] = useState(false); const [msg, setMsg] = useState(''); const [pre, setPre] = useState('');
  const [dashGroup, setDashGroup] = useState('all'); const [dashMustami, setDashMustami] = useState('all');
  const [range, setRange] = useState(7); const [active, setActive] = useState(6); const [info, setInfo] = useState(null);
  useEffect(() => { window.toast = (m) => { setMsg(m); clearTimeout(window.__t); window.__t = setTimeout(() => setMsg(''), 2400); }; }, []);
  useEffect(() => {
    const checkInstalled = () => setIsInstalled(
      window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    );
    const handleInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    checkInstalled();
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('hafalanku-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!institutionSlug) return undefined;
    let active = true;
    fetch(`/api/public/institutions/${encodeURIComponent(institutionSlug)}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(friendlyErrorMessage(result.error, 'Link lembaga belum dapat dibuka. Silakan coba lagi.'));
        return result;
      })
      .then((result) => {
        if (active) setRouteInstitution(result);
      })
      .catch((error) => {
        if (active) setRouteInstitutionError(error.message || 'Gagal memuat link lembaga.');
      })
      .finally(() => {
        if (active) setRouteInstitutionLoading(false);
      });
    return () => { active = false; };
  }, [institutionSlug]);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      if (activationToken) { setAuthLoading(false); return; }
      const saved = sessionStorage.getItem('hafalanku-session');
      if (!saved) { setAuthLoading(false); return; }
      try {
        const session = JSON.parse(saved);
        let response = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${session.access_token}` } });
        let result = await response.json();
        if (!response.ok && session.refresh_token) {
          response = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: session.refresh_token }),
          });
          result = await response.json();
          if (!response.ok) {
            const error = new Error(friendlyErrorMessage(result.error, 'Sesi login berakhir. Silakan masuk kembali.'));
            error.status = response.status;
            throw error;
          }
          sessionStorage.setItem('hafalanku-session', JSON.stringify(result));
          if (active) setAuth(result);
        } else if (!response.ok) {
          const error = new Error(friendlyErrorMessage(result.error, 'Sesi login berakhir. Silakan masuk kembali.'));
          error.status = response.status;
          throw error;
        } else if (active) {
          const restored = { ...session, profile: result.profile };
          sessionStorage.setItem('hafalanku-session', JSON.stringify(restored));
          setAuth(restored);
        }
      } catch (error) {
        sessionStorage.removeItem('hafalanku-session');
        if (error?.status === 403) setLoginNotice(error.message);
      } finally {
        if (active) setAuthLoading(false);
      }
    };
    restore();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const expire = () => { sessionStorage.removeItem('hafalanku-session'); setAuth(null); };
    window.addEventListener('auth-expired', expire);
    return () => window.removeEventListener('auth-expired', expire);
  }, []);

  useEffect(() => {
    if (!routeInstitution || !auth
      || auth.profile.institution_id === routeInstitution.id) return;
    sessionStorage.removeItem('hafalanku-session');
    setAuth(null);
    setSantri([]);
    setSetoran([]);
    setUjian([]);
    setUsers([]);
    setLoginNotice('Akun yang tersimpan bukan anggota lembaga pada link ini. Silakan masuk dengan akun lembaga yang sesuai.');
  }, [auth, routeInstitution]);

  const call = useCallback(async (url, o = {}) => {
    const headers = { 'Content-Type': 'application/json', ...(o.headers || {}) };
    if (auth?.access_token) headers.Authorization = `Bearer ${auth.access_token}`;
    const response = await fetch(url, { ...o, headers });
    let result = {};
    try { result = await response.json(); } catch { result = {}; }
    if (!response.ok) {
      if (response.status === 401) window.dispatchEvent(new Event('auth-expired'));
      const error = new Error(friendlyErrorMessage(result.error, 'Maaf, permintaan belum bisa diproses. Silakan coba lagi.'));
      error.status = response.status;
      throw error;
    }
    return result;
  }, [auth?.access_token]);

  const signIn = async (identifier, password) => {
    setLoginNotice('');
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, institutionSlug: institutionSlug || undefined }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(friendlyErrorMessage(result.error, 'Login belum berhasil. Periksa data Anda lalu coba lagi.'));
    sessionStorage.setItem('hafalanku-session', JSON.stringify(result));
    setAuth(result);
  };
  const activate = async (password) => {
    const response = await fetch('/api/auth/activate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activationToken}`,
      },
      body: JSON.stringify({ password }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(friendlyErrorMessage(result.error, 'Aktivasi belum berhasil. Silakan coba lagi atau minta undangan baru.'));
    sessionStorage.setItem('hafalanku-session', JSON.stringify(result));
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    setActivationToken('');
    setAuth(result);
  };
  const signOut = () => {
    sessionStorage.removeItem('hafalanku-session');
    setAuth(null); setSantri([]); setSetoran([]); setUjian([]); setUsers([]);
  };
  const installApp = async () => {
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isInstalled) {
      setInstallHelp('installed');
      return;
    }
    if (!installPrompt) {
      setInstallHelp(isIos ? 'ios' : 'pwa');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        window.toast('Aplikasi berhasil dipasang');
      }
    } catch (error) {
      window.toast(`Gagal memulai instalasi: ${error.message || 'Silakan coba lagi dari menu browser.'}`);
    }
  };
  const reload = useCallback(() => Promise.all([call('/api/santri'), call('/api/setoran'), call('/api/ujian'), role === 'ustadz' ? [] : call('/api/users')])
    .then(([a, b, c, d]) => { setBlocked(false); setSantri(a); setSetoran(b); setUjian(c); setUsers(d); })
    .catch((r) => { if (r && r.status === 403 && role === 'ustadz') { setBlocked(true); setSantri([]); setSetoran([]); setUjian([]); } }), [call, role]);
  useEffect(() => { if (auth) { reload(); setPage(fragmentChatId ? 'chat' : fragmentPage === 'institutions' ? 'institutions' : 'setoran'); setSide(false); } }, [auth?.profile?.id, reload]);
  useEffect(() => {
    if (!auth) return;
    call('/api/institutions')
      .then((rows) => {
        const selected = rows.find((item) => item.id === auth.profile.institution_id) || rows[0] || null;
        setInstitution(selected);
      })
      .catch(() => setInstitution(null));
  }, [auth?.profile?.id, auth?.profile?.institution_id, call]);
  const onInstitutionUpdated = (updated) => {
    if (updated.id === auth?.profile?.institution_id) setInstitution(updated);
  };

  const [unread, setUnread] = useState(0);
  const loadUnread = useCallback(async () => {
    if (!auth) { setUnread(0); return; }
    setUnread((await call('/api/chat/unread')).total);
  }, [auth?.profile?.id, call]);
  usePoll(loadUnread, 30000);

  // Optimistic UI: tampil dulu, kirim ke server (waktu setoran diisi server), batalkan jika gagal
  const add = (kind, setter, list) => async (row) => {
    const tmp = { ...row, t: row.t || new Date().toISOString(), id: 'tmp' + Date.now(), nama: santri.find((s) => s.id === row.s)?.n };
    setter([tmp, ...list]);
    try {
      const saved = await call(`/api/${kind}`, { method: 'POST', body: JSON.stringify(row) });
      setter((p) => p.map((x) => (x.id === tmp.id ? saved : x)));
      return saved;
    } catch {
      setter(list); window.toast('Maaf, data belum bisa disimpan. Silakan coba lagi.'); return null;
    }
  };
  const updateSetoran = async (id, row) => {
    try {
      const saved = await call(`/api/setoran/${id}`, { method: 'PATCH', body: JSON.stringify(row) });
      setSetoran((current) => current.map((item) => item.id === id ? saved : item).sort((a, b) => b.t.localeCompare(a.t)));
      return saved;
    } catch (error) {
      window.toast(error.message || 'Maaf, perubahan setoran belum bisa disimpan. Silakan coba lagi.');
      return null;
    }
  };
  const deleteSetoran = async (id) => {
    try {
      await call(`/api/setoran/${id}`, { method: 'DELETE' });
      setSetoran((current) => current.filter((item) => item.id !== id));
      window.toast('Setoran berhasil dihapus');
      return true;
    } catch (error) {
      window.toast(error.message || 'Maaf, setoran belum bisa dihapus. Silakan coba lagi.');
      return false;
    }
  };

  const n = range;
  const dl = useMemo(() => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return d; }), [n]);
  const label = dl.map((d) => `${d.getDate()}/${d.getMonth() + 1}`);
  const dashboardSantri = santri.filter((student) => (dashGroup === 'all' || (student.group || student.k || '') === dashGroup)
    && (dashMustami === 'all' || student.u === dashMustami));
  const dashboardSantriIds = new Set(dashboardSantri.map((student) => student.id));
  const dashboardSetoran = setoran.filter((row) => dashboardSantriIds.has(row.s));
  const dashboardUjian = ujian.filter((row) => dashboardSantriIds.has(row.s));
  const per = dl.map((d) => dashboardSetoran.filter((z) => ymd(z.t) === ymd(d)));
  const sPerDay = per.map((r) => new Set(r.map((z) => z.s)).size);
  const avgPg = per.map((r) => (r.length ? +(sum(r.map(pageCount)) / r.length).toFixed(1) : 0));
  const all = per.flat(); const avgS = f1((sum(sPerDay) / n).toFixed(1)); const avgAll = all.length ? f1((sum(all.map(pageCount)) / all.length).toFixed(1)) : '0';
  const done = new Set(dashboardSetoran.filter((z) => ymd(z.t) === ymd(new Date())).map((z) => z.s));
  const pct = dashboardSantri.length ? Math.round((done.size / dashboardSantri.length) * 100) : 0; const belum = dashboardSantri.length - done.size;
  const avg = dashboardSetoran.length ? f1((sum(dashboardSetoran.map((z) => z.r)) / dashboardSetoran.length).toFixed(1)) : '0';
  const todo = [...dashboardSantri].sort((a, b) => done.has(a.id) - done.has(b.id)).slice(0, 7);
  const ujianBulan = dashboardUjian.filter((x) => x.t.slice(0, 7) === ymd(new Date()).slice(0, 7)).length;
  const go = (k) => { setPage(k); setSide(false); };
  const pickRange = (v) => { setRange(v); setActive(v - 1); };
  const stats = [[Users, 'Santri', dashboardSantri.length, role === 'ustadz' ? 'bimbingan' : 'terdaftar'],
    ...(role !== 'ustadz' ? [[UserCheck, teacherLabel, users.length, `${users.filter((u) => u.on).length} akses aktif`]] : []),
    [Layers, 'Kelompok', new Set(dashboardSantri.map((s) => s.group || s.k).filter(Boolean)).size, 'berdasarkan kelompok'], [PenLine, 'Setor hari ini', done.size, `dari ${dashboardSantri.length} santri`], [GraduationCap, 'Ujian bulan ini', ujianBulan, 'tercatat']];
  const tabs = <div className="rtabs">{[7, 30].map((v) => <button key={v} className={range === v ? 'on' : ''} onClick={() => pickRange(v)}>{v} hari</button>)}</div>;
  const sub = (txt) => (all.length ? `Rata-rata ${txt} dalam ${n} hari terakhir` : 'Belum ada setoran di rentang ini');
  const dashboardGroups = [...new Set(santri.map((student) => student.group || student.k).filter(Boolean))].sort();
  const guide = localizeTeacherLabel(INFO[role === 'ustadz' ? 'guideU' : 'guideA'], teacherLabel);
  const installDialog = installHelp && <div className="ov" onClick={() => setInstallHelp('')}>
    <section className="card pad modal install-modal" role="dialog" aria-modal="true" aria-labelledby="install-help-title" onClick={(event) => event.stopPropagation()}>
      <div className="install-modal-head"><h2 id="install-help-title">{installHelp === 'installed' ? 'Aplikasi sudah terpasang' : 'Pasang Rekap Hafalan (PWA)'}</h2>
        <button type="button" className="gb ic sm" aria-label="Tutup" onClick={() => setInstallHelp('')}><X size={16} /></button></div>
      {installHelp === 'ios'
        ? <p className="mu">Di iPhone/iPad, buka menu Bagikan di Safari, pilih <b>Tambahkan ke Layar Utama</b>, lalu tekan <b>Tambah</b>.</p>
        : installHelp === 'installed'
          ? <p className="mu">Rekap Hafalan sudah terpasang di perangkat ini. Buka aplikasi dari layar utama atau daftar aplikasi.</p>
          : <p className="mu">Pasang versi web aplikasi (PWA): buka menu browser lalu pilih <b>Install aplikasi</b>, <b>Pasang aplikasi</b>, atau <b>Tambahkan ke layar utama</b>. Pemasangan memerlukan koneksi HTTPS.</p>}
      <button type="button" className="gb pri install-help-close" onClick={() => setInstallHelp('')}>Mengerti</button>
    </section>
  </div>;

  if (institutionSlug && routeInstitutionLoading) return <div className="login-shell"><p className="mu">Memuat lembaga…</p></div>;
  if (institutionSlug && routeInstitutionError) return <div className="login-shell"><section className="card pad login-card">
    <h1>Link lembaga tidak tersedia</h1><p className="mu">{routeInstitutionError}</p><a className="gb" href="/">Kembali ke halaman utama</a>
  </section></div>;
  if (routeInstitution && auth && auth.profile.institution_id !== routeInstitution.id) {
    return <div className="login-shell"><p className="mu">Memeriksa akses untuk lembaga ini…</p></div>;
  }
  if (authLoading) return <div className="login-shell"><p className="mu">Memeriksa sesi…</p></div>;
  if (!auth) return <>
    {perluLogin && <button type="button" className="gb sm" onClick={() => setPerluLogin(false)}>‹ Beranda</button>}
    {activationToken
      ? <ActivationPage onActivate={activate} />
      : registrationView
      ? <InstitutionRegistrationPage onClose={() => setRegistrationView(false)} />
      : <LoginPage
          onLogin={signIn}
          notice={loginNotice}
          institutionName={routeInstitution?.dashboard_name || routeInstitution?.name}
          teacherLabel={routeInstitution?.teacher_label || "Ustadz/ah"}
          onRegister={institutionSlug ? undefined : () => setRegistrationView(true)}
        />}
    {installDialog}
  </>;

  return (
    <div className="app">
      <aside className={`side ${side ? 'open' : ''}`}>
        <div className="sb"><span className="lg"><BookOpen size={18} /></span><b>{institution?.dashboard_name || 'HafalanKu'}</b></div>
        <nav>{groups(role).map(([g, items]) => <div className="grp" key={g}><small>{g}</small>
          {items.map(([k, I]) => <button key={k} className={`ni ${page === k ? 'on' : ''}`} onClick={() => go(k)}><I size={18} />{TITLE[k]}{k === 'chat' && unread > 0 && <i className="badge">{unread}</i>}</button>)}</div>)}
          <button type="button" className="ni install-app-nav" onClick={installApp}><Download size={18} />Pasang aplikasi (PWA)</button>
        </nav>
        <div className="prof">
          <div className="pr1"><span className="av">{auth.profile.nama.slice(0, 2).toUpperCase()}</span><div><b>{auth.profile.nama}</b><small>{roleLabel}</small></div></div>
          <button className="gb sm" onClick={signOut}><LogOut size={15} /> Keluar</button>
        </div>
      </aside>
      {side && <div className="scrim" onClick={() => setSide(false)} />}

      <div className="mainw">
        <div className="mtop"><button className="gb ic" aria-label="Buka menu" onClick={() => setSide(true)}><Menu size={18} /></button><b>{institution?.dashboard_name || 'HafalanKu'}</b></div>
        <main className="page">
          <div className="ph"><div><h1>{page === 'dash' ? `Selamat datang, ${auth.profile.nama}` : TITLE[page]}</h1>{page === 'dash' && <small>{roleLabel} · {role === 'ustadz' ? `${santri.length} santri bimbingan` : 'Semua kelompok'}</small>}</div>
            <div className="acts header-actions">            {page === 'dash' && !blocked && <><button className="gb sm" onClick={() => setInfo(localizeTeacherLabel(INFO.new, teacherLabel))}><Sparkles size={15} /> Apa yang baru</button><button className="gb sm" onClick={() => setInfo(guide)}><BookOpen size={15} /> Panduan aplikasi</button></>}
              <button type="button" className="gb sm theme-toggle" aria-label={`Aktifkan mode ${theme === 'dark' ? 'terang' : 'gelap'}`} title={`Mode ${theme === 'dark' ? 'terang' : 'gelap'}`}
                onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}<span>{theme === 'dark' ? 'Terang' : 'Gelap'}</span></button></div></div>
          {blocked ? <section className="card pad"><h2>Akses menunggu persetujuan</h2><p className="mu">Akun {teacherLabel} Anda belum diaktifkan. Silakan konfirmasi kepada pihak pondok agar akses dapat dibuka.</p></section> : <>
            <Ibadah page={page} go={go} items={blocked ? [] : groups(role).flatMap(([, i]) => i).map(([k, I]) => [k, I, TITLE[k]])} />
            {page === 'dash' && <>
            {role !== 'ustadz' && <div className="card pad bar dash-filters"><label><span>Kelompok</span><select value={dashGroup} onChange={(event) => setDashGroup(event.target.value)}><option value="all">Semua kelompok</option>{dashboardGroups.map((group) => <option key={group} value={group}>{group}</option>)}</select></label>
              <label><span>{teacherLabel}</span><select value={dashMustami} onChange={(event) => setDashMustami(event.target.value)}><option value="all">Semua {teacherLabel}</option>{users.map((user) => <option key={user.id} value={user.id}>{user.n}</option>)}</select></label></div>}
              <div className="bans">
                <div className="card ban"><span className="bi"><PenLine size={18} /></span><div><b>{belum > 0 ? `${belum} santri belum setor hari ini` : 'Semua santri sudah setor hari ini'}</b><small>{belum > 0 ? 'Catat setoran sebelum hari berakhir' : 'Tidak ada yang tertinggal'}</small></div><button className="gb sm" onClick={() => { setPre(''); go('setoran'); }}>Isi setoran</button></div>
                {role !== 'ustadz'
                  ? <div className="card ban"><span className="bi"><Users size={18} /></span><div><b>{users.filter((u) => !u.on).length} akun {teacherLabel} nonaktif</b><small>Atur siapa saja yang boleh masuk</small></div><button className="gb sm" onClick={() => go('users')}>Atur akses</button></div>
                  : <div className="card ban"><span className="bi"><GraduationCap size={18} /></span><div><b>Catat hasil ujian</b><small>Tasmi’, kenaikan juz, dan ujian akhir</small></div><button className="gb sm" onClick={() => go('ujian')}>Catat ujian</button></div>}
              </div>
              <div className="stats5">{stats.map(([I, l, v, s]) => <div className="card stat" key={l}><span className="sl"><I size={15} /> {l}</span><b>{v}</b><small>{s}</small></div>)}</div>
              <div className="dgrid">
                <div className="dcol">
                  <section className="card pad"><div className="rh"><div><h2>Santri yang setor per hari</h2><small>{sub(`${avgS} santri per hari`)}</small></div>{tabs}</div>
                    <Chart labels={label} steps={sPerDay} active={active} onPick={setActive} unit="santri" /></section>
                  <section className="card pad"><div className="rh"><div><h2>Rata-rata halaman per setoran</h2><small>{sub(`${avgAll} halaman per setoran`)}</small></div>{tabs}</div>
                    <Bars labels={label} values={avgPg} active={active} onPick={setActive} unit="halaman" /></section>
                  <section className="card pad"><h2>Setoran terbaru</h2><Table head={['Waktu', 'Santri', 'Jenis', 'Juz/Hal', 'Nilai']}
                    rows={dashboardSetoran.slice(0, 6).map((z) => [new Date(z.t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }), z.nama, <em key="e">{z.j}</em>, `${z.juz} / ${pageRange(z)}`, <span className="st" key="s">{stars(z.r)}</span>])} /></section>
                </div>
                <div className="dcol">
                  <section className="card pad ringc"><svg width="88" height="88" viewBox="0 0 88 88"><circle cx="44" cy="44" r="34" className="rg0" /><circle cx="44" cy="44" r="34" className="rg1" strokeDasharray={`${(circ * pct) / 100} ${circ}`} transform="rotate(-90 44 44)" /><text x="44" y="50" textAnchor="middle" className="rgt">{pct}%</text></svg>
                    <div><h2>Setoran hari ini</h2><p className="mu">{done.size} dari {dashboardSantri.length} santri sudah setor</p><p className="mu">Rata-rata nilai {avg} ★</p></div></section>
                  <section className="card pad"><h2>Fokus hari ini</h2><p className="mu">Ketuk nama untuk langsung mengisi setoran.</p>
                    <div className="plist">{todo.map((s) => { const last = setoran.find((z) => z.s === s.id); return <button key={s.id} className="prow" onClick={() => { setPre(s.n); go('setoran'); }}>
                      <span className={`cb ${done.has(s.id) ? 'on' : ''}`}>{done.has(s.id) && <Check size={14} />}</span>
                      <span><b>{s.n}</b><small>{done.has(s.id) ? 'Sudah setor hari ini' : `Kelompok ${s.group || s.k} · ${last ? 'Juz ' + last.juz : 'belum ada setoran'}`}</small></span></button>; })}</div></section>
                </div>
              </div>
            </>}
            {page === 'setoran' && <SetoranPage key={pre} pre={pre} santri={santri} rows={setoran} onAdd={add('setoran', setSetoran, setoran)} onUpdate={updateSetoran} onDelete={deleteSetoran} />}
            {page === 'ujian' && <UjianPage santri={santri} rows={ujian} institution={institution} onAdd={add('ujian', setUjian, ujian)} />}
            {page === 'laporan' && <LaporanPage santri={santri} rows={setoran} mustami={users} teacherLabel={teacherLabel} />}
            {page === 'laporan-ujian' && <LaporanUjianPage santri={santri} rows={ujian} institution={institution} />}
            {page === 'users' && <UsersPage users={users} call={call} reload={reload} teacherLabel={teacherLabel} />}
            {page === 'data' && <DataPage santri={santri} mustami={users} call={call} reload={reload} teacherLabel={teacherLabel} />}
            {page === 'institutions' && <InstitutionsPage role={role} institutionId={auth.profile.institution_id} call={call} reload={reload} onInstitutionUpdated={onInstitutionUpdated} />}
            {page === 'log' && <LogPage call={call} />}
            {page === 'chat' && <ChatPage call={call} me={auth.profile.id} onRead={loadUnread} initialPeerId={fragmentChatId} />}
            {page === 'asisten' && <AsistenPage call={call} />}
          </>}
        </main>
      </div>
      <div className="corner-tools" aria-label="Bantuan cepat">
        <button type="button" className={`corner-tool ${page === 'chat' ? 'on' : ''}`} onClick={() => go(page === 'chat' ? 'setoran' : 'chat')} title="Chat">
          <MessageCircle size={21} /><span>Chat</span>{unread > 0 && <i className="badge">{unread}</i>}
        </button>
        <button type="button" className={`corner-tool ${page === 'asisten' ? 'on' : ''}`} onClick={() => go(page === 'asisten' ? 'setoran' : 'asisten')} title="Asisten AI">
          <Bot size={21} /><span>AI</span>
        </button>
      </div>
      {info && <div className="ov" onClick={() => setInfo(null)}><div className="card pad modal" onClick={(e) => e.stopPropagation()}><h2>{info[0]}</h2><ul className="ul">{info[1].map((t) => <li key={t}>{t}</li>)}</ul><button className="gb pri" onClick={() => setInfo(null)}>Mengerti</button></div></div>}
      {installDialog}
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}
