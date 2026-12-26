// Chat internal + asisten fitur. Dipakai Worker Cloudflare dan server Express.
// rest(env, resource, options) mengakses Supabase dengan service role.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const out = (body, status = 200) => ({ body, status });

// Super Admin <-> Admin (lintas lembaga), Admin <-> Ustadz/ah (satu lembaga).
export function canChat(a, b) {
  if (!a || !b || a.id === b.id || a.aktif === false || b.aktif === false) return false;
  const pair = [a.role, b.role].sort().join('+');
  if (pair === 'admin+developer') return true;
  return pair === 'admin+ustadz' && a.institution_id === b.institution_id;
}

async function contacts(me, env, rest) {
  const filters = {
    developer: { role: 'eq.admin' },
    admin: { or: `(role.eq.developer,and(role.eq.ustadz,institution_id.eq.${me.institution_id}))` },
    ustadz: { role: 'eq.admin', institution_id: `eq.${me.institution_id}` },
  }[me.role];
  if (!filters) return [];
  const params = new URLSearchParams({
    select: 'id,nama,email,role,aktif,institution_id', aktif: 'eq.true', order: 'nama.asc', ...filters,
  });
  const rows = await rest(env, `profiles?${params}`) || [];
  return rows.filter((row) => canChat(me, row));
}

async function unreadRows(me, env, rest) {
  const params = new URLSearchParams({
    select: 'sender_id', recipient_id: `eq.${me.id}`, read_at: 'is.null', limit: '1000',
  });
  return await rest(env, `chat_messages?${params}`) || [];
}

export async function sendResendEmail(env, { to, subject, text, html, link }) {
  const apiKey = env.RESEND_API_KEY;
  const recipient = typeof to === 'string' ? to.trim() : '';
  if (!apiKey || !recipient) return false;
  const from = env.RESEND_FROM || 'no-reply@smart-tahfidz.web.id';
  const body = {
    from,
    to: [recipient],
    subject,
    text,
    ...(html ? { html } : {}),
  };
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    console.error('Resend error', response.status, await response.text().catch(() => ''));
    return false;
  }
  return true;
}

async function notifyChat(env, me, recipient, text) {
  const appUrl = (env.APP_URL || 'https://smart-tahfidz.web.id').replace(/\/$/, '');
  const link = `${appUrl}/#chat=${encodeURIComponent(me.id)}`;
  const recipients = new Set();
  if (recipient?.email) recipients.add(recipient.email);
  if (env.ADMIN_NOTIFICATION_EMAIL) recipients.add(env.ADMIN_NOTIFICATION_EMAIL);
  for (const email of recipients) {
    await sendResendEmail(env, {
      to: email,
      subject: 'Pesan baru HafalanKu',
      text: `${me.nama || 'Pengguna'} mengirim pesan: ${text}\n\nBuka chat: ${link}`,
    });
  }
}

export async function chatRoute(method, path, body, me, env, rest) {
  if (method === 'GET' && path === '/api/chat/contacts') {
    const [list, unread] = await Promise.all([contacts(me, env, rest), unreadRows(me, env, rest)]);
    const count = {};
    for (const row of unread) count[row.sender_id] = (count[row.sender_id] || 0) + 1;
    const recent = await rest(env, `chat_messages?select=id,sender_id,recipient_id,body,attachment_name,created_at&or=(sender_id.eq.${me.id},recipient_id.eq.${me.id})&order=created_at.desc&limit=1000`) || [];
    return out(list
      .map(({ id, nama, role, email }) => {
        const last = recent.find((row) => (row.sender_id === id && row.recipient_id === me.id) || (row.recipient_id === id && row.sender_id === me.id));
        return { id, nama, role, email, unread: count[id] || 0, last: last ? { body: last.attachment_name ? `📎 ${last.attachment_name}` : last.body, created_at: last.created_at, sender_id: last.sender_id } : null };
      })
      .sort((a, b) => (b.last?.created_at || '').localeCompare(a.last?.created_at || '') || b.unread - a.unread));
  }

  if (method === 'GET' && path === '/api/chat/unread') {
    const [list, unread] = await Promise.all([contacts(me, env, rest), unreadRows(me, env, rest)]);
    const allowed = new Set(list.map((item) => item.id));
    return out({ total: unread.filter((row) => allowed.has(row.sender_id)).length });
  }

  const match = path.match(/^\/api\/chat\/messages\/([^/]+)$/);
  if (match && (method === 'GET' || method === 'POST')) {
    const otherId = match[1];
    if (!UUID.test(otherId)) return out({ error: 'Kontak tidak valid.' }, 400);
    const other = (await contacts(me, env, rest)).find((item) => item.id === otherId);
    if (!other) return out({ error: 'Anda tidak bisa mengirim pesan ke pengguna ini.' }, 403);

    if (method === 'POST') {
      const text = typeof body?.body === 'string' ? body.body.trim() : '';
      const attachment = body?.attachment;
      if ((!text && !attachment) || text.length > 2000) return out({ error: 'Pesan harus 1-2000 karakter atau lampiran.' }, 400);
      if (attachment) {
        if (typeof attachment.name !== 'string' || !attachment.name || typeof attachment.mimeType !== 'string' ||
          typeof attachment.data !== 'string' || attachment.data.length > 2796204) return out({ error: 'Lampiran tidak valid.' }, 400);
        const size = Math.floor((attachment.data.length * 3) / 4);
        if (size > 2 * 1024 * 1024) return out({ error: 'Ukuran file maksimal 2 MB.' }, 400);
      }
      const messageBody = text || `📎 ${attachment.name}`;
      const data = await rest(env, 'chat_messages', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: {
          sender_id: me.id,
          recipient_id: otherId,
          body: messageBody,
          ...(attachment ? { attachment_name: attachment.name, attachment_mime: attachment.mimeType, attachment_data: attachment.data } : {}),
        },
      });
      await notifyChat(env, me, other, messageBody);
      return out(data[0], 201);
    }

    const params = new URLSearchParams({
      select: 'id,sender_id,body,attachment_name,attachment_mime,attachment_data,created_at,read_at',
      or: `(and(sender_id.eq.${me.id},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${me.id}))`,
      order: 'id.desc',
      limit: '100',
    });
    const rows = await rest(env, `chat_messages?${params}`) || [];
    // Tandai terbaca hanya sampai pesan terakhir yang benar-benar diambil.
    const newest = rows.find((row) => row.sender_id === otherId && !row.read_at);
    if (newest) {
      const mark = new URLSearchParams({
        sender_id: `eq.${otherId}`, recipient_id: `eq.${me.id}`, read_at: 'is.null', id: `lte.${newest.id}`,
      });
      await rest(env, `chat_messages?${mark}`, { method: 'PATCH', body: { read_at: new Date().toISOString() } });
    }
    return out(rows.reverse());
  }

  return out({ error: 'Endpoint API tidak ditemukan.' }, 404);
}

