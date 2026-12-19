import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
for (const k of ['GEMINI_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];

const { handleGuide, basicAnswer } = await import('../guide.js');

const mockRes = () => ({
  code: 200, body: null,
  status(c) { this.code = c; return this; },
  json(x) { this.body = x; return this; },
});

test('without an AI key the guide answers from built-in text', async () => {
  const res = mockRes();
  await handleGuide({ body: { question: 'Is it free?' } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.source, 'basic');
  assert.ok(res.body.answer.includes('30 days'));
});

test('empty questions are refused and long ones are shortened', async () => {
  const empty = mockRes();
  await handleGuide({ body: { question: '   ' } }, empty);
  assert.equal(empty.code, 400);

  process.env.GEMINI_API_KEY = 'test-key';
  const realFetch = globalThis.fetch;
  let sent = '';
  globalThis.fetch = async (url, opts) => {
    sent = JSON.parse(opts.body).contents[0].parts[0].text;
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '**Hello** there.' }] } }] }) };
  };
  try {
    const res = mockRes();
    await handleGuide({ body: { question: 'x'.repeat(2000) } }, res);
    assert.equal(sent.length, 300);
    assert.equal(res.body.source, 'ai');
    assert.equal(res.body.answer, 'Hello there.'); // markdown characters removed for speech
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
  }
});

test('if the AI service fails, the guide falls back instead of showing an error', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 500 });
  try {
    const res = mockRes();
    await handleGuide({ body: { question: 'Tell me about WhatsApp' } }, res);
    assert.equal(res.code, 200);
    assert.equal(res.body.source, 'basic');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.OPENAI_API_KEY;
  }
});

test('built-in answers never promise features that are not built yet', () => {
  assert.ok(basicAnswer('can teachers upload marks?').includes('coming soon'));
  assert.ok(basicAnswer('what about parents').includes('coming soon'));
  assert.ok(basicAnswer('random nonsense').length > 20);
});
