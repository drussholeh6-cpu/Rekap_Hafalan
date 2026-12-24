import SheetsCard from './SheetsCard.jsx';
import { useState, useEffect } from 'react';
import { Search, Trash2, Plus, X, Clock, LogIn, ShieldCheck, Eye, EyeOff, Download, Upload, Copy, BookOpen, BarChart3, UsersRound, CheckCircle2 } from 'lucide-react';
import { friendlyErrorMessage } from './messages.js';

const LBL = { 1: 'Perlu bimbingan', 2: 'Kurang lancar', 3: 'Cukup lancar', 4: 'Lancar', 5: 'Sangat lancar / Mutqin' };
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const nowL = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const localDateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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
function Seg({ opts, value, onChange }) {
  return <div className="seg">{opts.map((option) => (
    <button type="button" key={option} className={value === option ? 'on' : ''} onClick={() => onChange(option)}>{option}</button>
  ))}</div>;
}
const pageRange = (row) => row.h_akhir != null && row.h_akhir !== row.h ? `${row.h}-${row.h_akhir}` : String(row.h);

function useNow() { const [n, setN] = useState(new Date()); useEffect(() => { const i = setInterval(() => setN(new Date()), 20000); return () => clearInterval(i); }, []); return n; }
function StudentPicker({ santri, value, onChange }) {
  const selected = santri.find((student) => String(student.id) === String(value));
  const [query, setQuery] = useState(selected?.n || '');
  const [open, setOpen] = useState(false);
  useEffect(() => { setQuery(selected?.n || ''); }, [selected?.id, selected?.n]);
  const matches = santri.filter((student) => `${student.n} ${student.group || student.k || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="student-picker">
    <input role="combobox" aria-expanded={open} aria-controls="student-options" aria-autocomplete="list" placeholder="Cari nama atau kelompok…" value={query}
      onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); onChange(''); setOpen(true); }}
      onBlur={() => setTimeout(() => setOpen(false), 120)} />
    {open && <div className="student-options" id="student-options" role="listbox">
      {matches.length ? matches.slice(0, 100).map((student) => <button type="button" role="option" aria-selected={String(student.id) === String(value)} key={student.id}
        onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(String(student.id)); setQuery(student.n); setOpen(false); }}>
        <b>{student.n}</b><small>{student.group || student.k ? `Kelompok ${student.group || student.k}` : 'Belum ada kelompok'}</small>
      </button>) : <p className="student-empty">Santri tidak ditemukan</p>}
    </div>}
  </div>;
}
export function SetoranPage({ santri, rows, onAdd, onUpdate, onDelete, pre }) {
  const presetStudent = santri.find((student) => student.n.toLowerCase() === String(pre || '').toLowerCase());
  const [f, setF] = useState({ s: presetStudent ? String(presetStudent.id) : '', j: 'Ziyadah', juz: 30, h: 1, h_akhir: 1, r: 5, c: '' });
  const [editing, setEditing] = useState(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false); const now = useNow();
  const pageSize = 15;
  const latestZiyadah = (studentId, juz) => rows
    .filter((row) => String(row.s) === String(studentId) && row.j === 'Ziyadah'
      && (juz == null || String(row.juz) === String(juz)))
    .sort((a, b) => new Date(b.t) - new Date(a.t))[0];
  const endPage = (row) => Number(row?.h_akhir ?? row?.h ?? 0);
  const chooseStudent = (studentId) => setF((current) => {
    if (!studentId || editing || current.j !== 'Ziyadah') return { ...current, s: studentId };
    const previous = latestZiyadah(studentId);
    if (!previous) return { ...current, s: studentId };
    const lastPage = endPage(previous);
    if (lastPage >= 20) return { ...current, s: studentId, h: 1, h_akhir: 1 };
    const nextPage = Math.max(1, lastPage + 1);
    return { ...current, s: studentId, juz: Number(previous.juz), h: nextPage, h_akhir: nextPage };
  });
  const chooseType = (type) => setF((current) => {
    if (editing || type !== 'Ziyadah' || !current.s) return { ...current, j: type };
    const previous = latestZiyadah(current.s);
    if (!previous) return { ...current, j: type, h: 1, h_akhir: 1 };
    const lastPage = endPage(previous);
    if (lastPage >= 20) return { ...current, j: type, h: 1, h_akhir: 1 };
    const nextPage = Math.max(1, lastPage + 1);
    return { ...current, j: type, juz: Number(previous.juz), h: nextPage, h_akhir: nextPage };
  });
  const chooseJuz = (juz) => setF((current) => {
    if (editing || current.j !== 'Ziyadah' || !current.s) return { ...current, juz };
    const previous = latestZiyadah(current.s, juz);
    const lastPage = endPage(previous);
    const nextPage = previous && lastPage < 20 ? Math.max(1, lastPage + 1) : 1;
    return { ...current, juz, h: nextPage, h_akhir: nextPage };
  });
  useEffect(() => {
    if (!presetStudent || editing) return;
    const previous = latestZiyadah(presetStudent.id);
    if (!previous || endPage(previous) >= 20) return;
    const nextPage = Math.max(1, endPage(previous) + 1);
    setF((current) => current.s === String(presetStudent.id) && current.h === 1 && current.h_akhir === 1
      ? { ...current, juz: Number(previous.juz), h: nextPage, h_akhir: nextPage }
      : current);
  }, [presetStudent?.id, rows]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  useEffect(() => { setPage((current) => Math.min(current, pageCount)); }, [pageCount]);
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  const set = (k) => (v) => setF((current) => ({ ...current, [k]: v }));
  const lastForJuz = f.s ? latestZiyadah(f.s, f.juz) : null;
  const studentLast = f.s ? latestZiyadah(f.s) : null;
  const suggestedPage = lastForJuz ? endPage(lastForJuz) + 1 : 1;
  const ziyadahHint = lastForJuz && endPage(lastForJuz) >= 20
    ? `Ziyadah di juz ${f.juz} sudah sampai halaman 20. Pilih juz berikutnya dan mulai dari halaman 1.`
    : !lastForJuz && studentLast && endPage(studentLast) >= 20
      ? 'Ziyadah terakhir sudah sampai halaman 20. Pilih juz berikutnya dan mulai dari halaman 1.'
      : `Saran halaman mulai: ${suggestedPage}. Urutan diisi otomatis, tetapi masih bisa diubah.`;
  const submit = async () => {
    const s = santri.find((x) => String(x.id) === String(f.s));
    if (!s) return window.toast('Pilih santri dari daftar');
    if (f.h_akhir < f.h) return window.toast('Halaman sampai tidak boleh lebih kecil dari halaman mulai');
    setBusy(true);
    const saved = editing
      ? await onUpdate(editing, { ...f, s: s.id })
      : await onAdd({ ...f, s: s.id });
    setBusy(false);
    if (!saved) return;
    window.toast(editing ? 'Perubahan setoran telah berhasil disimpan. Terima kasih.' : 'Setoran telah berhasil disimpan. Terima kasih.');
    setEditing(null);
    setF((current) => ({ ...current, s: '', c: '' }));
  };
  const edit = (row) => {
    setEditing(row.id);
    setF({ s: String(row.s), j: row.j, juz: row.juz, h: row.h, h_akhir: row.h_akhir ?? row.h, r: row.r, c: row.c || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const remove = async (row) => {
    if (!window.confirm(`Hapus setoran ${row.nama} tanggal ${new Date(row.t).toLocaleDateString('id-ID')}?`)) return;
    await onDelete(row.id);
  };
  return (<>
    <div className="card pad"><h2>{editing ? 'Edit Setoran' : 'Input Setoran'}</h2>
      <label>Santri</label><StudentPicker santri={santri} value={f.s} onChange={chooseStudent} />
      <label>Waktu & tanggal</label><div className="auto"><Clock size={16} /><b>{now.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' })}</b><small>Otomatis, tidak bisa diubah</small></div>
      <label>Jenis setoran</label><select value={f.j} onChange={(e) => chooseType(e.target.value)}><option>Ziyadah</option><option>Murajaah</option></select>
      <div className="two"><div><label>Juz</label><select value={f.juz} onChange={(e) => chooseJuz(+e.target.value)}>{range(1, 30).map((n) => <option key={n}>{n}</option>)}</select></div>
        <div><label>Halaman mulai</label><select value={f.h} onChange={(e) => {
          const h = +e.target.value;
          setF({ ...f, h, h_akhir: Math.max(h, f.h_akhir) });
        }}>{range(1, 20).map((n) => <option key={n}>{n}</option>)}</select></div></div>
      <label>Halaman sampai</label><select value={f.h_akhir} onChange={(e) => set('h_akhir')(+e.target.value)}>{range(f.h, 20).map((n) => <option key={n}>{n}</option>)}</select>
      {f.j === 'Ziyadah' && !editing && <small className="ziyadah-hint" role="status">{ziyadahHint}</small>}
      <label>Penilaian: <b>{LBL[f.r]}</b></label><Stars value={f.r} onChange={set('r')} />
      <label>Catatan (opsional)</label><input value={f.c} onChange={(e) => set('c')(e.target.value)} />
      <button className="gb pri" disabled={busy} onClick={submit}>{busy ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Simpan Setoran'}</button>
      {editing && <button className="gb cancel-edit" disabled={busy} onClick={() => { setEditing(null); setF((current) => ({ ...current, s: '', c: '' })); }}>Batal edit</button>}</div>
    <div className="card pad"><h2>Riwayat Setoran</h2><Table head={['Waktu', 'Santri', 'Jenis', 'Juz/Hal', 'Nilai', 'Aksi']}
      rows={pageRows.map((z) => [new Date(z.t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }), z.nama, <em key="e">{z.j}</em>, `${z.juz} / ${pageRange(z)}`, <span className="st" key="s">{stars(z.r)}</span>,
        <span className="acts" key="actions"><button type="button" className="gb sm" onClick={() => edit(z)}>Edit</button><button type="button" className="gb sm danger" onClick={() => remove(z)}>Hapus</button></span>])} />
      <div className="pagination"><small>{rows.length ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, rows.length)} dari ${rows.length} setoran` : 'Belum ada setoran'}</small>
        <div><button type="button" className="gb sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Sebelumnya</button><span>Halaman {page} dari {pageCount}</span><button type="button" className="gb sm" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Berikutnya</button></div></div></div>
  </>);
}

