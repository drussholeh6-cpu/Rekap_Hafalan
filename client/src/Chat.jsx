import { useCallback, useEffect, useRef, useState } from 'react';

const ROLE = { developer: 'Super Admin', admin: 'Admin', ustadz: 'Ustadz/ah' };
const jam = (t) => new Date(t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });

// Ulangi tiap `ms`, hanya saat tab terlihat, tanpa menumpuk permintaan.
export function usePoll(fn, ms) {
  useEffect(() => {
    let stop = false; let timer;
    const tick = async () => {
      if (!document.hidden) await fn().catch(() => {});
      if (!stop) timer = setTimeout(tick, ms);
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [fn, ms]);
}

export function ChatPage({ call, me, onRead, initialPeerId }) {
  const [contacts, setContacts] = useState(null); const [error, setError] = useState('');
  const [peer, setPeer] = useState(null); const [thread, setThread] = useState({ id: null, rows: [] });
  const [text, setText] = useState(''); const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const end = useRef(null); const current = useRef(null);
  current.current = peer?.id || null;

  const loadContacts = useCallback(async () => {
    try { setContacts(await call('/api/chat/contacts')); setError(''); }
    catch (e) { setError(e.message); }
  }, [call]);
  const loadThread = useCallback(async () => {
    if (!peer) return;
    const rows = await call(`/api/chat/messages/${peer.id}`);
    if (current.current !== peer.id) return;
    setThread({ id: peer.id, rows });
    onRead?.();
  }, [call, peer, onRead]);
  usePoll(loadContacts, 15000);
  usePoll(loadThread, 5000);
  useEffect(() => {
    if (!initialPeerId || !contacts || peer) return;
    const contact = contacts.find((item) => item.id === initialPeerId);
    if (contact) open(contact);
  }, [initialPeerId, contacts, peer]);

  const rows = thread.id === peer?.id ? thread.rows : [];
  const lastId = rows.at(-1)?.id;
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [lastId]);

  const send = async (event) => {
    event.preventDefault();
    const body = text.trim();
    if ((!body && !attachment) || sending) return;
    setSending(true);
    try {
      await call(`/api/chat/messages/${peer.id}`, { method: 'POST', body: JSON.stringify({ body, ...(attachment ? { attachment } : {}) }) });
      setText('');
      setAttachment(null);
      await loadThread();
    } catch (e) { window.toast(e.message); }
    setSending(false);
  };
  const open = (contact) => {
    setPeer(contact); setText(''); setAttachment(null);
    setContacts((list) => list.map((c) => (c.id === contact.id ? { ...c, unread: 0 } : c)));
  };
  const pilihLampiran = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return window.toast('Ukuran file maksimal 2 MB.');
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setAttachment({ name: file.name, mimeType: file.type || 'application/octet-stream', data: result.includes(',') ? result.split(',')[1] : '' });
    };
    reader.readAsDataURL(file);
  };

  return <div className={`chat ${peer ? 'buka' : ''}`}>
    <section className="card pad chat-list">
      <h2>Kontak</h2>
      {error && <p className="mu">{error}</p>}
      {!contacts && !error && <p className="mu">Memuat…</p>}
      {contacts?.length === 0 && <p className="mu">Belum ada kontak.</p>}
      {contacts?.map((c) => <button type="button" key={c.id} className={`chat-contact ${peer?.id === c.id ? 'on' : ''}`} onClick={() => open(c)}>
        <span><b>{c.nama}</b><small>{c.last?.body || ROLE[c.role]}</small><em>{c.last ? jam(c.last.created_at) : ''}</em></span>
        {c.unread > 0 && peer?.id !== c.id && <i className="badge">{c.unread}</i>}
      </button>)}
    </section>
    <section className="card pad chat-thread">
      {!peer ? <p className="mu">Pilih kontak untuk mulai chat.</p> : <>
        <div className="chat-head"><button type="button" className="gb sm chat-back" onClick={() => setPeer(null)}>‹ Kontak</button><h2>{peer.nama}</h2></div>
        <div className="chat-msgs">
          {rows.map((m) => <div key={m.id} className={`bubble ${m.sender_id === me ? 'saya' : ''}`}>
            {m.attachment_name && m.attachment_data
              ? <a href={`data:${m.attachment_mime};base64,${m.attachment_data}`} download={m.attachment_name}>📎 {m.attachment_name}</a>
              : m.body}
            <small>{jam(m.created_at)}{m.sender_id === me && m.read_at ? ' · dibaca' : ''}</small>
          </div>)}
          <div ref={end} />
        </div>
        {attachment && <div className="attachment-row"><span className="attachment-name">📎 {attachment.name}</span><button type="button" className="gb sm" onClick={() => setAttachment(null)}>Hapus</button></div>}
        <form className="chat-form" onSubmit={send}>
          <label className="gb ic sm" title="Impor file atau gambar (maks. 2 MB)">＋<input className="attachment-input" type="file" accept="image/*,.pdf,.txt,.csv,.json" onChange={pilihLampiran} /></label>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Tulis pesan…" aria-label="Tulis pesan" />
          <button type="submit" className="gb pri" disabled={sending || (!text.trim() && !attachment)}>Kirim</button>
        </form>
      </>}
    </section>
  </div>;
}

