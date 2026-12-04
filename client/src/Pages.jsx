import { useState, useEffect } from 'react';
import { Sparkles, Send, Search, Trash2, Plus, X, Clock, LogIn, ShieldCheck, Eye, EyeOff, Download } from 'lucide-react';

const LBL = { 1: 'Perlu bimbingan', 2: 'Kurang lancar', 3: 'Cukup lancar', 4: 'Lancar', 5: 'Sangat lancar / Mutqin' };
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const nowL = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const parseCsvRows = (text) => {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.length === 0) quoted = true;
    else if (char === ',') { row.push(cell.trim()); cell = ''; }
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell.length || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
};
const rowsToCsv = (rows) => rows.map((row) => row.map((value) => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}).join(',')).join('\n');
const loadExcelJS = async () => {
  const module = await import('exceljs');
  return module.default || module;
};

export function Stars({ value, onChange }) {
  return <div className="stars">{[1, 2, 3, 4, 5].map((i) => <button type="button" key={i} className={i <= value ? 'on' : ''} onClick={() => onChange(i)}>★</button>)}</div>;
}
const Seg = ({ opts, value, onChange }) => <div className="seg">{opts.map((o) => <button type="button" key={o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>)}</div>;

function useNow() { const [n, setN] = useState(new Date()); useEffect(() => { const i = setInterval(() => setN(new Date()), 20000); return () => clearInterval(i); }, []); return n; }
export function SetoranPage({ santri, rows, onAdd, pre }) {
  const [f, setF] = useState({ s: pre || '', j: 'Ziyadah', juz: 30, h: 1, r: 5, c: '' });
  const [busy, setBusy] = useState(false); const now = useNow();
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const submit = async () => {
    const s = santri.find((x) => x.n.toLowerCase() === f.s.trim().toLowerCase());
    if (!s) return window.toast('Pilih santri dari daftar');
    setBusy(true);
    const saved = await onAdd({ ...f, s: s.id });
    setBusy(false);
    if (!saved) return;
    window.toast(saved.appsScriptSynced === false ? 'Tersimpan di Supabase; Google Sheets disinkronkan otomatis' : 'Setoran tersimpan');
    setF({ ...f, s: '', c: '' });
  };
  return (<>
    <div className="card pad"><h2>Input Setoran</h2>
      <label>Santri (ketik untuk cari)</label><input list="sl" value={f.s} onChange={(e) => set('s')(e.target.value)} /><datalist id="sl">{santri.map((s) => <option key={s.id} value={s.n} />)}</datalist>
      <label>Waktu & tanggal</label><div className="auto"><Clock size={16} /><b>{now.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' })}</b><small>Otomatis, tidak bisa diubah</small></div>
      <label>Jenis setoran</label><Seg opts={['Ziyadah', 'Murajaah']} value={f.j} onChange={set('j')} />
      <div className="two"><div><label>Juz</label><select value={f.juz} onChange={(e) => set('juz')(+e.target.value)}>{range(1, 30).map((n) => <option key={n}>{n}</option>)}</select></div>
        <div><label>Halaman</label><select value={f.h} onChange={(e) => set('h')(+e.target.value)}>{range(1, 20).map((n) => <option key={n}>{n}</option>)}</select></div></div>
      <label>Penilaian: <b>{LBL[f.r]}</b></label><Stars value={f.r} onChange={set('r')} />
      <label>Catatan (opsional)</label><input value={f.c} onChange={(e) => set('c')(e.target.value)} />
      <button className="gb pri" disabled={busy} onClick={submit}>{busy ? 'Menyimpan…' : 'Simpan Setoran'}</button></div>
    <div className="card pad"><h2>Riwayat Setoran</h2><Table head={['Waktu', 'Santri', 'Jenis', 'Juz/Hal', 'Nilai']}
      rows={rows.slice(0, 15).map((z) => [new Date(z.t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }), z.nama, <em key="e">{z.j}</em>, `${z.juz} / ${z.h}`, <span className="st" key="s">{stars(z.r)}</span>])} /></div>
  </>);
}

export function UjianPage({ santri, rows, onAdd }) {
  const [f, setF] = useState({ s: '', t: new Date().toISOString().slice(0, 10), jn: "Tasmi'", juz: 30, kl: 4, tj: 4, st: 'Lulus' });
  const set = (k) => (v) => setF({ ...f, [k]: v });
  return (<>
    <div className="card pad"><h2>Ujian Hafalan</h2>
      <div className="two"><div><label>Santri</label><select value={f.s} onChange={(e) => set('s')(e.target.value)}><option value="">Pilih…</option>{santri.map((s) => <option key={s.id} value={s.id}>{s.n}</option>)}</select></div>
        <div><label>Tanggal ujian</label><input type="date" value={f.t} onChange={(e) => set('t')(e.target.value)} /></div>
        <div><label>Jenis</label><select value={f.jn} onChange={(e) => set('jn')(e.target.value)}><option>Tasmi'</option><option>Ujian Kenaikan Juz</option><option>Ujian Akhir</option></select></div>
        <div><label>Juz</label><select value={f.juz} onChange={(e) => set('juz')(+e.target.value)}>{range(1, 30).map((n) => <option key={n}>{n}</option>)}</select></div></div>
      <label>Kelancaran</label><Stars value={f.kl} onChange={set('kl')} /><label>Tajwid</label><Stars value={f.tj} onChange={set('tj')} />
      <label>Status</label><Seg opts={['Lulus', 'Mengulang']} value={f.st} onChange={set('st')} />
      <button className="gb pri" onClick={() => f.s ? onAdd({ ...f, s: +f.s }) : window.toast('Pilih santri')}>Simpan Hasil Ujian</button></div>
    <div className="card pad"><h2>Rekap Ujian</h2><Table head={['Tanggal', 'Santri', 'Jenis', 'Juz', 'Lancar', 'Tajwid', 'Status']}
      rows={rows.map((x) => [x.t, x.nama, x.jn, x.juz, <span className="st" key="a">{stars(x.kl)}</span>, <span className="st" key="b">{stars(x.tj)}</span>, <em key="c" className={x.st === 'Mengulang' ? 'red' : ''}>{x.st}</em>])} /></div>
  </>);
}

export function DataPage({ santri, mustami, call, reload }) {
  const [txt, setTxt] = useState("Nama Santri,Kelompok,Jenis Kelamin,Nama Mustami'/ah\n,,,");
  const [prev, setPrev] = useState([]);
  const [importError, setImportError] = useState('');
  const mapRows = (rows) => rows.filter((row) => row[0]).map((row) => {
    const [nama, group, inputGender, namaMustami] = row;
    const genderValue = (inputGender || '').trim().toLowerCase();
    const gender = genderValue === 'laki-laki' ? 'Laki-laki' : genderValue === 'perempuan' ? 'Perempuan' : '';
    const teacher = (namaMustami || '').trim().toLowerCase();
    const mustamiExists = mustami.some((u) => u.e === teacher || u.n.toLowerCase() === teacher);
    return {
      n: nama,
      group: group || '',
      gender,
      genderValid: Boolean(gender),
      mustami: namaMustami || '',
      mustamiExists,
      ok: Boolean(gender) && mustamiExists,
    };
  });
  const parse = () => {
    setImportError('');
    const rows = parseCsvRows(txt.replace(/^\uFEFF/, ''));
    const headers = (rows[0] || []).map((cell) => cell.trim().toLowerCase().replace(/’/g, "'"));
    const legacy = headers[0] === 'nama santri' && headers[1] === 'kelas' && ['nama ustadz', 'username ustadz'].includes(headers[2]);
    setPrev(mapRows(legacy
      ? rows.slice(1).map((row) => [row[0], row[1], '', row[2]])
      : rows.slice(1)));
  };
  const readFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError('');
    setPrev([]);
    try {
      if (/\.xlsx$/i.test(file.name)) {
        const ExcelJS = await loadExcelJS();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        const worksheet = workbook.worksheets[0];
        if (!worksheet) throw new Error('File Excel tidak memiliki worksheet.');
        const headers = [1, 2, 3, 4].map((column) => worksheet.getRow(1).getCell(column).text.trim().toLowerCase().replace(/’/g, "'"));
        const currentTemplate = headers[0] === 'nama santri' && headers[1] === 'kelompok'
          && headers[2] === 'jenis kelamin' && headers[3] === "nama mustami'/ah";
        const legacyTemplate = headers[0] === 'nama santri' && headers[1] === 'kelas'
          && ['nama ustadz', 'username ustadz'].includes(headers[2]);
        if (!currentTemplate && !legacyTemplate) {
          throw new Error("Kolom Excel harus: Nama Santri, Kelompok, Jenis Kelamin, Nama Mustami'/ah.");
        }
        const rows = [];
        worksheet.eachRow((row, rowNumber) => {
          if (rowNumber > 1) {
            const values = [1, 2, 3, 4].map((column) => row.getCell(column).text.trim());
            rows.push(legacyTemplate ? [values[0], values[1], '', values[2]] : values);
          }
        });
        setTxt(rowsToCsv([['Nama Santri', 'Kelompok', 'Jenis Kelamin', "Nama Mustami'/ah"], ...rows]));
      } else if (/\.csv$/i.test(file.name)) {
        setTxt((await file.text()).replace(/^\uFEFF/, ''));
      } else {
        throw new Error('Pilih file Excel (.xlsx) atau CSV (.csv).');
      }
    } catch (error) {
      setImportError(error.message || 'File tidak dapat dibaca.');
    } finally {
      event.target.value = '';
    }
  };
  const downloadTemplate = async () => {
    setImportError('');
    try {
      const ExcelJS = await loadExcelJS();
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Data Santri');
      worksheet.columns = [
        { header: 'Nama Santri', key: 'nama', width: 30 },
        { header: 'Kelompok', key: 'kelompok', width: 20 },
        { header: 'Jenis Kelamin', key: 'gender', width: 20 },
        { header: "Nama Mustami'/ah", key: 'mustami', width: 30 },
      ];
      worksheet.addRow({ nama: '', kelompok: '', gender: '', mustami: '' });
      worksheet.getRow(1).font = { bold: true };
      worksheet.autoFilter = 'A1:D1';
      for (let row = 2; row <= 1000; row++) {
        worksheet.getCell(`C${row}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Laki-laki,Perempuan"'] };
      }
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'template-import-santri.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      setImportError(error.message || 'Template Excel gagal dibuat.');
    }
  };
  const save = async () => { const r = await call('/api/santri/import', { method: 'POST', body: JSON.stringify({ rows: prev.filter((p) => p.ok) }) }); window.toast(`${r.inserted} santri tersimpan`); setPrev([]); reload(); };
  return (<>
    <div className="card pad"><h2>Import dari Spreadsheet/CSV</h2>
      <p className="mu">Isi nama santri, kelompok, jenis kelamin (Laki-laki/Perempuan), serta nama Mustami'/ah yang sudah terdaftar.</p>
      <div className="import-actions"><button type="button" className="gb" onClick={downloadTemplate}><Download size={15} /> Unduh template Excel</button>
        <input type="file" accept=".csv,.xlsx" onChange={readFile} /></div>
      {importError && <p className="import-error" role="alert">{importError}</p>}
      <label>Isi data untuk pratinjau (CSV)</label><textarea rows={4} value={txt} onChange={(e) => { setTxt(e.target.value); setImportError(''); }} />
      <button className="gb pri" onClick={parse}>Pratinjau</button>
      {prev.length > 0 && <><Table head={['Nama Santri', 'Kelompok', 'Jenis Kelamin', "Mustami'/ah"]} rows={prev.map((p) => [
        p.n,
        p.group,
        p.genderValid ? p.gender : <em className="red" key="gender">pilih Laki-laki/Perempuan</em>,
        p.mustamiExists ? p.mustami : <em className="red" key="mustami">tidak ditemukan</em>,
      ])} />
        <button className="gb pri" onClick={save}>Simpan massal ({prev.filter((p) => p.ok).length})</button></>}</div>
    <div className="card pad"><h2>Mapping Santri ke Mustami'/ah</h2><Table head={['Santri', 'Kelompok', 'Jenis Kelamin', "Mustami'/ah"]}
      rows={santri.map((s) => [s.n, s.group || s.k || '', s.gender || 'Belum diisi', <select key={s.id} value={s.u || ''} onChange={(e) => call(`/api/santri/${s.id}`, { method: 'PATCH', body: JSON.stringify({ u: e.target.value }) }).then(reload)}><option value="">Belum ada</option>{mustami.map((u) => <option key={u.id} value={u.id}>{u.n}{u.on ? '' : ' (nonaktif)'}</option>)}</select>])} /></div>
  </>);
}

export function Table({ head, rows }) {
  return <div className="tw"><table><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
    {rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>) : <tr><td colSpan={head.length}>Belum ada data</td></tr>}</tbody></table></div>;
}

export function Chat({ call }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false);
  const [m, setM] = useState([{ b: 1, t: 'Halo! Saya Gemini, asisten HafalanKu. Mau tanya apa?' }]);
  const ask = async (value) => {
    const text = value.trim();
    if (!text || busy) return;
    const history = [...m.filter((x) => x.role === 'user' || x.role === 'model').slice(-10).map(({ role, t }) => ({ role, text: t })), { role: 'user', text }];
    setM((p) => [...p, { b: 0, role: 'user', t: text }]); setQ(''); setBusy(true);
    try {
      const result = await call('/api/chat', { method: 'POST', body: JSON.stringify({ messages: history }) });
      setM((p) => [...p, { b: 1, role: 'model', t: result.reply }]);
    } catch (error) {
      setM((p) => {
        const next = [...p];
        const last = next[next.length - 1];
        if (last && last.role === 'user' && last.t === text) next[next.length - 1] = { ...last, role: 'error' };
        return [...next, { b: 1, t: error.message || 'Terjadi kesalahan saat menghubungi Gemini.' }];
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ai">
      {open && <div className="aip">
        <div className="aih"><span className="spk"><Sparkles size={18} /></span><div><b>Tanya AI</b><small>Didukung Gemini</small></div><button className="gb ic sm" aria-label="Tutup" onClick={() => setOpen(false)}><X size={15} /></button></div>
        <div className="msgs">{m.map((x, i) => <p key={i} className={x.b ? 'b' : 'u'}>{x.t}</p>)}</div>
        <div className="chips">{['Cara input setoran?', "Cara memberi akses Mustami'/ah?", 'Cara import santri?'].map((c) => <button key={c} className="gb sm" disabled={busy} onClick={() => ask(c)}>{c}</button>)}</div>
        <div className="cin"><input value={q} disabled={busy} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} placeholder={busy ? 'Gemini sedang menjawab…' : 'Tulis pertanyaan…'} /><button className="gb pri ic" aria-label="Kirim" disabled={busy} onClick={() => ask(q)}>{busy ? '…' : <Send size={15} />}</button></div>
      </div>}
      <button className="gb aib" onClick={() => setOpen(!open)}><span className="spk"><Sparkles size={16} /></span> Tanya AI</button>
    </div>
  );
}

export function LoginPage({ onLogin }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      await onLogin(identifier, password);
    } catch (e) {
      setError(e.message || 'Login gagal. Periksa data lalu coba lagi.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login-shell">
      <form className="card login-card" onSubmit={submit}>
        <span className="login-mark"><ShieldCheck size={23} /></span>
        <h1>Masuk ke HafalanKu</h1>
        <p className="mu">Mustami'/ah masuk dengan nama. Admin dan developer masuk dengan email.</p>
        <label htmlFor="login-identifier">Username Mustami'/ah atau email</label>
        <input id="login-identifier" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        <label htmlFor="login-password">Password</label>
        <div className="password-field">
          <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="password-toggle" aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="gb pri login-submit" disabled={busy}><LogIn size={16} />{busy ? 'Memeriksa…' : 'Masuk'}</button>
      </form>
    </div>
  );
}

const fmt = (d) => new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
export function UsersPage({ users, call, reload }) {
  const [q, setQ] = useState(''); const [fl, setFl] = useState('all'); const [ed, setEd] = useState(null); const [del, setDel] = useState(null);
  const rows = users.filter((u) => (u.n + u.username).toLowerCase().includes(q.toLowerCase()) && (fl === 'all' || (fl === 'on') === u.on));
  const save = async () => {
    if (!ed.n.trim() || ed.password.length < 8) return window.toast('Isi nama dan password minimal 8 karakter');
    try {
      await call('/api/users', { method: 'POST', body: JSON.stringify({ n: ed.n.trim(), password: ed.password }) });
      setEd(null); reload(); window.toast("Akun Mustami'/ah berhasil dibuat");
    } catch (e) { window.toast(e.message || 'Gagal membuat akun'); }
  };
  const toggle = async (u) => {
    try {
      await call(`/api/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ on: !u.on }) });
      reload(); window.toast(u.on ? `Akses ${u.n} dinonaktifkan` : `Akses ${u.n} diaktifkan`);
    } catch (e) { window.toast(e.message || 'Gagal mengubah akses'); }
  };
  const rm = async (u) => {
    try {
      await call(`/api/users/${u.id}`, { method: 'DELETE' });
      setDel(null); reload(); window.toast("Akun Mustami'/ah dihapus");
    } catch (e) { window.toast(e.message || 'Gagal menghapus akun'); }
  };
  return (<>
    <div className="card pad bar"><label className="search"><Search size={15} /><input placeholder="Cari nama atau username…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <select className="fsel" value={fl} onChange={(e) => setFl(e.target.value)}><option value="all">Semua akses</option><option value="on">Akses aktif</option><option value="off">Akses nonaktif</option></select>
      <button className="gb pri" onClick={() => setEd({ n: '', password: '' })}><Plus size={16} /> Tambah Mustami'/ah</button></div>
    <p className="mu">Username Mustami'/ah adalah namanya. Admin mengatur password awal; akses nonaktif langsung memblokir login.</p>
    <div className="card pad"><Table head={['Nama', 'Username', 'Santri', 'Akun', 'Akses', 'Dibuat', 'Aksi']} rows={rows.map((u) => [u.n, u.username || u.n.toLowerCase(), u.santri,
      u.hasLogin ? <em key="login">Siap login</em> : <em className="red" key="login">Belum dibuat</em>,
      <button key="s" role="switch" aria-checked={u.on} aria-label={`Akses ${u.n}`} className={`sw ${u.on ? 'on' : ''}`} onClick={() => toggle(u)} disabled={!u.hasLogin}><i /></button>, fmt(u.t),
      del === u.id ? <span className="acts" key="d"><button className="gb sm" onClick={() => rm(u)}>Hapus akun</button><button className="gb sm" onClick={() => setDel(null)}>Batal</button></span>
        : u.hasLogin ? <button className="gb sm" key="a" onClick={() => setDel(u.id)}>Hapus akun</button>
          : <button className="gb sm" key="a" onClick={() => setEd({ n: u.n, password: '' })}>Buat login</button>])} /></div>
    {ed && <div className="ov" onClick={() => setEd(null)}><div className="card pad modal" onClick={(e) => e.stopPropagation()}><h2>{ed.id ? 'Edit pengguna' : 'Tambah pengguna'}</h2>
      <label>Nama Mustami'/ah (username)</label><input value={ed.n} onChange={(e) => setEd({ ...ed, n: e.target.value })} autoComplete="off" />
      <label>Password awal (minimal 8 karakter)</label><input type="password" autoComplete="new-password" value={ed.password} onChange={(e) => setEd({ ...ed, password: e.target.value })} />
      <div className="two" style={{ marginTop: 16 }}><button className="gb" onClick={() => setEd(null)}>Batal</button><button className="gb pri" onClick={save}>Buat akun</button></div></div></div>}
  </>);
}

export function LogPage({ call }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { call('/api/log').then(setRows).catch(() => {}); }, []);
  return <div className="card pad"><Table head={['Waktu', 'Aktivitas']} rows={rows.map((l) => [new Date(l.t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }), l.a])} /></div>;
}
