// Logika API murni (dipakai server Express dan preview browser)
const iso = (n, h = 7) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 15, 0, 0); return d.toISOString(); };
export const U = [
  { id: 'u1', n: 'Ahmad', e: 'ahmad@pondok.id', on: true, t: '2026-08-19' },
  { id: 'u2', n: 'Fatimah', e: 'fatimah@pondok.id', on: true, t: '2026-08-04' },
  { id: 'u3', n: 'Umar', e: 'umar@pondok.id', on: true, t: '2026-07-30' },
  { id: 'u4', n: 'Zainab', e: 'zainab@pondok.id', on: false, t: '2026-07-12' },
];
export let S = [['Abdullah','7A','u1'],['Hasan','7A','u1'],['Yusuf','7B','u1'],['Ibrahim','8A','u1'],['Aisyah','7A','u2'],['Khadijah','8B','u2'],['Maryam','8B','u2'],['Bilal','8A','u3']].map((a, i) => ({ id: i + 1, n: a[0], group: a[1], gender: null, u: a[2] }));
export function replaceSantri(rows) {
  S.splice(0, S.length, ...rows);
}
export function ensureSantri(student) {
  const index = S.findIndex((item) => item.id === student.id);
  if (index >= 0) S[index] = student;
  else S.push(student);
  return student;
}
export function ensureUser(user) {
  const existing = U.find((item) => item.id === user.id);
  if (existing) {
    existing.n = user.n;
    existing.e = user.e;
    existing.on = user.on;
    existing.t = user.t || existing.t;
    return existing;
  }
  const restored = { ...user };
  U.push(restored);
  return restored;
}
const BASE = [30, 29, 30, 28, 2, 1, 30, 29];
let Z = [];
for (let d = 0; d < 30; d++) S.forEach((s) => {
  const present = d === 0 ? s.id % 3 !== 0 : (d * 7 + s.id * 3) % 5 !== 0;
  if (present) Z.push({ id: d * 100 + s.id, s: s.id, t: iso(d, 6 + (s.id % 5)), j: (d + s.id) % 3 ? 'Ziyadah' : 'Murajaah', juz: BASE[s.id - 1], h: 1 + ((d * 3 + s.id * 5) % 12), r: 3 + ((d + s.id) % 3), c: '' });
});
let X = [{ id: 1, s: 1, t: iso(6).slice(0, 10), jn: 'Ujian Kenaikan Juz', juz: 30, kl: 5, tj: 4, st: 'Lulus' }, { id: 2, s: 3, t: iso(4).slice(0, 10), jn: "Tasmi'", juz: 30, kl: 2, tj: 3, st: 'Mengulang' }, { id: 3, s: 5, t: iso(2).slice(0, 10), jn: 'Ujian Akhir', juz: 2, kl: 5, tj: 5, st: 'Lulus' }];
const LOG = [{ t: iso(0, 6), a: 'Sistem dimulai' }];
const log = (a) => LOG.unshift({ t: new Date().toISOString(), a });