export function AsistenPage({ call }) {
  const [messages, setMessages] = useState([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy]);

  const ask = async (question) => {
    const q = question.trim();
    if (!q || busy) return;
    const history = messages.filter((m) => !m.error);
    const uploaded = attachment;
    setMessages([...history, { role: 'user', text: q, attachmentName: uploaded?.name }]); setText(''); setAttachment(null); setBusy(true);
    try {
      const userMessage = { role: 'user', text: q, ...(uploaded ? { attachment: uploaded } : {}) };
      const reply = await call('/api/assistant', { method: 'POST', body: JSON.stringify({ messages: [...history, userMessage] }) });
      setMessages([...history, { role: 'user', text: q, attachmentName: uploaded?.name }, { role: 'model', text: reply.text.slice(0, 2000) }]);
    } catch (e) {
      setMessages(history); setText(q); window.toast(e.message);
    }
    setBusy(false);
  };

  const pilihLampiran = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return window.toast('Ukuran file maksimal 2 MB.');
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setAttachment({ name: file.name, mimeType: file.type || 'application/octet-stream', data: result.includes(',') ? result.split(',')[1] : '' });
    };
    reader.readAsDataURL(file);
  };

  return <section className="card pad chat-thread asisten">
    <p className="mu">Tanyakan cara memakai fitur aplikasi. Jawaban dibuat AI (Google Gemini) dan bisa keliru. Jangan tulis nama santri, password, atau data pribadi.</p>
    <div className="chat-msgs">
      {!messages.length && <div className="saran">{['Bagaimana cara input setoran?', 'Bagaimana cara input ujian?', 'Fitur apa saja yang ada?'].map((s) => <button type="button" className="gb sm" key={s} onClick={() => ask(s)}>{s}</button>)}</div>}
      {messages.map((m, i) => <div key={i} className={`bubble ${m.role === 'user' ? 'saya' : ''}`}>{m.attachmentName && <small>📎 {m.attachmentName}</small>}{m.text}</div>)}
      {busy && <div className="bubble">Sedang menjawab…</div>}
      <div ref={end} />
    </div>
    {attachment && <div className="attachment-row"><span className="attachment-name">📎 {attachment.name}</span><button type="button" className="gb sm" onClick={() => setAttachment(null)}>Hapus</button></div>}
    <form className="chat-form" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
      <label className="gb ic sm" title="Impor file atau gambar (maks. 2 MB)">＋<input className="attachment-input" type="file" accept="image/*,.pdf,.txt,.csv,.json" onChange={pilihLampiran} /></label>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Tanya tentang fitur…" aria-label="Pertanyaan" />
      <button type="submit" className="gb pri" disabled={busy || !text.trim()}>Kirim</button>
    </form>
  </section>;
}
