import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import * as v from '../_shared/validate.ts';
import { handler, HttpError, json } from '../_shared/http.ts';

Deno.test('email: normalises and rejects invalid', () => {
  assertEquals(v.email({ email: '  Staff1@Example.COM ' }), 'staff1@example.com');
  assertThrows(() => v.email({ email: 'nope' }), HttpError, 'invalid email');
  assertThrows(() => v.email({}), HttpError, 'email is required');
});

Deno.test('password: length and character rules', () => {
  assertEquals(v.password({ password: 'abc12345' }), 'abc12345');
  assertThrows(() => v.password({ password: 'short1' }), HttpError, '8-72');
  assertThrows(() => v.password({ password: 'onlyletters' }), HttpError, 'letters and numbers');
  assertThrows(() => v.password({ password: 12345678 }), HttpError);
});

Deno.test('role / uuid / bool / str', () => {
  assertEquals(v.role({ role: 'staff' }), 'staff');
  assertEquals(v.role({}, 'role', true), undefined);
  assertThrows(() => v.role({ role: 'superuser' }), HttpError, 'admin or staff');
  assertEquals(v.uuid({ id: '3f2b1c9e-8d7a-4b6c-9e5f-1a2b3c4d5e6f' }, 'id'), '3f2b1c9e-8d7a-4b6c-9e5f-1a2b3c4d5e6f');
  assertThrows(() => v.uuid({ id: "1' or 1=1" }, 'id'), HttpError, 'UUID');
  assertThrows(() => v.bool({ x: 'true' }, 'x'), HttpError);
  assertEquals(v.str({ n: '  สมชาย ' }, 'n', { max: 10 }), 'สมชาย');
  assertEquals(v.str({}, 'n', { max: 10, optional: true }), undefined);
  assertThrows(() => v.str({ n: 'x'.repeat(11) }, 'n', { max: 10 }), HttpError, '1-10');
});

Deno.test('handler: preflight, method guard, error mapping', async () => {
  const h = handler((req) => {
    const u = new URL(req.url);
    if (u.pathname === '/boom') throw new Error('secret detail');
    if (u.pathname === '/forbidden') throw new HttpError(403, 'admin only');
    return Promise.resolve(json(req, { ok: true }));
  });
  const opt = await h(new Request('http://x/', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } }));
  assertEquals(opt.status, 200);
  assertEquals(opt.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173');
  await opt.body?.cancel();

  const get = await h(new Request('http://x/', { method: 'GET' }));
  assertEquals(get.status, 405);
  await get.body?.cancel();

  const ok = await h(new Request('http://x/', { method: 'POST' }));
  assertEquals(await ok.json(), { ok: true });

  const f = await h(new Request('http://x/forbidden', { method: 'POST' }));
  assertEquals([f.status, await f.json()], [403, { error: 'admin only' }]);

  const origError = console.error;
  console.error = () => {};
  const b = await h(new Request('http://x/boom', { method: 'POST' }));
  console.error = origError;
  assertEquals([b.status, await b.json()], [500, { error: 'internal error' }], 'internal details are not leaked');
});

Deno.test('cors: unknown origin falls back to first allowed origin', async () => {
  const h = handler((req) => Promise.resolve(json(req, {})));
  const r = await h(new Request('http://x/', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }));
  assertEquals(r.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173');
  await r.body?.cancel();
});
