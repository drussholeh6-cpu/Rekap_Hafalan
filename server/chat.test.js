import test from 'node:test';
import assert from 'node:assert/strict';
import { canChat, chatRoute, assistantRoute } from './chat.js';

const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const u = (n, role, institution_id) => ({ id: id(n), nama: role + n, role, institution_id, aktif: true });
const dev = u(1, 'developer', 'A'); const adminA = u(2, 'admin', 'A'); const adminB = u(3, 'admin', 'B');
const ustA = u(4, 'ustadz', 'A'); const ustB = u(5, 'ustadz', 'B');

test('pasangan yang boleh chat', () => {
  assert.ok(canChat(dev, adminB));
  assert.ok(canChat(adminA, ustA));
  for (const [a, b] of [[dev, ustA], [adminA, adminB], [adminA, ustB], [ustA, ustB], [adminA, adminA], [adminA, { ...ustA, aktif: false }]]) {
    assert.equal(canChat(a, b), false, `${a.nama} - ${b.nama}`);
  }
});

test('tidak bisa membaca atau mengirim ke lembaga lain', async () => {
  const rest = async (env, resource) => {
    assert.ok(resource.startsWith('profiles?'), 'pesan tidak boleh diakses');
    return [dev, adminA, adminB, ustA, ustB]; // simulasi filter database yang bocor
  };
  for (const method of ['GET', 'POST']) {
    const result = await chatRoute(method, `/api/chat/messages/${ustB.id}`, { body: 'halo' }, adminA, {}, rest);
    assert.equal(result.status, 403);
  }
});

test('pengirim selalu pengguna yang login', async () => {
  const rest = async (env, resource, options) => (resource.startsWith('profiles?') ? [ustA] : [options.body]);
  const result = await chatRoute('POST', `/api/chat/messages/${ustA.id}`, { body: ' halo ', sender_id: dev.id }, adminA, {}, rest);
  assert.equal(result.status, 201);
  assert.deepEqual(result.body, { sender_id: adminA.id, recipient_id: ustA.id, body: 'halo' });
});

test('asisten: tanpa kunci, dan jawaban normal', async () => {
  const q = { messages: [{ role: 'user', text: 'cara setoran?' }] };
  assert.equal((await assistantRoute(q, adminA, {})).status, 503);
  const fake = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Buka Input Setoran.' }] } }] }) });
  assert.equal((await assistantRoute(q, adminA, { GEMINI_API_KEY: 'x' }, fake)).body.text, 'Buka Input Setoran.');
});
