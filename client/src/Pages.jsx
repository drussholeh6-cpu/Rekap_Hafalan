import { useState, useEffect, useRef } from 'react';
import { Sparkles, Send, Search, Trash2, Plus, X, Clock, LogIn, ShieldCheck, Eye, EyeOff, Download, Upload } from 'lucide-react';

const LBL = { 1: 'Perlu bimbingan', 2: 'Kurang lancar', 3: 'Cukup lancar', 4: 'Lancar', 5: 'Sangat lancar / Mutqin' };
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const nowL = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const loadExcelJS = async () => {
  const module = await import('exceljs');
  return module.default || module;
};
const normalizeHeader = (value) => String(value || '').trim().toLowerCase().replace(/’/g, "'");
const readExcelRows = async (file, expectedHeaders) => {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Pilih file template Excel (.xlsx).');
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error('File Excel tidak memiliki worksheet.');

  const headers = expectedHeaders.map((_, index) => normalizeHeader(worksheet.getRow(1).getCell(index + 1).text));
  if (!expectedHeaders.every((header, index) => headers[index] === normalizeHeader(header))) {
    throw new Error(`Kolom Excel harus: ${expectedHeaders.join(', ')}.`);
  }

  const rows = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = expectedHeaders.map((_, index) => String(row.getCell(index + 1).text || ''));
    if (values.some((value) => value.trim())) rows.push({ rowNumber, values });
  });
  if (!rows.length) throw new Error('File Excel belum berisi data.');
  return rows;
};
const downloadExcelTemplate = async ({ fileName, sheetName, columns, instructions, genderColumn, textColumns = [] }) => {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);
  worksheet.columns = columns;
  worksheet.addRow(columns.map(() => ''));
  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
  worksheet.autoFilter = `A1:${String.fromCharCode(64 + columns.length)}1`;
  textColumns.forEach((column) => { worksheet.getColumn(column).numFmt = '@'; });
  worksheet.getRow(1).height = 28;
  worksheet.getRow(1).eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  if (genderColumn) {
    for (let row = 2; row <= 1000; row++) {
      worksheet.getCell(row, genderColumn).dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: ['"Laki-laki,Perempuan"'],
      };
    }
  }
  const guide = workbook.addWorksheet('Petunjuk');
  guide.columns = [{ width: 100 }];
  guide.addRows([['PETUNJUK PENGISIAN'], ...instructions.map((instruction) => [instruction])]);
  guide.getCell('A1').font = { bold: true, color: { argb: 'FF0F766E' }, size: 14 };
  guide.getColumn(1).alignment = { wrapText: true, vertical: 'middle' };
  guide.getRow(1).height = 28;

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};
function ImportDialog({ title, onClose, busy, children }) {
  return <div className="ov" onClick={() => { if (!busy) onClose(); }}>
    <section className="card pad import-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
      <div className="import-modal-head"><div><h2>{title}</h2><small>Unggah template Excel, periksa pratinjau, lalu simpan.</small></div>
        <button type="button" className="gb ic" aria-label="Tutup popup" disabled={busy} onClick={onClose}><X size={17} /></button></div>
      {children}
    </section>
  </div>;
}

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
  const [importOpen, setImportOpen] = useState(false);
  const [preview, setPreview] = useState([]);
  const [importError, setImportError] = useState('');
  const [saving, setSaving] = useState(false);
  const readFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError('');
    setPreview([]);
    try {
      const rows = await readExcelRows(file, ['Nama Santri', 'Kelompok', 'Jenis Kelamin', "Nama Mustami'/ah"]);
      setPreview(rows.map(({ rowNumber, values }) => {
        const [rawName, rawGroup, rawGender, rawMustamiName] = values;
        const name = rawName.trim();
        const group = rawGroup.trim();
        const inputGender = rawGender.trim();
        const mustamiName = rawMustamiName.trim();
        const genderValue = inputGender.toLowerCase();
        const gender = genderValue === 'laki-laki' ? 'Laki-laki' : genderValue === 'perempuan' ? 'Perempuan' : '';
        const teacher = mustamiName.toLowerCase();
        const mustamiExists = mustami.some((user) => user.e?.toLowerCase() === teacher || user.n.toLowerCase() === teacher);
        const errors = [];
        if (!name) errors.push('Nama santri wajib diisi');
        if (!gender) errors.push('Jenis kelamin tidak valid');
        if (!mustamiName || !mustamiExists) errors.push("Mustami'/ah tidak ditemukan");
        return { rowNumber, n: name, group, gender, mustami: mustamiName, ok: errors.length === 0, errors };
      }));
    } catch (error) {
      setImportError(error.message || 'File tidak dapat dibaca.');
    } finally {
      event.target.value = '';
    }
  };
  const downloadTemplate = async () => {
    setImportError('');
    try {
      await downloadExcelTemplate({
        fileName: 'template-import-santri.xlsx',
        sheetName: 'Data Santri',
        columns: [
          { header: 'Nama Santri', key: 'nama', width: 30 },
          { header: 'Kelompok', key: 'kelompok', width: 20 },
          { header: 'Jenis Kelamin', key: 'gender', width: 20 },
          { header: "Nama Mustami'/ah", key: 'mustami', width: 30 },
        ],
        instructions: [
          'Isi data pada sheet Data Santri, satu santri untuk setiap baris.',
          'Kelompok boleh dikosongkan. Jenis kelamin harus Laki-laki atau Perempuan.',
          "Isi Nama Mustami'/ah dengan nama atau username yang sudah terdaftar.",
          'Jangan mengubah atau menghapus nama kolom pada baris pertama.',
        ],
        genderColumn: 3,
      });
    } catch (error) {
      setImportError(error.message || 'Template Excel gagal dibuat.');
    }
  };
  const save = async () => {
    const validRows = preview.filter((row) => row.ok);
    if (!validRows.length) return;
    setImportError('');
    setSaving(true);
    try {
      const result = await call('/api/santri/import', {
        method: 'POST',
        body: JSON.stringify({
          rows: validRows.map(({ n, group, gender, mustami }) => ({ n, group, gender, mustami })),
        }),
      });
      await reload();
      window.toast(`${result.inserted} dari ${validRows.length} santri tersimpan`);
      setImportOpen(false);
      setPreview([]);
    } catch (error) {
      setImportError(error.message || 'Import santri gagal disimpan.');
    } finally {
      setSaving(false);
    }
  };
  return (<>
    <div className="card pad bar"><div className="import-page-heading"><h2>Data Santri</h2><small>Kelola daftar peserta dan pembagian kelompok.</small></div>
      <button type="button" className="gb pri" onClick={() => { setImportError(''); setPreview([]); setImportOpen(true); }}><Upload size={15} /> Import Santri dari Excel</button></div>
    <div className="card pad"><h2>Mapping Santri ke Mustami'/ah</h2><Table head={['Santri', 'Kelompok', 'Jenis Kelamin', "Mustami'/ah"]}
      rows={santri.map((s) => [s.n, s.group || s.k || '', s.gender || 'Belum diisi', <select key={s.id} value={s.u || ''} onChange={(e) => call(`/api/santri/${s.id}`, { method: 'PATCH', body: JSON.stringify({ u: e.target.value }) }).then(reload)}><option value="">Belum ada</option>{mustami.map((u) => <option key={u.id} value={u.id}>{u.n}{u.on ? '' : ' (nonaktif)'}</option>)}</select>])} /></div>
    {importOpen && <ImportDialog title="Import Santri dari Excel" busy={saving} onClose={() => setImportOpen(false)}>
      <p className="mu">Gunakan template Excel, lalu periksa nama, kelompok, jenis kelamin, dan Mustami'/ah sebelum menyimpan.</p>
      <div className="import-actions"><button type="button" className="gb" disabled={saving} onClick={downloadTemplate}><Download size={15} /> Unduh template Excel</button>
        <label className="import-file-label">Pilih file .xlsx<input className="import-file" type="file" accept=".xlsx" disabled={saving} onChange={readFile} /></label></div>
      {importError && <p className="import-error" role="alert">{importError}</p>}
      {preview.length > 0 && <>
        <div className="import-summary"><b>Pratinjau: {preview.length} baris</b><span>{preview.filter((row) => row.ok).length} siap · {preview.filter((row) => !row.ok).length} perlu diperbaiki</span></div>
        <div className="import-preview"><Table head={['Baris', 'Nama Santri', 'Kelompok', 'Jenis Kelamin', "Mustami'/ah", 'Status']} rows={preview.map((row) => [
          row.rowNumber, row.n || '—', row.group || '—', row.gender || '—', row.mustami || '—',
          row.ok ? <em key="status">Siap diimpor</em> : <em className="red" key="status">{row.errors.join('; ')}</em>,
        ])} /></div>
        <p className="mu">Baris yang tidak valid tidak akan disimpan. Perbaiki file Excel lalu unggah kembali.</p>
        <div className="import-footer"><button type="button" className="gb" disabled={saving} onClick={() => setImportOpen(false)}>Batal</button>
          <button type="button" className="gb pri" disabled={saving || !preview.some((row) => row.ok)} onClick={save}>{saving ? 'Menyimpan…' : `Simpan ${preview.filter((row) => row.ok).length} santri`}</button></div>
      </>}
    </ImportDialog>}
  </>);
}