export function UjianPage({ santri, rows, onAdd, institution }) {
  const defaultCriteria = [
    { key: 'kelancaran', label: 'Kelancaran', max: 5 },
    { key: 'tajwid', label: 'Tajwid', max: 5 },
  ];
  const criteria = Array.isArray(institution?.exam_criteria) && institution.exam_criteria.length
    ? institution.exam_criteria
    : defaultCriteria;
  const [f, setF] = useState({ s: '', t: new Date().toISOString().slice(0, 10), jn: "Tasmi'", juz: 30, kl: 4, tj: 4, st: 'Lulus', criteriaScores: {} });
  const set = (k) => (v) => setF({ ...f, [k]: v });
  useEffect(() => {
    setF((current) => ({
      ...current,
      criteriaScores: Object.fromEntries(criteria.map((criterion) => [
        criterion.key,
        current.criteriaScores?.[criterion.key] ?? Math.min(4, criterion.max),
      ])),
    }));
  }, [JSON.stringify(criteria)]);
  const setScore = (key, value) => setF((current) => ({
    ...current,
    criteriaScores: { ...current.criteriaScores, [key]: value },
  }));
  return (<>
    <section className="card pad exam-form">
      <div className="exam-section-head"><div><h2>Input Hasil Ujian</h2><small>Isi identitas ujian, nilai tiap kriteria, dan status secara manual.</small></div></div>
      <div className="exam-main-grid">
        <div className="exam-field"><label>Santri</label><StudentPicker santri={santri} value={f.s} onChange={set('s')} /></div>
        <div className="exam-field"><label>Tanggal ujian</label><input type="date" value={f.t} onChange={(event) => set('t')(event.target.value)} /></div>
        <div className="exam-field"><label>Jenis ujian</label><select value={f.jn} onChange={(event) => set('jn')(event.target.value)}><option>Tasmi'</option><option>Ujian Kenaikan Juz</option><option>Ujian Akhir</option></select></div>
        <div className="exam-field"><label>Juz</label><select value={f.juz} onChange={(event) => set('juz')(+event.target.value)}>{range(1, 30).map((n) => <option key={n}>{n}</option>)}</select></div>
      </div>
      <div className="exam-score-section">
        <div className="exam-section-head"><div><h3>Nilai Penilaian</h3><small>Masukkan angka dari 0 sampai nilai maksimum setiap kriteria.</small></div></div>
        <div className="exam-score-grid">
          {criteria.map((criterion) => <div className="exam-score-field" key={criterion.key}>
            <label htmlFor={`exam-score-${criterion.key}`}>{criterion.label}</label>
            <div className="exam-number-wrap">
              <input id={`exam-score-${criterion.key}`} type="number" min="0" max={criterion.max} step="1"
                value={f.criteriaScores[criterion.key] ?? 0}
                onChange={(event) => setScore(criterion.key, event.target.value === ''
                  ? ''
                  : Math.max(0, Math.min(criterion.max, Number(event.target.value))))} />
              <span>/ {criterion.max}</span>
            </div>
          </div>)}
        </div>
      </div>
      <div className="exam-status-field"><label>Status ujian</label><Seg opts={['Lulus', 'Mengulang']} value={f.st} onChange={set('st')} /></div>
      <button className="gb pri exam-submit" onClick={() => f.s
        ? onAdd({ ...f, s: +f.s, kl: Number(f.criteriaScores.kelancaran ?? f.kl), tj: Number(f.criteriaScores.tajwid ?? f.tj) })
        : window.toast('Pilih santri')}>Simpan Hasil Ujian</button>
    </section>
  </>);
}