export function handle(m, p, b = {}, c = { role: 'ustadz', uid: 'u1' }) {
  const R = (body, status = 200) => ({ status, body });
  const userId = c.uid || c.app_user_id || c.id;
  const admin = c.role !== 'ustadz', me = U.find((u) => u.id === userId);
  if (!admin && !(me && me.on)) return R({ error: 'Akses dinonaktifkan' }, 403);
  const own = admin ? S : S.filter((s) => s.u === userId), ids = own.map((s) => s.id);
  const nm = (a) => a.filter((x) => ids.includes(x.s)).map((x) => ({ ...x, nama: S.find((s) => s.id === x.s).n })).sort((a, b) => b.t.localeCompare(a.t));
  const k = `${m} ${p}`, id = p.split('/')[2], who = me ? me.n : 'Admin';
  if (k === 'GET /santri') return R(own);
  if (k === 'GET /setoran') return R(nm(Z));
  if (k === 'GET /ujian') return R(nm(X));
  if (m === 'POST' && (p === '/setoran' || p === '/ujian')) {
    if (!ids.includes(+b.s)) return R({ error: 'Santri bukan bimbingan Anda' }, 403);
    const row = { ...b, s: +b.s, id: Date.now(), ...(p === '/setoran' && { t: new Date().toISOString() }) }, nama = S.find((s) => s.id === row.s).n;
    (p === '/setoran' ? Z : X).unshift(row); log(`${who} mencatat ${p.slice(1)} untuk ${nama}`);
    return R({ ...row, nama });
  }
  if (m === 'PATCH' && p.startsWith('/setoran/')) {
    const row = Z.find((item) => String(item.id) === id);
    if (!row) return R({ error: 'Setoran tidak ditemukan.' }, 404);
    if (!admin && !ids.includes(row.s)) return R({ error: 'Setoran bukan bagian dari bimbingan Anda.' }, 403);
    const student = S.find((item) => item.id === Number(b.s));
    if (!student || (!admin && !ids.includes(student.id))) return R({ error: 'Santri bukan bagian dari bimbingan Anda.' }, 403);
    const lastPage = b.h_akhir == null ? Number(b.h) : Number(b.h_akhir);
    if (!['Ziyadah', 'Murajaah'].includes(b.j)
      || !Number.isInteger(Number(b.juz)) || Number(b.juz) < 1 || Number(b.juz) > 30
      || !Number.isInteger(Number(b.h)) || Number(b.h) < 1 || Number(b.h) > 20
      || !Number.isInteger(lastPage) || lastPage < Number(b.h) || lastPage > 20
      || !Number.isInteger(Number(b.r)) || Number(b.r) < 1 || Number(b.r) > 5
      || (b.c != null && typeof b.c !== 'string')) return R({ error: 'Data setoran tidak valid.' }, 400);
    Object.assign(row, { s: student.id, j: b.j, juz: Number(b.juz), h: Number(b.h), h_akhir: lastPage, r: Number(b.r), c: b.c || '', nama: student.n });
    log(`${who} mengubah setoran ${student.n}`); return R(row);
  }
  if (m === 'DELETE' && p.startsWith('/setoran/')) {
    const index = Z.findIndex((item) => String(item.id) === id);
    if (index < 0) return R({ error: 'Setoran tidak ditemukan.' }, 404);
    if (!admin && !ids.includes(Z[index].s)) return R({ error: 'Setoran bukan bagian dari bimbingan Anda.' }, 403);
    log(`${who} menghapus setoran ${Z[index].nama || ''}`); Z.splice(index, 1); return R({ ok: true });
  }
  if (!admin) return R({ error: 'Khusus admin' }, 403);
  if (k === 'POST /santri') {
    const name = typeof b.n === 'string' ? b.n.trim() : '';
    if (name.length < 2 || name.length > 80) return R({ error: 'Nama santri harus 2–80 karakter.' }, 400);
    if (b.gender !== 'Laki-laki' && b.gender !== 'Perempuan') return R({ error: 'Pilih jenis kelamin santri.' }, 400);
    const teacher = U.find((user) => user.id === b.u);
    if (!teacher) return R({ error: "Pilih Mustami'/ah yang terdaftar." }, 400);
    const student = { id: b.id || Date.now(), n: name, group: String(b.group || '').trim(), gender: b.gender, u: teacher.id };
    S.push(student); log(`Santri ${student.n} ditambahkan`); return R(student, 201);
  }
  if (m === 'DELETE' && p.startsWith('/santri/')) {
    const student = S.find((item) => item.id === Number(id));
    if (!student) return R({ error: 'Santri tidak ditemukan.' }, 404);
    if (Z.some((row) => row.s === student.id) || X.some((row) => row.s === student.id)) {
      return R({ error: 'Santri memiliki riwayat setoran atau ujian. Riwayat harus tetap aman.' }, 409);
    }
    S.splice(S.indexOf(student), 1); log(`Santri ${student.n} dihapus`); return R({ ok: true });
  }
  if (k === 'GET /users') return R(U.map((u) => ({ ...u, santri: S.filter((s) => s.u === u.id).length })));
  if (k === 'POST /users') { const u = { id: 'u' + Date.now(), n: b.n, e: b.e, on: true, t: new Date().toISOString().slice(0, 10) }; U.push(u); log(`Pengguna ${u.n} ditambahkan`); return R(u); }
  if (m === 'PATCH' && p.startsWith('/users/')) {
    const u = U.find((u) => u.id === id); if (!u) return R({}, 404);
    if (b.n != null) u.n = b.n; if (b.e != null) u.e = b.e; if (b.on != null) u.on = b.on;
    log(b.on != null ? `Akses ${u.n} ${u.on ? 'diaktifkan' : 'dinonaktifkan'}` : `Data ${u.n} diperbarui`); return R(u);
  }
  if (m === 'DELETE' && p.startsWith('/users/')) {
    const i = U.findIndex((u) => u.id === id); if (i < 0) return R({}, 404);
    log(`Pengguna ${U[i].n} dihapus`); S.forEach((s) => { if (s.u === id) s.u = null; }); U.splice(i, 1); return R({ ok: 1 });
  }
  if (k === 'POST /santri/import') {
    const add = (b.rows || []).map((x, i) => {
      const teacher = String(x.mustami ?? x.ustadz ?? '').trim().toLowerCase();
      const u = U.find((user) => user.e === teacher || user.n.toLowerCase() === teacher);
      const inputGender = String(x.gender || '').trim().toLowerCase();
      const gender = inputGender === 'laki-laki' ? 'Laki-laki' : inputGender === 'perempuan' ? 'Perempuan' : null;
      return u && x.n && gender
        ? { id: Date.now() + i, n: x.n, group: x.group ?? x.k ?? '', gender, u: u.id }
        : null;
    }).filter(Boolean);
    S.push(...add); log(`Import ${add.length} santri`); return R({ inserted: add.length });
  }
  if (m === 'PATCH' && p.startsWith('/santri/')) { const s = S.find((s) => s.id === +id); if (s) s.u = b.u || null; return R(s || {}); }
  if (k === 'GET /log') return c.role === 'developer' ? R(LOG) : R({ error: 'Khusus super admin' }, 403);
  return R({ error: 'Tidak ditemukan' }, 404);
}