export function Table({ head, rows }) {
  return <div className="tw"><table><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
    {rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>) : <tr><td colSpan={head.length}>Belum ada data</td></tr>}</tbody></table></div>;
}

export function Chat({ call }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false);
  const [m, setM] = useState([{ b: 1, t: 'Halo! Saya Gemini, asisten HafalanKu. Mau tanya apa?' }]);
  const messagesRef = useRef(null);
  useEffect(() => {
    if (messagesRef.current) messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
  }, [m, open]);
  const ask = async (value) => {
    const text = value.trim();
    if (!text || busy) return;
    const history = [...m.filter((x) => x.role === 'user' || x.role === 'model').slice(-6).map(({ role, t }) => ({ role, text: t })), { role: 'user', text }];
    setM((p) => [...p, { b: 0, role: 'user', t: text }, { b: 1, role: 'typing', t: '' }]); setQ(''); setBusy(true);
    try {
      const result = await call('/api/chat', { method: 'POST', body: JSON.stringify({ messages: history }) });
      setM((p) => [...p.slice(0, -1), { b: 1, role: 'model', t: result.reply }]);
    } catch (error) {
      setM((p) => [...p.slice(0, -1), { b: 1, role: 'error', t: error.message || 'Terjadi kesalahan saat menghubungi Gemini.' }]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ai">
      {open && <div className="aip">
        <div className="aih"><span className="spk"><Sparkles size={18} /></span><div><b>Tanya AI</b><small>Didukung Gemini</small></div><button className="gb ic sm" aria-label="Tutup" onClick={() => setOpen(false)}><X size={15} /></button></div>
        <div className="msgs" ref={messagesRef} aria-live="polite">{m.map((x, i) => x.role === 'typing'
          ? <p key={i} className="b typing" role="status"><span>Gemini sedang mengetik</span><span className="typing-dots"><i /><i /><i /></span></p>
          : <p key={i} className={`${x.b ? 'b' : 'u'}${x.role === 'error' ? ' err' : ''}`}>{x.t}</p>)}</div>
        <div className="chips">{['Cara input setoran?', "Cara memberi akses Mustami'/ah?", 'Cara import santri?'].map((c) => <button key={c} className="gb sm" disabled={busy} onClick={() => ask(c)}>{c}</button>)}</div>
        <div className="cin"><input value={q} disabled={busy} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} placeholder={busy ? 'Gemini sedang mengetik…' : 'Tulis pertanyaan…'} /><button className="gb pri ic" aria-label="Kirim" disabled={busy} onClick={() => ask(q)}>{busy ? '…' : <Send size={15} />}</button></div>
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
        <p className="mu">Mustami'/ah masuk dengan nama.</p>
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
  const [importOpen, setImportOpen] = useState(false); const [importPreview, setImportPreview] = useState([]);
  const [importError, setImportError] = useState(''); const [importBusy, setImportBusy] = useState(false);
  const rows = users.filter((u) => (`${u.n} ${u.username || ''}`).toLowerCase().includes(q.toLowerCase()) && (fl === 'all' || (fl === 'on') === u.on));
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
  const readImportFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportPreview([]);
    setImportError('');
    try {
      const fileRows = await readExcelRows(file, ["Nama Mustami'/ah", 'Password Awal']);
      const names = fileRows.map(({ values }) => values[0].trim().toLowerCase());
      const nameCounts = new Map();
      names.filter(Boolean).forEach((name) => nameCounts.set(name, (nameCounts.get(name) || 0) + 1));
      setImportPreview(fileRows.map(({ rowNumber, values }) => {
        const [rawName, password] = values;
        const name = rawName.trim();
        const normalizedName = name.toLowerCase();
        const existing = users.find((user) => user.n.trim().toLowerCase() === normalizedName
          || user.username?.trim().toLowerCase() === normalizedName);
        const errors = [];
        if (name.length < 2 || name.length > 80) errors.push('Nama harus 2–80 karakter');
        if (password.length < 8) errors.push('Password minimal 8 karakter');
        if (nameCounts.get(normalizedName) > 1) errors.push('Nama duplikat di file');
        if (existing?.hasLogin) errors.push('Akun dengan nama ini sudah memiliki login');
        return {
          rowNumber,
          n: name,
          password,
          ok: errors.length === 0,
          errors,
          saved: false,
          apiError: '',
        };
      }));
    } catch (error) {
      setImportError(error.message || 'File Excel tidak dapat dibaca.');
    } finally {
      event.target.value = '';
    }
  };
  const downloadUserTemplate = async () => {
    setImportError('');
    try {
      await downloadExcelTemplate({
        fileName: 'template-import-mustamiah.xlsx',
        sheetName: 'Data Mustami ah',
        columns: [
          { header: "Nama Mustami'/ah", key: 'nama', width: 32 },
          { header: 'Password Awal', key: 'password', width: 28 },
        ],
        instructions: [
          "Isi nama Mustami'/ah dan password awal, satu akun untuk setiap baris.",
          'Password awal minimal 8 karakter. Nama akan digunakan sebagai username untuk login.',
          'Simpan template dengan akses terbatas karena file ini memuat password awal.',
          "Jangan mengubah atau menghapus nama kolom pada sheet Data Mustami ah.",
        ],
        textColumns: [2],
      });
    } catch (error) {
      setImportError(error.message || 'Template Excel gagal dibuat.');
    }
  };
  const saveImportedUsers = async () => {
    const pending = importPreview.some((row) => row.ok && !row.saved);
    if (!pending) return;
    setImportBusy(true);
    setImportError('');
    const results = [...importPreview];
    let savedNow = 0;
    try {
      for (let index = 0; index < results.length; index++) {
        const row = results[index];
        if (!row.ok || row.saved) continue;
        try {
          await call('/api/users', {
            method: 'POST',
            body: JSON.stringify({ n: row.n, password: row.password }),
          });
          results[index] = { ...row, saved: true, apiError: '' };
          savedNow++;
        } catch (error) {
          results[index] = { ...row, apiError: error.message || "Gagal membuat akun Mustami'/ah." };
        }
        setImportPreview([...results]);
      }
      await reload();
      const failedCount = results.filter((row) => row.ok && !row.saved).length;
      const invalidCount = results.filter((row) => !row.ok).length;
      if (!failedCount && !invalidCount) {
        window.toast(`${savedNow} akun Mustami'/ah berhasil dibuat`);
        setImportOpen(false);
        setImportPreview([]);
      } else {
        const savedCount = results.filter((row) => row.saved).length;
        setImportError(`${savedCount} akun berhasil disimpan. ${failedCount} gagal dan ${invalidCount} baris perlu diperbaiki.`);
      }
    } catch (error) {
      setImportError(error.message || 'Gagal menyegarkan daftar akun setelah import.');
    } finally {
      setImportBusy(false);
    }
  };
  return (<>
    <div className="card pad bar"><label className="search"><Search size={15} /><input placeholder="Cari nama atau username…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <select className="fsel" value={fl} onChange={(e) => setFl(e.target.value)}><option value="all">Semua akses</option><option value="on">Akses aktif</option><option value="off">Akses nonaktif</option></select>
      <button type="button" className="gb" onClick={() => { setImportError(''); setImportPreview([]); setImportOpen(true); }}><Upload size={15} /> Import Excel</button>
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
    {importOpen && <ImportDialog title="Import Mustami'/ah dari Excel" busy={importBusy} onClose={() => setImportOpen(false)}>
      <p className="mu">Unggah data nama dan password awal. Password disamarkan pada pratinjau; jaga file Excel agar tidak dibagikan sembarangan.</p>
      <div className="import-actions"><button type="button" className="gb" disabled={importBusy} onClick={downloadUserTemplate}><Download size={15} /> Unduh template Excel</button>
        <label className="import-file-label">Pilih file .xlsx<input className="import-file" type="file" accept=".xlsx" disabled={importBusy} onChange={readImportFile} /></label></div>
      {importError && <p className="import-error" role="alert">{importError}</p>}
      {importPreview.length > 0 && <>
        <div className="import-summary"><b>Pratinjau: {importPreview.length} baris</b><span>{importPreview.filter((row) => row.ok).length} valid · {importPreview.filter((row) => !row.ok).length} perlu diperbaiki · {importPreview.filter((row) => row.saved).length} tersimpan</span></div>
        <div className="import-preview"><Table head={['Baris', "Nama Mustami'/ah", 'Username', 'Password Awal', 'Status']} rows={importPreview.map((row) => [
          row.rowNumber, row.n || '—', row.n ? row.n.toLowerCase() : '—', row.password ? `${'•'.repeat(Math.min(row.password.length, 12))} (${row.password.length} karakter)` : '—',
          row.saved ? <em key="status">Tersimpan</em>
            : row.apiError ? <em className="red" key="status">{row.apiError}</em>
              : row.ok ? <em key="status">Siap diimpor</em> : <em className="red" key="status">{row.errors.join('; ')}</em>,
        ])} /></div>
        <div className="import-footer"><button type="button" className="gb" disabled={importBusy} onClick={() => setImportOpen(false)}>Tutup</button>
          <button type="button" className="gb pri" disabled={importBusy || !importPreview.some((row) => row.ok && !row.saved)} onClick={saveImportedUsers}>
            {importBusy ? 'Menyimpan…' : `Simpan ${importPreview.filter((row) => row.ok && !row.saved).length} akun`}
          </button></div>
      </>}
    </ImportDialog>}
  </>);
}

export function LogPage({ call }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { call('/api/log').then(setRows).catch(() => {}); }, []);
  return <div className="card pad"><Table head={['Waktu', 'Aktivitas']} rows={rows.map((l) => [new Date(l.t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }), l.a])} /></div>;
}
