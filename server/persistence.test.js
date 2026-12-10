import assert from 'node:assert/strict';
import test from 'node:test';
import {
  listPersistedSantri,
  listPersistedSetoran,
  listPersistedUjian,
  persistUjian,
} from './persistence.js';

test('persistence reads and writes stay within the requested institution', async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.SUPABASE_URL;
  const previousServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const institutionId = 'institution-a';
  const records = {
    santri: [
      { id: 1, nama: 'Santri A', kelompok: 'A', jenis_kelamin: 'Laki-laki', pembimbing_ref: 'teacher-a', institution_id: institutionId },
      { id: 2, nama: 'Santri B', kelompok: 'B', jenis_kelamin: 'Perempuan', pembimbing_ref: 'teacher-b', institution_id: 'institution-b' },
    ],
    setoran: [
      { id: 'setoran-a', santri_id: 1, santri_nama: 'Santri A', t: '2026-12-01T00:00:00Z', j: 'Ziyadah', juz: 1, h: 1, h_akhir: 1, r: 5, c: '', institution_id: institutionId },
      { id: 'setoran-b', santri_id: 2, santri_nama: 'Santri B', t: '2026-12-01T00:00:00Z', j: 'Ziyadah', juz: 1, h: 1, h_akhir: 1, r: 5, c: '', institution_id: 'institution-b' },
    ],
    ujian: [
      { id: 1, santri_id: 1, t: '2026-12-01', jn: "Tasmi'", juz: 1, kl: 5, tj: 5, st: 'Lulus', criteria_scores: { kelancaran: 5, tajwid: 4 }, institution_id: institutionId },
      { id: 2, santri_id: 2, t: '2026-12-01', jn: "Tasmi'", juz: 1, kl: 5, tj: 5, st: 'Lulus', institution_id: 'institution-b' },
    ],
  };
  const requestedUrls = [];

  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    requestedUrls.push(url);
    const table = url.pathname.split('/').pop();
    if (options.method === 'POST' && table === 'ujian') {
      const body = JSON.parse(options.body);
      assert.equal(body.institution_id, institutionId);
      assert.deepEqual(body.criteria_scores, { kelancaran: 5, tajwid: 4 });
      return {
        ok: true,
        status: 201,
        headers: new Headers(),
        text: async () => JSON.stringify([{ ...body, id: 3 }]),
      };
    }

    assert.equal(url.searchParams.get('institution_id'), `eq.${institutionId}`);
    const data = records[table].filter((row) => row.institution_id === institutionId);
    return {
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify(data),
    };
  };

  try {
    const [santri, setoran, ujian] = await Promise.all([
      listPersistedSantri(institutionId),
      listPersistedSetoran(institutionId),
      listPersistedUjian(institutionId),
    ]);
    assert.deepEqual(santri.map((row) => row.id), [1]);
    assert.deepEqual(setoran.map((row) => row.id), ['setoran-a']);
    assert.deepEqual(ujian.map((row) => row.id), [1]);
    assert.equal(requestedUrls.length, 3);

    const created = await persistUjian({
      s: 1, t: '2026-12-02', jn: "Tasmi'", juz: 1, kl: 5, tj: 5, st: 'Lulus',
      criteria_scores: { kelancaran: 5, tajwid: 4 },
    }, institutionId);
    assert.equal(created.id, 3);
    assert.equal(created.s, 1);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousServiceKey;
  }
});
