// Non-destructive public smoke checks; no test-only failure routes on production.
const assert = require('node:assert/strict');
async function main() {
  const base = new URL(process.argv[2]);
  assert.equal(base.protocol, 'https:', 'Public HTTPS URL required');
  assert(!base.username && !base.password && base.pathname === '/' && !base.search && !base.hash);
  const results = [];
  async function check(path, status, options = {}, validate = () => {}) {
    const r = await fetch(new URL(path, base), { ...options, signal: AbortSignal.timeout(15000) });
    assert.equal(r.status, status, path);
    const data = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
    validate(data); results.push({ path, status, passed: true }); return data;
  }
  await check('/health', 200, {}, d => assert.equal(d.status, 'ready'));
  const courses = await check('/api/courses', 200, {}, d => assert(Array.isArray(d) && d.length));
  await check('/api-docs/', 200);
  await check('/api/openapi.json', 200, {}, d => assert(d.components.securitySchemes.bearerAuth));
  await check('/api/profile', 401);
  await check('/api/profile', 401, { headers: { Authorization: 'Bearer invalid' } });
  await check('/api/courses/999999999', 404);
  await check(`/api/courses/${courses[0].id}/price/USD`, 200, {}, d => assert(d.rate > 0));
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const login = await check('/auth/login', 200, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}) }, d => assert(d.token));
    await check('/api/profile', 200, {headers:{Authorization:`Bearer ${login.token}`}}, d => assert.equal(d.user.role,'admin'));
  }
  console.log(JSON.stringify({url:base.origin, checkedAt:new Date().toISOString(), adminChecked: Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD), results}, null, 2));
}
main().catch(e => { console.error(e.message); process.exitCode=1; });