export function LaporanUjianPage({ santri, rows, institution }) {
  const defaultCriteria = [
    { key: 'kelancaran', label: 'Kelancaran', max: 5 },
    { key: 'tajwid', label: 'Tajwid', max: 5 },
  ];
  const criteria = Array.isArray(institution?.exam_criteria) && institution.exam_criteria.length
    ? institution.exam_criteria
    : defaultCriteria;
  const [query, setQuery] = useState('');
  const [exporting, setExporting] = useState(false);
  const [dateFrom, setDateFrom] = useState(() => {
    const today = new Date();
    return localDateKey(new Date(today.getFullYear(), today.getMonth(), 1));
  });
  const [dateTo, setDateTo] = useState(() => localDateKey(new Date()));
  const validRange = Boolean(dateFrom && dateTo && dateFrom <= dateTo);

  const scoreOf = (row, criterion) => {
    if (row.criteria_scores && row.criteria_scores[criterion.key] != null) return Number(row.criteria_scores[criterion.key]) || 0;
    if (criterion.key === 'kelancaran') return Number(row.kl || 0);
    if (criterion.key === 'tajwid') return Number(row.tj || 0);
    return 0;
  };
  const rowTotal = (row) => criteria.reduce((total, criterion) => total + scoreOf(row, criterion), 0);
  const periodRows = validRange ? rows.filter((row) => row.t >= dateFrom && row.t <= dateTo) : [];
  const filteredSantri = santri.filter((student) =>
    `${student.n} ${student.group || student.k || ''}`
      .toLocaleLowerCase('id')
      .includes(query.trim().toLocaleLowerCase('id')),
  );
  const summaries = filteredSantri.map((student) => {
    const studentRows = periodRows.filter((row) => String(row.s) === String(student.id));
    const totalsByCriterion = Object.fromEntries(criteria.map((criterion) => [
      criterion.key,
      studentRows.reduce((total, row) => total + scoreOf(row, criterion), 0),
    ]));
    const total = studentRows.reduce((sum, row) => sum + rowTotal(row), 0);
    return {
      student,
      studentRows,
      totalsByCriterion,
      total,
      average: studentRows.length ? total / studentRows.length : 0,
      lulus: studentRows.filter((row) => row.st === 'Lulus').length,
    };
  }).sort((a, b) => b.total - a.total || b.average - a.average || a.student.n.localeCompare(b.student.n, 'id'));

  let previousTotal = null;
  let rank = 0;
  const ranked = summaries.filter((summary) => summary.studentRows.length).map((summary, index) => {
    if (previousTotal !== summary.total) rank = index + 1;
    previousTotal = summary.total;
    return { ...summary, rank };
  });

  const setPeriod = (period) => {
    const today = new Date();
    const start = period === 'week'
      ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7))
      : new Date(today.getFullYear(), today.getMonth(), 1);
    setDateFrom(localDateKey(start));
    setDateTo(localDateKey(today));
  };
  const exportReport = async () => {
    setExporting(true);
    try {
      const ExcelJS = await loadExcelJS();
      const workbook = new ExcelJS.Workbook();
      const summarySheet = workbook.addWorksheet('Rekap Ujian');
      summarySheet.columns = [
        { header: 'Peringkat', key: 'rank', width: 12 },
        { header: 'Nama Santri', key: 'name', width: 28 },
        { header: 'Kelompok', key: 'group', width: 18 },
        { header: 'Jumlah Ujian', key: 'examCount', width: 16 },
        ...criteria.map((criterion) => ({ header: criterion.label, key: criterion.key, width: 18 })),
        { header: 'Jumlah Nilai', key: 'total', width: 16 },
        { header: 'Rata-rata', key: 'average', width: 14 },
        { header: 'Lulus', key: 'lulus', width: 10 },
      ];
      ranked.forEach((summary) => summarySheet.addRow({
        rank: summary.rank,
        name: summary.student.n,
        group: summary.student.group || summary.student.k || '—',
        examCount: summary.studentRows.length,
        ...summary.totalsByCriterion,
        total: summary.total,
        average: Number(summary.average.toFixed(1)),
        lulus: summary.lulus,
      }));
      const detailSheet = workbook.addWorksheet('Rincian Ujian');
      detailSheet.columns = [
        { header: 'Tanggal', key: 'date', width: 14 },
        { header: 'Nama Santri', key: 'name', width: 28 },
        { header: 'Kelompok', key: 'group', width: 18 },
        { header: 'Jenis', key: 'type', width: 22 },
        { header: 'Juz', key: 'juz', width: 10 },
        ...criteria.map((criterion) => ({ header: criterion.label, key: criterion.key, width: 18 })),
        { header: 'Jumlah Nilai', key: 'total', width: 16 },
        { header: 'Status', key: 'status', width: 12 },
      ];
      periodRows.slice().sort((a, b) => b.t.localeCompare(a.t)).forEach((row) => {
        const student = santri.find((item) => String(item.id) === String(row.s));
        detailSheet.addRow({
          date: row.t,
          name: student?.n || row.nama || '—',
          group: student?.group || student?.k || '—',
          type: row.jn,
          juz: row.juz,
          ...Object.fromEntries(criteria.map((criterion) => [criterion.key, scoreOf(row, criterion)])),
          total: rowTotal(row),
          status: row.st,
        });
      });
      [summarySheet, detailSheet].forEach((sheet) => {
        sheet.views = [{ state: 'frozen', ySplit: 1 }];
        sheet.autoFilter = `A1:${String.fromCharCode(64 + sheet.columns.length)}1`;
        sheet.getRow(1).height = 28;
        sheet.getRow(1).eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `laporan-ujian-${dateFrom}-${dateTo}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      window.toast(`Gagal mengekspor laporan ujian: ${error.message || 'Terjadi kesalahan.'}`);
    } finally {
      setExporting(false);
    }
  };

  return <>
    <section className="card pad">
      <div className="rh report-period-head"><div><h2>Periode laporan ujian</h2><small>Peringkat dihitung dari jumlah seluruh nilai ujian dalam periode.</small></div>
        <div className="acts"><button type="button" className="gb sm" onClick={() => setPeriod('week')}>Minggu ini</button><button type="button" className="gb sm" onClick={() => setPeriod('month')}>Bulan ini</button></div></div>
      <div className="two report-dates">
        <label>Dari tanggal<input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label>Sampai tanggal<input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} /></label>
      </div>
      {!validRange && <p className="report-error" role="alert">Rentang tanggal tidak valid.</p>}
      <div className="search report-search"><Search size={17} aria-hidden="true" />
        <input aria-label="Cari santri" placeholder="Cari nama atau kelompok santri…" value={query} onChange={(event) => setQuery(event.target.value)} />
        {query && <button type="button" className="gb ic sm" aria-label="Hapus pencarian" onClick={() => setQuery('')}><X size={15} /></button>}
      </div>
      <div className="report-summary-bar">
        <small>{validRange ? `${periodRows.length} ujian tercatat dalam periode` : 'Periksa rentang tanggal.'}</small>
        <button type="button" className="gb pri" disabled={!validRange || exporting} onClick={exportReport}>{exporting ? 'Menyiapkan Excel…' : 'Ekspor Excel'}</button>
      </div>
    </section>
    <section className="card pad"><h2>Peringkat Ujian</h2>
      <Table head={['Peringkat', 'Santri', 'Kelompok', 'Jumlah Ujian', ...criteria.map((criterion) => criterion.label), 'Jumlah Nilai', 'Rata-rata', 'Lulus']}
        rows={ranked.map((summary) => [
          <b key="rank">#{summary.rank}</b>,
          summary.student.n,
          summary.student.group || summary.student.k || '—',
          summary.studentRows.length,
          ...criteria.map((criterion) => <b key={criterion.key}>{summary.totalsByCriterion[criterion.key]}</b>),
          <b key="total">{summary.total}</b>,
          summary.average.toFixed(1).replace('.', ','),
          summary.lulus,
        ])} />
    </section>
  </>;
}

export function LaporanPage({ santri, rows, mustami, teacherLabel = "Ustadz/ah" }) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [sortBy, setSortBy] = useState('deposits');
  const [exporting, setExporting] = useState(false);
  const [dateFrom, setDateFrom] = useState(() => {
    const today = new Date();
    return localDateKey(new Date(today.getFullYear(), today.getMonth(), 1));
  });
  const [dateTo, setDateTo] = useState(() => localDateKey(new Date()));
  const validRange = Boolean(dateFrom && dateTo && dateFrom <= dateTo);
  const teacherName = (student) => mustami.find((user) => String(user.id) === String(student.u))?.n || '';
  const filteredSantri = santri.filter((student) =>
    `${student.n} ${student.group || student.k || ''} ${teacherName(student)}`
      .toLocaleLowerCase('id')
      .includes(query.trim().toLocaleLowerCase('id')),
  ).sort((a, b) => a.n.localeCompare(b.n, 'id'));
  const periodRows = validRange
    ? rows.filter((row) => {
      const date = new Date(row.t);
      if (Number.isNaN(date.getTime())) return false;
      const key = localDateKey(date);
      return key >= dateFrom && key <= dateTo;
    })
    : [];
  const summaries = filteredSantri.map((student) => {
    const studentRows = periodRows.filter((row) => String(row.s) === String(student.id));
    const attendanceDays = new Set(studentRows.map((row) => localDateKey(new Date(row.t)))).size;
    const pages = studentRows.reduce((total, row) => total + Math.max(1, (row.h_akhir ?? row.h) - row.h + 1), 0);
    const rating = studentRows.length
      ? studentRows.reduce((total, row) => total + Number(row.r || 0), 0) / studentRows.length
      : 0;
    return { student, studentRows, attendanceDays, pages, rating };
  }).sort((a, b) => {
    if (sortBy === 'name') return a.student.n.localeCompare(b.student.n, 'id');
    const aValue = sortBy === 'attendance' ? a.attendanceDays : sortBy === 'pages' ? a.pages : a.studentRows.length;
    const bValue = sortBy === 'attendance' ? b.attendanceDays : sortBy === 'pages' ? b.pages : b.studentRows.length;
    return bValue - aValue || a.student.n.localeCompare(b.student.n, 'id');
  });
  const summaryTotals = summaries.reduce((totals, summary) => ({
    attendanceDays: totals.attendanceDays + summary.attendanceDays,
    deposits: totals.deposits + summary.studentRows.length,
    pages: totals.pages + summary.pages,
  }), { attendanceDays: 0, deposits: 0, pages: 0 });
  const selected = santri.find((student) => String(student.id) === String(selectedId));
  const selectedSummary = selected ? summaries.find((summary) => String(summary.student.id) === String(selected.id)) : null;
  const reportRows = selectedSummary
    ? [...selectedSummary.studentRows].sort((a, b) => new Date(b.t) - new Date(a.t))
    : [];
  const totalPages = reportRows.reduce((total, row) => total + Math.max(1, (row.h_akhir ?? row.h) - row.h + 1), 0);
  const averageRating = reportRows.length
    ? (reportRows.reduce((total, row) => total + Number(row.r || 0), 0) / reportRows.length).toFixed(1).replace('.', ',')
    : '0';
  const attendanceDays = new Set(reportRows.map((row) => localDateKey(new Date(row.t)))).size;
  const setPeriod = (period) => {
    const today = new Date();
    let start;
    if (period === 'week') {
      start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    } else {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
    }
    setDateFrom(localDateKey(start));
    setDateTo(localDateKey(today));
  };
  const exportReport = async () => {
    if (!validRange || !filteredSantri.length) return;
    setExporting(true);
    try {
      const ExcelJS = await loadExcelJS();
      const workbook = new ExcelJS.Workbook();
      const summarySheet = workbook.addWorksheet('Rekap Santri');
      summarySheet.columns = [
        { header: 'Nama Santri', key: 'name', width: 28 },
        { header: 'Kelompok', key: 'group', width: 18 },
        { header: teacherLabel, key: 'teacher', width: 24 },
        { header: 'Hari Hadir', key: 'attendance', width: 14 },
        { header: 'Jumlah Setoran', key: 'deposits', width: 16 },
        { header: 'Total Halaman', key: 'pages', width: 15 },
        { header: 'Rata-rata Nilai', key: 'rating', width: 16 },
      ];
      summaries.forEach(({ student, studentRows, attendanceDays: days, pages, rating }) => {
        summarySheet.addRow({
          name: student.n,
          group: student.group || student.k || '—',
          teacher: teacherName(student) || '—',
          attendance: days,
          deposits: studentRows.length,
          pages,
          rating: Number(rating.toFixed(1)),
        });
      });
      const detailSheet = workbook.addWorksheet('Rincian Setoran');
      detailSheet.columns = [
        { header: 'Waktu', key: 'time', width: 22 },
        { header: 'Nama Santri', key: 'name', width: 28 },
        { header: 'Kelompok', key: 'group', width: 18 },
        { header: teacherLabel, key: 'teacher', width: 24 },
        { header: 'Jenis', key: 'type', width: 14 },
        { header: 'Juz', key: 'juz', width: 10 },
        { header: 'Halaman Mulai', key: 'pageFrom', width: 16 },
        { header: 'Halaman Sampai', key: 'pageTo', width: 17 },
        { header: 'Jumlah Halaman', key: 'pages', width: 17 },
        { header: 'Nilai', key: 'rating', width: 10 },
        { header: 'Catatan', key: 'note', width: 36 },
      ];
      const studentById = new Map(summaries.map(({ student }) => [String(student.id), student]));
      periodRows.filter((row) => studentById.has(String(row.s)))
        .sort((a, b) => new Date(b.t) - new Date(a.t))
        .forEach((row) => {
          const student = studentById.get(String(row.s));
          detailSheet.addRow({
            time: new Date(row.t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
            name: student.n,
            group: student.group || student.k || '—',
            teacher: teacherName(student) || '—',
            type: row.j,
            juz: row.juz,
            pageFrom: row.h,
            pageTo: row.h_akhir ?? row.h,
            pages: Math.max(1, (row.h_akhir ?? row.h) - row.h + 1),
            rating: row.r,
            note: row.c || '',
          });
        });
      [summarySheet, detailSheet].forEach((sheet) => {
        sheet.views = [{ state: 'frozen', ySplit: 1 }];
        sheet.autoFilter = `A1:${String.fromCharCode(64 + sheet.columns.length)}1`;
        sheet.getRow(1).height = 28;
        sheet.getRow(1).eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `laporan-setoran-${dateFrom}-${dateTo}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      window.toast(`Gagal mengekspor laporan: ${error.message || 'Terjadi kesalahan.'}`);
    } finally {
      setExporting(false);
    }
  };
  const chooseSearch = (event) => {
    setQuery(event.target.value);
    setSelectedId(null);
  };

  return <>
    <section className="card pad">
      <div className="rh report-period-head"><div><h2>Periode laporan</h2><small>Pilih minggu ini, bulan ini, atau tentukan tanggal sendiri.</small></div>
        <div className="acts"><button type="button" className="gb sm" onClick={() => setPeriod('week')}>Minggu ini</button><button type="button" className="gb sm" onClick={() => setPeriod('month')}>Bulan ini</button></div></div>
      <div className="two report-dates">
        <label>Dari tanggal<input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label>Sampai tanggal<input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} /></label>
      </div>
      {!validRange && <p className="report-error" role="alert">Rentang tanggal tidak valid. Pastikan tanggal awal tidak melewati tanggal akhir.</p>}
      <div className="report-summary-bar">
        <small>{validRange ? `${summaryTotals.attendanceDays} hari hadir kumulatif · ${summaryTotals.deposits} setoran · ${summaryTotals.pages} halaman` : 'Periksa rentang tanggal untuk melihat rekap.'}</small>
        <button type="button" className="gb pri" disabled={!validRange || !filteredSantri.length || exporting} onClick={exportReport}>
          {exporting ? 'Menyiapkan Excel…' : 'Ekspor Excel'}
        </button>
      </div>
      <h2>Cari santri</h2>
      <p className="mu">Cari berdasarkan nama santri, kelompok, atau {teacherLabel}.</p>
      <div className="search report-search"><Search size={17} aria-hidden="true" />
        <input aria-label={`Cari nama santri, kelompok, atau ${teacherLabel}`} placeholder={`Ketik nama, kelompok, atau ${teacherLabel}…`} value={query} onChange={chooseSearch} />
        {query && <button type="button" className="gb ic sm" aria-label="Hapus pencarian" onClick={() => { setQuery(''); setSelectedId(null); }}><X size={15} /></button>}
      </div>
      <small className="report-count">{filteredSantri.length} santri ditemukan</small>
      <label className="report-sort">Urutkan santri
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
          <option value="deposits">Setoran terbanyak</option><option value="attendance">Hari hadir terbanyak</option>
          <option value="pages">Total halaman terbanyak</option><option value="name">Nama A–Z</option>
        </select>
      </label>
      <p className="mu report-attendance-note">Hari hadir dihitung satu kali per tanggal jika santri memiliki setidaknya satu setoran.</p>
      <Table head={['Nama Santri', 'Kelompok', teacherLabel, 'Hari Hadir', 'Jumlah Setoran', 'Total Halaman', 'Aksi']}
        rows={summaries.map(({ student, studentRows, attendanceDays: days, pages }) => [
          student.n,
          student.group || student.k || '—',
          teacherName(student) || '—',
          days,
          studentRows.length,
          pages,
          <button type="button" className="gb sm" key="report" onClick={() => setSelectedId(student.id)}>Lihat laporan</button>,
        ])} />
    </section>
    {selected && <>
      <section className="card pad">
        <div className="rh"><div><h2>Laporan: {selected.n}</h2>
          <small>Kelompok {selected.group || selected.k || '—'} · {teacherLabel} {teacherName(selected) || '—'} · {dateFrom} – {dateTo}</small></div>
          <button type="button" className="gb sm" onClick={() => setSelectedId(null)}>Tutup laporan</button></div>
        <div className="stats5 report-stats">
          <div className="card stat"><span className="sl">Hari hadir</span><b>{attendanceDays}</b><small>dalam periode</small></div>
          <div className="card stat"><span className="sl">Jumlah setoran</span><b>{reportRows.length}</b><small>tercatat</small></div>
          <div className="card stat"><span className="sl">Total halaman</span><b>{totalPages}</b><small>disetorkan</small></div>
          <div className="card stat"><span className="sl">Rata-rata nilai</span><b>{averageRating}</b><small>dari 5</small></div>
        </div>
        <h2>Riwayat Setoran</h2>
        <Table head={['Waktu', 'Jenis', 'Juz', 'Halaman', 'Nilai', 'Catatan']}
          rows={reportRows.map((row) => [
            new Date(row.t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
            <em key="type">{row.j}</em>,
            row.juz,
            pageRange(row),
            <span className="st" key="rating">{stars(row.r)}</span>,
            row.c || '—',
          ])} />
      </section>
    </>}
  </>;
}

export function DataPage({ santri, mustami, call, reload, teacherLabel = "Ustadz/ah" }) {
  const [groupFilter, setGroupFilter] = useState('all');
  const [teacherFilter, setTeacherFilter] = useState('all');
  const [selectedSantri, setSelectedSantri] = useState([]);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState({ n: '', group: '', gender: '', u: '' });
  const [manualBusy, setManualBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [preview, setPreview] = useState([]);
  const [importError, setImportError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveManual = async () => {
    if (manual.n.trim().length < 2) return window.toast('Nama santri minimal 2 karakter');
    if (!manual.gender || !manual.u) return window.toast(`Pilih jenis kelamin dan ${teacherLabel}`);
    setManualBusy(true);
    try {
      await call('/api/santri', { method: 'POST', body: JSON.stringify({ ...manual, n: manual.n.trim(), group: manual.group.trim() }) });
      await reload();
      setManual({ n: '', group: '', gender: '', u: '' });
      setManualOpen(false);
      window.toast('Santri berhasil ditambahkan');
    } catch (error) {
      window.toast(error.message || 'Gagal menambahkan santri');
    } finally {
      setManualBusy(false);
    }
  };
  const deleteStudent = async (student) => {
    if (!window.confirm(`Hapus peserta ${student.n}? Santri yang memiliki riwayat setoran/ujian tidak dapat dihapus.`)) return;
    try {
      await call(`/api/santri/${student.id}`, { method: 'DELETE' });
      await reload();
      window.toast('Santri berhasil dihapus');
    } catch (error) {
      window.toast(error.message || 'Gagal menghapus santri');
    }
  };
  const groups = [...new Set(santri.map((student) => student.group || student.k).filter(Boolean))].sort();
  const filteredSantri = santri.filter((student) => (groupFilter === 'all' || (student.group || student.k || '') === groupFilter)
    && (teacherFilter === 'all' || (student.u || '') === teacherFilter));
  const allVisibleSelected = filteredSantri.length > 0 && filteredSantri.every((student) => selectedSantri.includes(student.id));
  const toggleVisibleSantri = (checked) => {
    const visibleIds = new Set(filteredSantri.map((student) => student.id));
    setSelectedSantri((current) => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.has(id)));
  };
  const deleteSelectedSantri = async () => {
    const targets = filteredSantri.filter((student) => selectedSantri.includes(student.id));
    if (!targets.length || !window.confirm(`Hapus ${targets.length} santri yang dipilih? Santri yang memiliki riwayat setoran/ujian akan dipertahankan.`)) return;
    setDeleteBusy(true);
    const failed = [];
    let deleted = 0;
    for (const student of targets) {
      try {
        await call(`/api/santri/${student.id}`, { method: 'DELETE' });
        deleted++;
      } catch (error) {
        failed.push({ id: student.id, error: error.message || 'Gagal menghapus santri.' });
      }
    }
    await reload();
    setSelectedSantri(failed.map((item) => item.id));
    setDeleteBusy(false);
    window.toast(failed.length
      ? `${deleted} santri dihapus; ${failed.length} gagal: ${failed[0].error}`
      : `${deleted} santri berhasil dihapus`);
  };
  const readFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError('');
    setPreview([]);
    try {
      const rows = await readExcelRows(file, ['Nama Santri', 'Kelompok', 'Jenis Kelamin', `Nama ${teacherLabel}`]);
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
        if (!mustamiName || !mustamiExists) errors.push(`${teacherLabel} tidak ditemukan`);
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
          { header: `Nama ${teacherLabel}`, key: 'mustami', width: 30 },
        ],
        instructions: [
          'Isi data pada sheet Data Santri, satu santri untuk setiap baris.',
          'Kelompok boleh dikosongkan. Jenis kelamin harus Laki-laki atau Perempuan.',
          `Isi Nama ${teacherLabel} dengan nama atau username yang sudah terdaftar.`,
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
      <button type="button" className="gb" onClick={() => setManualOpen(true)}><Plus size={15} /> Tambah Santri Manual</button>
      <button type="button" className="gb pri" onClick={() => { setImportError(''); setPreview([]); setImportOpen(true); }}><Upload size={15} /> Import Santri dari Excel</button></div>
    <div className="card pad bar grouping-tools"><label><span>Kelompok</span><select value={groupFilter} onChange={(event) => { setGroupFilter(event.target.value); setSelectedSantri([]); }}><option value="all">Semua kelompok</option>{groups.map((group) => <option key={group} value={group}>{group}</option>)}</select></label>
      <label><span>{teacherLabel}</span><select value={teacherFilter} onChange={(event) => { setTeacherFilter(event.target.value); setSelectedSantri([]); }}><option value="all">Semua {teacherLabel}</option>{mustami.map((user) => <option key={user.id} value={user.id}>{user.n}</option>)}</select></label>
      <div className="grouping-selection"><small>{filteredSantri.length} santri ditampilkan</small><button type="button" className="gb sm danger" disabled={!selectedSantri.some((id) => filteredSantri.some((student) => student.id === id)) || deleteBusy} onClick={deleteSelectedSantri}>{deleteBusy ? 'Menghapus…' : `Hapus pilihan (${filteredSantri.filter((student) => selectedSantri.includes(student.id)).length})`}</button></div></div>
    <div className="card pad"><h2>Mapping Santri ke {teacherLabel}</h2><Table head={[<label className="table-check" key="select"><input type="checkbox" aria-label="Pilih semua santri yang tampil" checked={allVisibleSelected} onChange={(event) => toggleVisibleSantri(event.target.checked)} /></label>, 'Santri', 'Kelompok', 'Jenis Kelamin', teacherLabel, 'Aksi']}
      rows={filteredSantri.map((s) => [<input type="checkbox" key={`select-${s.id}`} aria-label={`Pilih ${s.n}`} checked={selectedSantri.includes(s.id)} onChange={(event) => setSelectedSantri((current) => event.target.checked ? [...new Set([...current, s.id])] : current.filter((id) => id !== s.id))} />,
        s.n, s.group || s.k || '', s.gender || 'Belum diisi', <select key={`teacher-${s.id}`} value={s.u || ''} onChange={async (event) => {
        try { await call(`/api/santri/${s.id}`, { method: 'PATCH', body: JSON.stringify({ u: event.target.value }) }); await reload(); }
        catch (error) { window.toast(error.message || `Gagal mengubah ${teacherLabel}`); }
      }}><option value="">Belum ada</option>{mustami.map((u) => <option key={u.id} value={u.id}>{u.n}{u.on ? '' : ' (nonaktif)'}</option>)}</select>,
        <button type="button" key={`delete-${s.id}`} className="gb sm danger" onClick={() => deleteStudent(s)}>Hapus</button>])} /></div>
    {manualOpen && <div className="ov" onClick={() => { if (!manualBusy) setManualOpen(false); }}><section className="card pad modal" role="dialog" aria-modal="true" aria-label="Tambah santri manual" onClick={(event) => event.stopPropagation()}>
      <h2>Tambah Santri Manual</h2>
      <label>Nama santri</label><input autoFocus value={manual.n} onChange={(event) => setManual({ ...manual, n: event.target.value })} />
      <label>Kelompok</label><input placeholder="Contoh: 7A" value={manual.group} onChange={(event) => setManual({ ...manual, group: event.target.value })} />
      <label>Jenis kelamin</label><select value={manual.gender} onChange={(event) => setManual({ ...manual, gender: event.target.value })}><option value="">Pilih…</option><option>Laki-laki</option><option>Perempuan</option></select>
      <label>{teacherLabel} pembimbing</label><select value={manual.u} onChange={(event) => setManual({ ...manual, u: event.target.value })}><option value="">Pilih…</option>{mustami.map((user) => <option key={user.id} value={user.id}>{user.n}{user.on ? '' : ' (nonaktif)'}</option>)}</select>
      <div className="import-footer"><button type="button" className="gb" disabled={manualBusy} onClick={() => setManualOpen(false)}>Batal</button><button type="button" className="gb pri" disabled={manualBusy} onClick={saveManual}>{manualBusy ? 'Menyimpan…' : 'Simpan Santri'}</button></div>
    </section></div>}
    {importOpen && <ImportDialog title="Import Santri dari Excel" busy={saving} onClose={() => setImportOpen(false)}>
      <p className="mu">Gunakan template Excel, lalu periksa nama, kelompok, jenis kelamin, dan {teacherLabel} sebelum menyimpan.</p>
      <div className="import-actions"><button type="button" className="gb" disabled={saving} onClick={downloadTemplate}><Download size={15} /> Unduh template Excel</button>
        <label className="import-file-label">Pilih file .xlsx<input className="import-file" type="file" accept=".xlsx" disabled={saving} onChange={readFile} /></label></div>
      {importError && <p className="import-error" role="alert">{importError}</p>}
      {preview.length > 0 && <>
        <div className="import-summary"><b>Pratinjau: {preview.length} baris</b><span>{preview.filter((row) => row.ok).length} siap · {preview.filter((row) => !row.ok).length} perlu diperbaiki</span></div>
        <div className="import-preview"><Table head={['Baris', 'Nama Santri', 'Kelompok', 'Jenis Kelamin', teacherLabel, 'Status']} rows={preview.map((row) => [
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
  return <div className="tw"><table><thead><tr>{head.map((h, index) => <th key={typeof h === 'string' ? h : index}>{h}</th>)}</tr></thead><tbody>
    {rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>) : <tr><td colSpan={head.length}>Belum ada data</td></tr>}</tbody></table></div>;
}

export function LoginPage({ onLogin, notice, onRegister, institutionName, teacherLabel = "Ustadz/ah" }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (notice) setError(notice); }, [notice]);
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
  const loginCard = (
    <form id="masuk" className={`card ${institutionName ? 'institution-login-card' : 'landing-login-card'}`} onSubmit={submit}>
      <span className="login-mark"><ShieldCheck size={23} /></span>
      <h2>Masuk ke {institutionName || 'HafalanKu'}</h2>
      <p className="mu">{teacherLabel} masuk dengan nama pengguna.</p>
      <label htmlFor="login-identifier">Username {teacherLabel} atau email</label>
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
      {onRegister && <button type="button" className="gb login-submit" onClick={onRegister}>Daftar Lembaga Baru</button>}
    </form>
  );
  if (institutionName) {
    return (
      <div className="institution-login-shell">
        <div className="institution-login-brand">
          <span className="landing-brand-icon"><BookOpen size={20} /></span>
          <span>Hafalan<span>Ku</span></span>
        </div>
        <section className="institution-login-layout">
          <div className="institution-login-copy">
            <span className="landing-eyebrow">Portal lembaga</span>
            <h1>{institutionName}</h1>
            <p>Masuk untuk mencatat setoran, ujian, dan memantau perkembangan hafalan santri.</p>
            <div className="institution-login-benefits">
              <span><CheckCircle2 size={17} /> Data lembaga terpisah</span>
              <span><CheckCircle2 size={17} /> Akses sesuai peran pengguna</span>
              <span><CheckCircle2 size={17} /> Dapat dipakai dari perangkat apa pun</span>
            </div>
          </div>
          {loginCard}
        </section>
      </div>
    );
  }

  return (
    <div className="landing-shell">
      <header className="landing-nav">
        <a href="/" className="landing-brand" aria-label="HafalanKu">
          <span className="landing-brand-icon"><BookOpen size={20} /></span>
          <span>Hafalan<span>Ku</span></span>
        </a>
        <nav aria-label="Navigasi utama">
          <a href="#fitur">Fitur</a>
          <a href="#keamanan">Keamanan</a>
          <a href="#masuk">Masuk</a>
        </nav>
        {onRegister && <button type="button" className="gb pri landing-nav-cta" onClick={onRegister}>Daftar lembaga</button>}
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow">Rekap hafalan jadi lebih mudah</span>
            <h1>Catat, pantau, dan kelola hafalan santri dalam satu aplikasi</h1>
            <p>HafalanKu membantu admin dan Ustadz/ah mencatat setoran, ujian, dan perkembangan santri tanpa pencatatan manual yang rumit.</p>
            <div className="landing-actions">
              <a className="gb pri" href="#masuk">Mulai masuk</a>
              <a className="gb" href="#fitur">Lihat fitur</a>
            </div>
            <small className="landing-note"><CheckCircle2 size={15} /> Aman, praktis, dan dapat dipakai dari perangkat apa pun</small>
          </div>

          {loginCard}
        </section>

        <section className="landing-stats" aria-label="Ringkasan aplikasi">
          <div><strong>1 aplikasi</strong><span>Untuk setoran dan ujian</span></div>
          <div><strong>Realtime</strong><span>Data tersimpan aman</span></div>
          <div><strong>Multi lembaga</strong><span>Data tetap terpisah</span></div>
        </section>

        <section id="fitur" className="landing-features">
          <div className="landing-section-heading">
            <span>Fitur utama</span>
            <h2>Semua yang dibutuhkan untuk mengelola hafalan</h2>
          </div>
          <div className="landing-feature-grid">
            <article className="card landing-feature"><span><BookOpen size={22} /></span><h3>Catat setoran</h3><p>Masukkan jenis setoran, juz, rentang halaman, dan catatan secara cepat.</p></article>
            <article className="card landing-feature"><span><BarChart3 size={22} /></span><h3>Pantau laporan</h3><p>Lihat perkembangan santri dan ringkasan hafalan dalam laporan yang mudah dibaca.</p></article>
            <article className="card landing-feature"><span><UsersRound size={22} /></span><h3>Kelola lembaga</h3><p>Atur santri, Ustadz/ah, akses pengguna, dan lembaga dalam satu tempat.</p></article>
          </div>
        </section>

        <section id="keamanan" className="landing-security">
          <ShieldCheck size={28} />
          <div><h2>Akses aman untuk setiap pengguna</h2><p>Login, hak akses, dan data lembaga dipisahkan sehingga setiap pengguna hanya melihat informasi yang sesuai.</p></div>
        </section>
      </main>

      <footer className="landing-footer">
        <span>HafalanKu — aplikasi rekap hafalan santri</span>
        <a href="#masuk">Masuk ke aplikasi</a>
      </footer>
    </div>
  );
}

export function ActivationPage({ onActivate }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) return setError('Password minimal 8 karakter.');
    if (password !== confirmation) return setError('Konfirmasi password tidak sama.');
    setBusy(true);
    try {
      await onActivate(password);
    } catch (activationError) {
      setError(activationError.message || 'Aktivasi akun gagal. Minta superadmin mengirim undangan baru.');
    } finally {
      setBusy(false);
    }
  };
  return <div className="login-shell"><form className="card login-card" onSubmit={submit}>
    <span className="login-mark"><ShieldCheck size={23} /></span>
    <h1>Aktivasi Admin</h1>
    <p className="mu">Buat password untuk mengaktifkan akun admin lembaga.</p>
    <label htmlFor="activation-password">Password baru</label>
    <input id="activation-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
    <label htmlFor="activation-confirmation">Konfirmasi password</label>
    <input id="activation-confirmation" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength={8} required />
    {error && <p className="login-error" role="alert">{error}</p>}
    <button className="gb pri login-submit" disabled={busy}>{busy ? 'Mengaktifkan…' : 'Simpan Password'}</button>
  </form></div>;
}

export function InstitutionRegistrationPage({ onClose }) {
  const [form, setForm] = useState({
    institutionName: '',
    institutionPhone: '',
    institutionAddress: '',
    dashboardName: '',
    applicantName: '',
    applicantEmail: '',
    applicantPhone: '',
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/institutions/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(friendlyErrorMessage(result.error, 'Pendaftaran belum dapat dikirim. Silakan coba lagi.'));
      setMessage(result.message);
      setForm({ institutionName: '', institutionPhone: '', institutionAddress: '', dashboardName: '', applicantName: '', applicantEmail: '', applicantPhone: '' });
    } catch (submitError) {
      setError(friendlyErrorMessage(submitError.message, 'Pendaftaran belum dapat dikirim. Silakan coba lagi.'));
    } finally {
      setBusy(false);
    }
  };
  return <div className="institution-registration-shell">
    <div className="institution-registration-layout">
      <section className="institution-registration-copy">
        <span className="landing-brand-icon"><BookOpen size={22} /></span>
        <span className="landing-eyebrow">Pendaftaran lembaga</span>
        <h1>Kelola hafalan santri dengan lebih teratur</h1>
        <p>Daftarkan lembaga Anda untuk mendapatkan portal khusus, pengelolaan pengguna, dan laporan perkembangan hafalan.</p>
        <div className="institution-registration-benefits">
          <span><CheckCircle2 size={18} /> Portal lembaga khusus</span>
          <span><CheckCircle2 size={18} /> Admin dan Ustadz/ah terpisah</span>
          <span><CheckCircle2 size={18} /> Pendaftaran diperiksa superadmin</span>
        </div>
      </section>
      <form className="card institution-registration-card" onSubmit={submit}>
        <div className="institution-registration-head">
          <span className="login-mark"><ShieldCheck size={23} /></span>
          <div><h2>Daftar Lembaga</h2><p className="mu">Lengkapi data lembaga dan pendaftar.</p></div>
        </div>
        <div className="institution-registration-grid">
          <label>Nama lembaga<input value={form.institutionName} onChange={set('institutionName')} required /></label>
          <label>Nama dashboard<input value={form.dashboardName} onChange={set('dashboardName')} placeholder="Opsional" /></label>
          <label>Nomor telepon lembaga<input value={form.institutionPhone} onChange={set('institutionPhone')} placeholder="Contoh: 081234567890" required /></label>
          <label>Nama pendaftar<input value={form.applicantName} onChange={set('applicantName')} required /></label>
          <label>Email pendaftar<input type="email" value={form.applicantEmail} onChange={set('applicantEmail')} required /></label>
          <label>Nomor telepon pendaftar<input value={form.applicantPhone} onChange={set('applicantPhone')} placeholder="Opsional" /></label>
          <label className="institution-registration-full">Alamat lembaga<textarea value={form.institutionAddress} onChange={set('institutionAddress')} rows={3} /></label>
        </div>
        {error && <p className="login-error" role="alert">{error}</p>}
        {message && <p className="registration-success" role="status">{message}</p>}
        <div className="institution-registration-actions">
          <button type="button" className="gb" onClick={onClose}>Kembali ke Login</button>
          <button className="gb pri" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim Pendaftaran'}</button>
        </div>
      </form>
    </div>
  </div>;
}

const normalizeInstitution = (institution) => ({
  ...institution,
  teacher_label: institution?.teacher_label || "Ustadz/ah",
  exam_criteria: Array.isArray(institution?.exam_criteria) && institution.exam_criteria.length
    ? institution.exam_criteria
    : [
        { key: 'kelancaran', label: 'Kelancaran', max: 5 },
        { key: 'tajwid', label: 'Tajwid', max: 5 },
      ],
});

export function InstitutionsPage({ role, institutionId, call, reload, onInstitutionUpdated }) {
  const [institutions, setInstitutions] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const institutionUrl = selected?.slug
    ? `${window.location.origin}/${encodeURIComponent(selected.slug)}`
    : '';
  useEffect(() => {
    Promise.all([
      call('/api/institutions'),
      role === 'developer' ? call('/api/institutions/registrations') : Promise.resolve([]),
    ]).then(([institutionRows, registrationRows]) => {
      setInstitutions(institutionRows);
      setRegistrations(registrationRows);
      const selectedInstitution = institutionRows.find((institution) => institution.id === institutionId) || institutionRows[0] || null;
      setSelected(selectedInstitution ? normalizeInstitution(selectedInstitution) : null);
    }).catch((error) => window.toast(error.message || 'Gagal memuat lembaga'));
  }, [call, institutionId, role]);

  const approve = async (registration) => {
    if (!window.confirm(`Setujui pendaftaran ${registration.institution_name}?`)) return;
    setBusy(true);
    try {
      await call(`/api/institutions/registrations/${registration.id}/approve`, { method: 'PATCH' });
      window.toast('Lembaga disetujui. Email aktivasi sudah dikirim.');
      const [nextRegistrations, nextInstitutions] = await Promise.all([
        call('/api/institutions/registrations'),
        call('/api/institutions'),
      ]);
      setRegistrations(nextRegistrations);
      setInstitutions(nextInstitutions);
      await reload();
    } catch (error) {
      window.toast(error.message || 'Gagal menyetujui lembaga');
    } finally {
      setBusy(false);
    }
  };
  const reject = async (registration) => {
    const reason = window.prompt(`Alasan menolak ${registration.institution_name}:`);
    if (!reason) return;
    setBusy(true);
    try {
      await call(`/api/institutions/registrations/${registration.id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
      });
      window.toast('Pendaftaran ditolak');
      setRegistrations(await call('/api/institutions/registrations'));
    } catch (error) {
      window.toast(error.message || 'Gagal menolak lembaga');
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const updated = await call(`/api/institutions/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: selected.name,
          dashboardName: selected.dashboard_name,
          teacherLabel: selected.teacher_label,
          phone: selected.phone,
          address: selected.address,
          logoUrl: selected.logo_url,
          examCriteria: selected.exam_criteria,
        }),
      });
      const normalized = normalizeInstitution(updated);
      setSelected(normalized);
      setInstitutions((current) => current.map((institution) => institution.id === normalized.id ? normalized : institution));
      onInstitutionUpdated(normalized);
      window.toast('Pengaturan lembaga tersimpan');
    } catch (error) {
      window.toast(error.message || 'Gagal menyimpan pengaturan');
    } finally {
      setBusy(false);
    }
  };
  const addExamCriterion = () => {
    setSelected((current) => {
      const examCriteria = current.exam_criteria || [];
      const usedKeys = new Set(examCriteria.map((criterion) => criterion.key));
      let number = examCriteria.length + 1;
      let key = `kriteria-${number}`;
      while (usedKeys.has(key)) {
        number += 1;
        key = `kriteria-${number}`;
      }
      return {
        ...current,
        exam_criteria: [...examCriteria, {
          key,
          label: 'Kriteria baru',
          max: 5,
        }],
      };
    });
  };
  const copyInstitutionUrl = async () => {
    try {
      await navigator.clipboard.writeText(institutionUrl);
      window.toast('Link lembaga berhasil disalin');
    } catch (error) {
      window.toast(error.message || 'Gagal menyalin link lembaga');
    }
  };
  const pending = registrations.filter((registration) => registration.status === 'pending');
  return <>
    {role === 'developer' && <div className="card pad">
      <h2>Pendaftaran Lembaga</h2>
      <Table head={['Lembaga', 'Pendaftar', 'Email', 'Telepon', 'Status', 'Aksi']} rows={pending.map((registration) => [
        registration.institution_name,
        registration.applicant_name,
        registration.applicant_email,
        registration.institution_phone,
        registration.status,
        <span className="acts" key={registration.id}>
          <button className="gb sm" disabled={busy} onClick={() => approve(registration)}>Setujui</button>
          <button className="gb sm danger" disabled={busy} onClick={() => reject(registration)}>Tolak</button>
        </span>,
      ])} />
    </div>}
    {role === 'developer' && <div className="card pad">
      <h2>Daftar Lembaga</h2>
      <Table head={['Lembaga', 'Slug', 'Nama dashboard', 'Status', 'Aksi']} rows={institutions.map((institution) => [
        institution.name,
        institution.slug,
        institution.dashboard_name,
        institution.status,
        <button type="button" className="gb sm" key={institution.id} onClick={() => setSelected(institution)}>Pengaturan</button>,
      ])} />
    </div>}
    <div className="card pad">
      <h2>Pengaturan Lembaga</h2>
      {role === 'developer' && institutions.length > 1 && <label>Lembaga
        <select value={selected?.id || ''} onChange={(event) => {
          const institution = institutions.find((item) => item.id === event.target.value);
          setSelected(institution ? normalizeInstitution(institution) : null);
        }}>
          {institutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
        </select>
      </label>}
      {selected && <>
        <section className="institution-link-card">
          <div><b>Link login lembaga</b><small>Bagikan link ini agar pengguna langsung masuk ke halaman lembaga.</small></div>
          <div className="institution-link-row">
            <input aria-label="Link login lembaga" value={institutionUrl} readOnly onFocus={(event) => event.target.select()} />
            <button type="button" className="gb sm" onClick={copyInstitutionUrl}><Copy size={15} /> Salin</button>
            <a className="gb sm" href={institutionUrl} target="_blank" rel="noreferrer">Buka</a>
          </div>
        </section>
        {selected.id === institutionId && <SheetsCard call={call} />}
        <label>Nama lembaga</label><input value={selected.name || ''} onChange={(event) => setSelected((current) => ({ ...current, name: event.target.value }))} />
        <label>Nama dashboard</label><input value={selected.dashboard_name || ''} onChange={(event) => setSelected((current) => ({ ...current, dashboard_name: event.target.value }))} />
        <label>Nama peran pembimbing</label>
        <select value={selected.teacher_label || "Ustadz/ah"} onChange={(event) => setSelected((current) => ({ ...current, teacher_label: event.target.value }))}>
          <option value="Ustadz/ah">Ustadz/ah</option>
        </select>
        <label>Telepon</label><input value={selected.phone || ''} onChange={(event) => setSelected((current) => ({ ...current, phone: event.target.value }))} />
        <label>Alamat</label><textarea value={selected.address || ''} onChange={(event) => setSelected((current) => ({ ...current, address: event.target.value }))} />
        <label>URL logo</label><input value={selected.logo_url || ''} onChange={(event) => setSelected((current) => ({ ...current, logo_url: event.target.value }))} />
        <section className="exam-criteria-settings">
          <div className="exam-section-head">
            <div><h3>Kriteria Penilaian Ujian</h3><small>Atur nama kriteria dan nilai maksimalnya (1–100).</small></div>
            <span className="exam-criteria-count">{selected.exam_criteria.length} kriteria</span>
          </div>
          <div className="exam-criteria-list">
            {(selected.exam_criteria || []).map((criterion, index) => <div className="exam-criterion-row" key={`${criterion.key}-${index}`}>
              <div><label>Nama kriteria</label><input value={criterion.label}
                onChange={(event) => setSelected((current) => ({
                  ...current,
                  exam_criteria: current.exam_criteria.map((item, itemIndex) => itemIndex === index
                    ? { ...item, label: event.target.value }
                    : item),
                }))} /></div>
              <div><label>Nilai maksimum</label><input type="number" min="1" max="100" value={criterion.max}
                onChange={(event) => setSelected((current) => ({
                  ...current,
                  exam_criteria: current.exam_criteria.map((item, itemIndex) => itemIndex === index
                    ? { ...item, max: Math.max(1, Math.min(100, Number(event.target.value) || 1)) }
                    : item),
                }))} /></div>
              <button type="button" className="gb sm danger exam-remove-criterion" disabled={selected.exam_criteria.length <= 1}
                onClick={() => setSelected((current) => ({
                  ...current,
                  exam_criteria: current.exam_criteria.filter((_, itemIndex) => itemIndex !== index),
                }))}>Hapus</button>
            </div>)}
          </div>
          {selected.exam_criteria.length < 20 && <button type="button" className="gb sm" onClick={addExamCriterion}>+ Tambah kriteria</button>}
        </section>
        <button className="gb pri" disabled={busy} onClick={save}>{busy ? 'Menyimpan…' : 'Simpan Pengaturan'}</button>
      </>}
    </div>
  </>;
}

const fmt = (d) => new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
export function UsersPage({ users, call, reload, teacherLabel = "Ustadz/ah" }) {
  const [q, setQ] = useState(''); const [fl, setFl] = useState('all'); const [ed, setEd] = useState(null); const [del, setDel] = useState(null);
  const [selectedUsers, setSelectedUsers] = useState([]); const [deleteUsersBusy, setDeleteUsersBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false); const [importPreview, setImportPreview] = useState([]);
  const [importError, setImportError] = useState(''); const [importBusy, setImportBusy] = useState(false);
  const rows = users.filter((u) => (`${u.n} ${u.username || ''}`).toLowerCase().includes(q.toLowerCase()) && (fl === 'all' || (fl === 'on') === u.on));
  const selectableRows = rows.filter((user) => user.hasLogin);
  const allVisibleUsersSelected = selectableRows.length > 0 && selectableRows.every((user) => selectedUsers.includes(user.id));
  const toggleVisibleUsers = (checked) => {
    const visibleIds = new Set(selectableRows.map((user) => user.id));
    setSelectedUsers((current) => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.has(id)));
  };
  const save = async () => {
    const username = ed.username.trim().toLowerCase();
    if (ed.n.trim().length < 2) return window.toast(`Isi nama lengkap ${teacherLabel}`);
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) return window.toast('Username 3–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung');
    if (ed.password.length < 8) return window.toast('Password minimal 8 karakter');
    try {
      await call('/api/users', { method: 'POST', body: JSON.stringify({ n: ed.n.trim(), username, password: ed.password }) });
      setEd(null); reload(); window.toast(`Akun ${teacherLabel} berhasil dibuat`);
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
      setDel(null); reload(); window.toast(`Akun ${teacherLabel} dihapus`);
    } catch (e) { window.toast(e.message || 'Gagal menghapus akun'); }
  };
  const removeSelectedUsers = async () => {
    const targets = selectableRows.filter((user) => selectedUsers.includes(user.id));
    if (!targets.length || !window.confirm(`Hapus ${targets.length} akun ${teacherLabel} yang dipilih? Data santri tetap disimpan, tetapi pembimbingnya akan dikosongkan.`)) return;
    setDeleteUsersBusy(true);
    const failed = [];
    let deleted = 0;
    for (const user of targets) {
      try {
        await call(`/api/users/${user.id}`, { method: 'DELETE' });
        deleted++;
      } catch (error) {
        failed.push({ id: user.id, error: error.message || `Gagal menghapus akun ${teacherLabel}.` });
      }
    }
    await reload();
    setSelectedUsers(failed.map((item) => item.id));
    setDeleteUsersBusy(false);
    window.toast(failed.length
      ? `${deleted} akun dihapus; ${failed.length} gagal: ${failed[0].error}`
      : `${deleted} akun ${teacherLabel} berhasil dihapus`);
  };
  const readImportFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportPreview([]);
    setImportError('');
    try {
      const fileRows = await readExcelRows(file, ['Nama Lengkap', 'Username', 'Password']);
      const names = fileRows.map(({ values }) => values[0].trim().toLowerCase());
      const nameCounts = new Map();
      names.filter(Boolean).forEach((name) => nameCounts.set(name, (nameCounts.get(name) || 0) + 1));
      const usernames = fileRows.map(({ values }) => values[1].trim().toLowerCase());
      const usernameCounts = new Map();
      usernames.filter(Boolean).forEach((username) => usernameCounts.set(username, (usernameCounts.get(username) || 0) + 1));
      setImportPreview(fileRows.map(({ rowNumber, values }) => {
        const [rawName, rawUsername, password] = values;
        const name = rawName.trim();
        const username = rawUsername.trim().toLowerCase();
        const normalizedName = name.toLowerCase();
        const existingName = users.find((user) => user.n.trim().toLowerCase() === normalizedName && user.hasLogin);
        const existingUsername = users.find((user) => user.username?.trim().toLowerCase() === username && user.hasLogin);
        const errors = [];
        if (name.length < 2 || name.length > 80) errors.push('Nama harus 2–80 karakter');
        if (!/^[a-z0-9._-]{3,40}$/.test(username)) errors.push('Username 3–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung');
        if (password.length < 8) errors.push('Password minimal 8 karakter');
        if (nameCounts.get(normalizedName) > 1) errors.push('Nama duplikat di file');
        if (usernameCounts.get(username) > 1) errors.push('Username duplikat di file');
        if (existingName) errors.push('Nama ini sudah memiliki akun login');
        if (existingUsername) errors.push('Username sudah digunakan');
        return {
          rowNumber,
          n: name,
          username,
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
        fileName: 'template-import-ustadzah.xlsx',
        sheetName: 'Data Ustadz ah',
        columns: [
          { header: 'Nama Lengkap', key: 'nama', width: 32 },
          { header: 'Username', key: 'username', width: 24 },
          { header: 'Password', key: 'password', width: 28 },
        ],
        instructions: [
          `Isi nama lengkap, username, dan password ${teacherLabel}, satu akun untuk setiap baris.`,
          'Username harus unik, 3–40 karakter, tanpa spasi; gunakan huruf, angka, titik, garis bawah, atau tanda hubung.',
          `${teacherLabel} login menggunakan username pada template dan password minimal 8 karakter.`,
          'Simpan template dengan akses terbatas karena file ini memuat password awal.',
          "Jangan mengubah atau menghapus nama kolom pada sheet Data Ustadz ah.",
        ],
        textColumns: [2, 3],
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
            body: JSON.stringify({ n: row.n, username: row.username, password: row.password }),
          });
          results[index] = { ...row, saved: true, apiError: '' };
          savedNow++;
        } catch (error) {
          results[index] = { ...row, apiError: error.message || `Gagal membuat akun ${teacherLabel}.` };
        }
        setImportPreview([...results]);
      }
      await reload();
      const failedCount = results.filter((row) => row.ok && !row.saved).length;
      const invalidCount = results.filter((row) => !row.ok).length;
      if (!failedCount && !invalidCount) {
        window.toast(`${savedNow} akun ${teacherLabel} berhasil dibuat`);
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
    <div className="card pad bar"><label className="search"><Search size={15} /><input placeholder="Cari nama atau username…" value={q} onChange={(e) => { setQ(e.target.value); setSelectedUsers([]); }} /></label>
      <select className="fsel" value={fl} onChange={(e) => { setFl(e.target.value); setSelectedUsers([]); }}><option value="all">Semua akses</option><option value="on">Akses aktif</option><option value="off">Akses nonaktif</option></select>
      <button type="button" className="gb sm danger" disabled={!selectableRows.some((user) => selectedUsers.includes(user.id)) || deleteUsersBusy} onClick={removeSelectedUsers}>{deleteUsersBusy ? 'Menghapus…' : `Hapus pilihan (${selectableRows.filter((user) => selectedUsers.includes(user.id)).length})`}</button>
      <button type="button" className="gb" onClick={() => { setImportError(''); setImportPreview([]); setImportOpen(true); }}><Upload size={15} /> Import Excel</button>
      <button className="gb pri" onClick={() => setEd({ n: '', username: '', password: '' })}><Plus size={16} /> Tambah {teacherLabel}</button></div>
    <p className="mu">Setiap {teacherLabel} masuk menggunakan username dan password yang dibuat Admin; akses nonaktif langsung memblokir login.</p>
    <div className="card pad"><Table head={[<label className="table-check" key="select"><input type="checkbox" aria-label="Pilih semua akun yang tampil" checked={allVisibleUsersSelected} onChange={(event) => toggleVisibleUsers(event.target.checked)} /></label>, 'Nama Lengkap', 'Username', 'Santri', 'Akun', 'Akses', 'Dibuat', 'Aksi']} rows={rows.map((u) => [<input type="checkbox" key={`select-${u.id}`} aria-label={`Pilih ${u.n}`} disabled={!u.hasLogin} checked={selectedUsers.includes(u.id)} onChange={(event) => setSelectedUsers((current) => event.target.checked ? [...new Set([...current, u.id])] : current.filter((id) => id !== u.id))} />,
      u.n, u.username || u.n.toLowerCase(), u.santri,
      u.hasLogin ? <em key="login">Siap login</em> : <em className="red" key="login">Belum dibuat</em>,
      <button key="s" role="switch" aria-checked={u.on} aria-label={`Akses ${u.n}`} className={`sw ${u.on ? 'on' : ''}`} onClick={() => toggle(u)} disabled={!u.hasLogin}><i /></button>, fmt(u.t),
      del === u.id ? <span className="acts" key="d"><button className="gb sm" onClick={() => rm(u)}>Hapus akun</button><button className="gb sm" onClick={() => setDel(null)}>Batal</button></span>
        : u.hasLogin ? <button className="gb sm" key="a" onClick={() => setDel(u.id)}>Hapus akun</button>
          : <button className="gb sm" key="a" onClick={() => setEd({ n: u.n, username: u.username || '', password: '' })}>Buat login</button>])} /></div>
    {ed && <div className="ov" onClick={() => setEd(null)}><div className="card pad modal" onClick={(e) => e.stopPropagation()}><h2>{ed.id ? 'Edit pengguna' : 'Tambah pengguna'}</h2>
      <label>Nama lengkap {teacherLabel}</label><input value={ed.n} onChange={(e) => setEd({ ...ed, n: e.target.value })} autoComplete="name" />
      <label>Username (3–40 karakter, tanpa spasi)</label><input value={ed.username} onChange={(e) => setEd({ ...ed, username: e.target.value })} autoComplete="off" />
      <label>Password (minimal 8 karakter)</label><input type="password" autoComplete="new-password" value={ed.password} onChange={(e) => setEd({ ...ed, password: e.target.value })} />
      <div className="two" style={{ marginTop: 16 }}><button className="gb" onClick={() => setEd(null)}>Batal</button><button className="gb pri" onClick={save}>Buat akun</button></div></div></div>}
    {importOpen && <ImportDialog title={`Import ${teacherLabel} dari Excel`} busy={importBusy} onClose={() => setImportOpen(false)}>
      <p className="mu">Unggah nama lengkap, username, dan password. Password disamarkan pada pratinjau; jaga file Excel agar tidak dibagikan sembarangan.</p>
      <div className="import-actions"><button type="button" className="gb" disabled={importBusy} onClick={downloadUserTemplate}><Download size={15} /> Unduh template Excel</button>
        <label className="import-file-label">Pilih file .xlsx<input className="import-file" type="file" accept=".xlsx" disabled={importBusy} onChange={readImportFile} /></label></div>
      {importError && <p className="import-error" role="alert">{importError}</p>}
      {importPreview.length > 0 && <>
        <div className="import-summary"><b>Pratinjau: {importPreview.length} baris</b><span>{importPreview.filter((row) => row.ok).length} valid · {importPreview.filter((row) => !row.ok).length} perlu diperbaiki · {importPreview.filter((row) => row.saved).length} tersimpan</span></div>
        <div className="import-preview"><Table head={['Baris', 'Nama Lengkap', 'Username', 'Password', 'Status']} rows={importPreview.map((row) => [
          row.rowNumber, row.n || '—', row.username || '—', row.password ? `${'•'.repeat(Math.min(row.password.length, 12))} (${row.password.length} karakter)` : '—',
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
