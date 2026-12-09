const assert = require('node:assert/strict');
const { test, after, before } = require('node:test');
const { randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const jwt = require('jsonwebtoken');
const { DatabaseSync } = require('node:sqlite');
const { openDatabase } = require('../src/db');
const { startFixture } = require('./fixture.cjs');

const credentials = { email: 'tester@example.com', password: 'Test-password-42!' };
const other = { email: 'other@example.com', password: 'Test-password-43!' };
const admin = { email: 'admin@example.com', password: 'Test-admin-123!' };
const course = {
  title: 'Қорғауға арналған курс', slug: 'defense-test', description: 'REST API сынағына арналған курс.',
  teacher_id: 1, category: 'Бағдарламалау', level: 'beginner', price: 15000, duration_hours: 12, status: 'published',
};
let fixture, customerToken, adminToken, otherToken, customer, courseId, enrollment;

async function request(path, { method = 'GET', data, token, expected = 200, base = fixture.url } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data) });
  const text = await response.text();
  assert.equal(response.status, expected, method + ' ' + path + ' ' + (response.status >= 400 ? text : ''));
  const body = text && response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
  return { response, body };
}

async function error(path, expected, code, options = {}) {
  const { body } = await request(path, { ...options, expected });
  assert.equal(body.success, false);
  assert.equal(body.code, code);
  assert.equal(typeof body.message, 'string');
  assert.ok(!/stack|password_hash|private diagnostic|mongodb:\/\//i.test(JSON.stringify(body)));
  return body;
}

before(async () => {
  fixture = await startFixture();
  await fixture.account.seedAdmin({ ...admin, name: 'Әкімші' });
  const old = await fixture.account.seedAdmin({ ...admin, name: 'Басқа атау' });
  assert.equal(old.name, 'Әкімші');
});
after(async () => { await fixture?.close(); });

test('№9.1 Тіркелу → 201, role=admin → customer, SQLite-де bcrypt және профиль', async () => {
  ({ body: { user: customer } } = await request('/api/register', {
    method: 'POST', data: { ...credentials, name: 'Дана Нұр', role: 'admin' }, expected: 201,
  }));
  assert.equal(customer.role, 'customer');
  assert.equal(customer.password_hash, undefined);
  assert.ok(fixture.db.prepare('SELECT password_hash FROM users WHERE id=?').get(customer.id).password_hash.startsWith('$2b$12$'));
  assert.ok(fixture.db.prepare('SELECT 1 FROM student_profiles WHERE student_id=?').get(customer.student_id));
});
test('№9.2 Қате email → 400 және details.email', async () => {
  const body = await error('/auth/register', 400, 'VALIDATION_ERROR', { method: 'POST', data: { ...credentials, email: 'bad-email', name: 'Дана Нұр' } });
  assert.ok(body.details.email);
});
test('№9.3 Дұрыс login → 200, JWT және exp', async () => {
  const { body } = await request('/auth/login', { method: 'POST', data: credentials });
  customerToken = body.token;
  const payload = jwt.verify(customerToken, fixture.secret, { algorithms: ['HS256'], audience: 'qadam-api', issuer: 'qadam-courses' });
  assert.equal(payload.role, 'customer');
  assert.equal(payload.exp - payload.iat, body.expiresIn);
});
test('№9.4 Қате құпиясөз → 401', async () => {
  await error('/api/login', 401, 'INVALID_CREDENTIALS', { method: 'POST', data: { ...credentials, password: 'wrong' } });
});
test('№9.5 Токенсіз профиль → 401', async () => {
  await error('/api/profile', 401, 'TOKEN_REQUIRED');
});
test('№10.6 Customer профилі → 200 және өз ID-і', async () => {
  const { body } = await request('/api/profile', { token: customerToken });
  assert.equal(body.user.id, customer.id);
  assert.equal(body.user.role, 'customer');
  assert.ok(body.profile.joined_at);
});
test('№10.7 Customer курс қосады → 403', async () => {
  await error('/api/courses', 403, 'FORBIDDEN', { method: 'POST', token: customerToken, data: course });
});
test('№10.8 Admin курс қосады → 201, өзгертеді → 200', async () => {
  ({ body: { token: adminToken } } = await request('/api/login', { method: 'POST', data: admin }));
  const { body } = await request('/api/courses', { method: 'POST', token: adminToken, data: course, expected: 201 });
  courseId = body.id;
  assert.ok(Number.isSafeInteger(courseId));
  const updated = { ...course, title: 'Өзгертілген курс' };
  assert.equal((await request('/api/courses/' + courseId, { method: 'PUT', data: updated, token: adminToken })).body.title, updated.title);
});
test('№10.9 Admin жою → 200, GET → 404, SQLite жолы жоқ', async () => {
  assert.equal((await request('/api/courses/' + courseId, { method: 'DELETE', token: adminToken })).body.id, courseId);
  await error('/api/courses/' + courseId, 404, 'NOT_FOUND');
  assert.equal(fixture.db.prepare('SELECT id FROM courses WHERE id=?').get(courseId), undefined);
});
test('№10.10 Жарамсыз JWT → 401', async () => {
  await error('/api/profile', 401, 'INVALID_TOKEN', { token: 'invalid.token.value' });
});
test('Мерзімі өткен қолтаңбалы JWT → 401 TOKEN_EXPIRED', async () => {
  const token = jwt.sign({}, fixture.secret, { expiresIn: -1, subject: String(customer.id), issuer: 'qadam-courses', audience: 'qadam-api' });
  await error('/api/profile', 401, 'TOKEN_EXPIRED', { token });
});
test('Тіркелу бірегейлігі → 409, регистрге тәуелсіз', async () => {
  await error('/auth/register', 409, 'EMAIL_IN_USE', { method: 'POST', data: { ...credentials, email: credentials.email.toUpperCase(), name: 'Дана Нұр' } });
});
test('Екі customer: жазылу, тізім, бөтен оқу/өзгерту/жою/прогресс → 403', async () => {
  await request('/auth/register', { method: 'POST', data: { ...other, name: 'Сәуле Нұр' }, expected: 201 });
  ({ body: { token: otherToken } } = await request('/api/login', { method: 'POST', data: other }));
  ({ body: enrollment } = await request('/api/enrollments', { method: 'POST', data: { course_id: 1 }, token: customerToken, expected: 201 }));
  const path = '/api/enrollments/' + enrollment.id;
  assert.equal((await request('/api/enrollments', { token: customerToken })).body[0].id, enrollment.id);
  assert.deepEqual((await request('/api/enrollments', { token: otherToken })).body, []);
  await error(path + '/summary', 403, 'FORBIDDEN', { token: otherToken });
  await error(path, 403, 'FORBIDDEN', { method: 'PUT', data: { status: 'cancelled' }, token: otherToken });
  await error(path, 403, 'FORBIDDEN', { method: 'DELETE', token: otherToken });
  await error('/api/progress', 403, 'FORBIDDEN', { method: 'POST', data: { enrollment_id: enrollment.id, lesson_id: 1, completed: true }, token: otherToken });
  await error('/api/enrollments', 409, 'DUPLICATE', { method: 'POST', data: { course_id: 1 }, token: customerToken });
  const mark = await request('/api/progress', { method: 'POST', token: customerToken, data: { enrollment_id: enrollment.id, lesson_id: 1, completed: true }, expected: 201 });
  assert.equal(mark.body.completed, true);
  assert.equal((await request(path + '/summary', { token: customerToken })).body.percent, 33);
  assert.equal((await request(path, { method: 'PUT', data: { status: 'cancelled' }, token: customerToken })).body.status, 'cancelled');
  assert.equal((await request(path, { method: 'DELETE', token: customerToken })).body.id, enrollment.id);
});
test('Жабық курс, формат, тип және диапазон → 422/400', async () => {
  await error('/api/enrollments', 422, 'COURSE_NOT_PUBLISHED', { method: 'POST', data: { course_id: 3 }, token: customerToken });
  await error('/api/courses/id', 400, 'INVALID_ID');
  await error('/api/courses', 400, 'VALIDATION_ERROR', { method: 'POST', data: { ...course, price: '15000' }, token: adminToken });
  await error('/api/courses', 400, 'VALIDATION_ERROR', { method: 'POST', data: { ...course, price: -1 }, token: adminToken });
  const malformed = await fetch(fixture.url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).code, 'INVALID_JSON');
});
test('SQLite шектеулері тікелей SQL кезінде де орындалады', () => {
  assert.throws(() => fixture.db.prepare('UPDATE courses SET price=-1 WHERE id=1').run(), /CHECK/);
  assert.throws(() => fixture.db.prepare("UPDATE users SET role='moderator' WHERE id=?").run(customer.id), /CHECK/);
  assert.throws(() => fixture.db.prepare('UPDATE courses SET teacher_id=999999 WHERE id=1').run(), /FOREIGN KEY/);
});
test('500, 503 және жеке FX 429 лимиті, каталог ашық қалады', async () => {
  await error('/api/courses?q=fixture-500', 500, 'INTERNAL_ERROR');
  for (let attempt = 0; attempt < 3; attempt++) await error('/api/courses/1/price/USD', 503, 'FX_UNAVAILABLE');
  await error('/api/courses/1/price/USD', 429, 'RATE_LIMITED');
  assert.ok((await request('/api/courses')).body.length);
});
test('Сыртқы HTTP тест сервисі: жауапты өңдеу, валюта, кэш және таймаут', async t => {
  let calls = 0;
  const upstream = createServer((req, res) => {
    calls++;
    if (req.url.endsWith('EUR')) return;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ base: 'KZT', quote: 'USD', rate: 0.002, date: '2026-12-04' }));
  }).listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  const mock = await startFixture({
    fetchRate: (url, init) => fetch(`http://127.0.0.1:${upstream.address().port}/` + url.split('/').at(-1), init),
    timeoutMs: 150, limits: { price: 8 },
  });
  t.after(async () => {
    await mock.close();
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  });
  const base = mock.url;
  const { body } = await request('/api/courses/1/price/USD', { base });
  assert.equal(body.convertedPrice, 30);
  assert.equal(body.base, 'KZT');
  await request('/api/courses/1/price/USD', { base });
  assert.equal(calls, 1);
  await error('/api/courses/1/price/JPY', 400, 'INVALID_CURRENCY', { base });
  await error('/api/courses/1/price/EUR', 503, 'FX_UNAVAILABLE', { base });
  assert.equal(calls, 2);
});
test('СӨЖ №1: сүзгі, XML, каталог, бағдарлама және Swagger', async () => {
  const { body: filtered } = await request('/api/courses?q=Node.js');
  assert.equal(filtered.length, 1);
  const { body: xml } = await request('/api/courses/export.xml');
  assert.match(xml, /<courses>.*Node\.js/);
  assert.match((await request('/courses/1')).body, /Курс бағдарламасы/);
  assert.match((await request('/api-docs/')).body, /Swagger UI|swagger-ui/);
  const { body } = await request('/api/openapi.json');
  assert.equal(body.paths['/api/courses'].post.security[0].bearerAuth.length, 0);
  assert.deepEqual(body.paths['/api/courses'].get.security, []);
  assert.ok(!body.paths['/api/lab/mysql-sessions']);
});
test('СӨЖ №1 деректері SQLite жаңартылғанда сақталады', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qadam-legacy-'));
  try {
    const filename = join(dir, 'platform.sqlite');
    const legacy = new DatabaseSync(filename);
    legacy.exec(require('node:fs').readFileSync(join(__dirname, '../db/schema.sql'), 'utf8').split('-- Қолданыстағы')[0]);
    legacy.exec("INSERT INTO metadata VALUES('seeded','1'); INSERT INTO teachers VALUES(97,'Бұрынғы ұстаз','legacy@example.com','Деректер'); INSERT INTO courses VALUES(99,'Бұрынғы курс','legacy','Бұрынғы курс сипаттамасы',97,'Категория','beginner',1200,12,'published',CURRENT_TIMESTAMP);");
    legacy.close();
    const upgraded = openDatabase(filename);
    try {
      assert.equal(upgraded.prepare('SELECT title FROM courses WHERE id=99').get().title, 'Бұрынғы курс');
      assert.ok(upgraded.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get());
      assert.equal(upgraded.prepare('SELECT COUNT(*) AS count FROM courses').get().count, 1);
    } finally { upgraded.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('Қатар тіркелген екі сұраныстың біреуі ғана 201 алады', async () => {
  const data = { name: 'Дана Нұр', email: randomUUID() + '@example.com', password: credentials.password };
  const requests = await Promise.all(['/api/register', '/auth/register'].map(path => fetch(fixture.url + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })));
  assert.deepEqual(requests.map(r => r.status).sort(), [201, 409]);
  assert.equal(fixture.db.prepare('SELECT COUNT(*) AS count FROM users WHERE email=?').get(data.email).count, 1);
});
