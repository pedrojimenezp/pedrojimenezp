// Run with: node --test worker/contact-form.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';

const source = readFileSync(new URL('./contact-form.js', import.meta.url), 'utf8');
const { default: worker } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const HUMAN = { success: true, action: 'contact', hostname: 'www.pedrojimenezp.com' };

async function submit({ fields = {}, origin = 'https://www.pedrojimenezp.com', method = 'POST', check = HUMAN, send, length } = {}) {
  const sent = [];
  globalThis.fetch = async () => Response.json(check);
  const body = new URLSearchParams({
    email: 'ana@example.com', message: 'Hola\nPedro', 'cf-turnstile-response': 'token', ...fields,
  }).toString();
  const request = new Request('https://forms.pedrojimenezp.com/', {
    method,
    headers: {
      Origin: origin,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(length !== null && { 'Content-Length': String(length ?? body.length) }),
    },
    ...(method === 'POST' && { body }),
  });
  const env = { TURNSTILE_SECRET: 'secret', EMAIL: { send: send ?? (async (mail) => { sent.push(mail); }) } };
  const response = await worker.fetch(request, env);
  return { status: response.status, body: await response.json(), headers: response.headers, sent };
}

test('sends the message with the visitor as the reply address', async () => {
  const { status, headers, sent } = await submit();
  assert.equal(status, 200);
  assert.equal(headers.get('Access-Control-Allow-Origin'), 'https://www.pedrojimenezp.com');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'pedroj.jimenezp@gmail.com');
  assert.equal(sent[0].from.email, 'contact@pedrojimenezp.com');
  assert.equal(sent[0].replyTo, 'ana@example.com');
  assert.match(sent[0].text, /^Hola\r?\nPedro/);
});

const rejected = [
  ['another website', { origin: 'https://example.com' }, 403],
  ['a GET', { method: 'GET' }, 405],
  ['a huge body', { length: 1_000_000 }, 413],
  ['a body of unknown size', { length: null }, 413],
  ['a bad email', { fields: { email: 'nope' } }, 400],
  ['a header injection', { fields: { email: 'a@b.co\r\nBcc: c@d.co' } }, 400],
  ['two addresses', { fields: { email: 'a@b.co,c@d.co' } }, 400],
  ['an empty message', { fields: { message: '  ' } }, 400],
  ['a very long message', { fields: { message: 'x'.repeat(10_001) } }, 400],
  ['a missing check', { fields: { 'cf-turnstile-response': '' } }, 403],
  ['a failed check', { check: { success: false } }, 403],
  ['a check from another site', { check: { ...HUMAN, hostname: 'example.com' } }, 403],
  ['a check for another action', { check: { ...HUMAN, action: 'login' } }, 403],
];
for (const [name, options, expected] of rejected) {
  test(`rejects ${name}`, async () => {
    const { status, sent } = await submit(options);
    assert.equal(status, expected);
    assert.equal(sent.length, 0);
  });
}

test('reports a failed send', async () => {
  const { status, body } = await submit({ send: async () => { throw new Error('down'); } });
  assert.equal(status, 502);
  assert.equal(body.error, 'send_failed');
});