const PANDUAN = `Kamu asisten bantuan aplikasi HafalanKu (rekap setoran dan ujian hafalan Al-Qur'an).
Jawab dalam bahasa Indonesia yang sederhana dan singkat, tanpa format markdown.
Hanya jelaskan cara memakai fitur di bawah. Kamu tidak bisa melihat atau mengubah data.
Jika tidak ada di panduan, katakan belum tahu dan sarankan bertanya ke admin. Jangan mengarang fitur.

Fitur untuk semua peran:
- Dashboard: ringkasan setoran dan grafik.
- Input Setoran: pilih santri, jenis Ziyadah atau Murajaah, juz, halaman mulai-sampai, lalu simpan. Riwayat bisa diedit atau dihapus.
- Input Ujian: isi identitas ujian (Tasmi', Ujian Kenaikan Juz, Ujian Akhir), nilai tiap kriteria, status Lulus atau Mengulang.
- Laporan Setoran dan Laporan Ujian: rekap per periode; laporan setoran bisa diekspor ke Excel.
- Chat: Super Admin dengan Admin, dan Admin dengan Ustadz/ah.
- Beranda ibadah: mushaf, waktu salat, arah kiblat, target bacaan pribadi.
- Pasang aplikasi (PWA) dan mode terang/gelap.

Khusus Admin dan Super Admin:
- Pengguna & Akses: tambah atau impor akun Ustadz/ah dari Excel, aktifkan atau nonaktifkan akses.
- Santri & Import: tambah santri, impor dari template Excel, tentukan Ustadz/ah pembimbing.
- Lembaga: pengaturan lembaga. Super Admin meninjau pendaftaran lembaga.
Khusus Super Admin: Log Sistem.
Ustadz/ah hanya melihat santri bimbingannya.`;

const hits = new Map(); // pembatas sederhana per pengguna, per instance server

export async function assistantRoute(body, me, env, fetcher = fetch) {
  if (!env.GEMINI_API_KEY) return out({ error: 'Asisten belum diaktifkan. Admin perlu mengisi GEMINI_API_KEY.' }, 503);
  const messages = Array.isArray(body?.messages) ? body.messages.slice(-8) : [];
  const valid = messages.length && messages.at(-1)?.role === 'user' && messages.every((m) =>
    ['user', 'model'].includes(m?.role) && typeof m.text === 'string' && m.text.trim() && m.text.length <= 2000);
  if (!valid) return out({ error: 'Pertanyaan tidak valid.' }, 400);
  const attachment = messages.at(-1)?.attachment;
  if (attachment && (typeof attachment.data !== 'string' || attachment.data.length > 3 * 1024 * 1024 ||
    typeof attachment.mimeType !== 'string' || typeof attachment.name !== 'string')) {
    return out({ error: 'Lampiran tidak valid.' }, 400);
  }

  const now = Date.now();
  const recent = (hits.get(me.id) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 8) return out({ error: 'Terlalu banyak pertanyaan. Coba lagi sebentar lagi.' }, 429);
  hits.set(me.id, [...recent, now]);

  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: `${PANDUAN}\nPeran penanya: ${me.role}.` }] },
      contents: messages.map((m) => ({
        role: m.role,
        parts: [
          { text: m.text },
          ...(m === messages.at(-1) && m.attachment ? [{ inlineData: { mimeType: m.attachment.mimeType, data: m.attachment.data } }] : []),
        ],
      })),
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error('Gemini error', response.status, data?.error?.message);
    return out({ error: response.status === 429 ? 'Kuota asisten sedang habis. Coba lagi nanti.' : 'Asisten belum bisa menjawab.' }, 502);
  }
  const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
  return text ? out({ text }) : out({ error: 'Asisten tidak memberi jawaban. Coba ubah pertanyaannya.' }, 502);
}
