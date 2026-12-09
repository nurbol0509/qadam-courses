const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const folder = (name, description) => ({ name, description, item: [] });
const lab9 = folder('№9 · Аутентификация', 'Ретін сақтаңыз. Бірінші сұраныс әр іске қосуға жаңа email жасайды.');
const lab10 = folder('№10 · Авторизация', 'JWT, admin CRUD, екі customer және жазылу иесі. Соңғы жою осы тест жасаған курсқа тәуелді.');
const lab7 = folder('№7 · Дерекқорлар', 'Admin токені керек. DataGrip үшін әр технологияның 201 және PUT сұраныстарынан соң тоқтаңыз.');
const lab8 = folder('№8 · Валидация және қателер', '400–422 негізгі сервиске, 500/503/429 оқшауланған тест серверіне жіберіледі.');
const sozh = folder('СӨЖ №2 · Интеграция және Swagger', 'Frankfurter-дің нақты жауабы және құжаттама.');
const list = [lab9, lab10, lab7, lab8, sozh];
const runSetup = [
  "const suffix = pm.variables.replaceIn('{{$guid}}');",
  "pm.environment.set('customerEmail', 'qadam-' + suffix + '@example.com');",
  "pm.environment.set('otherEmail', 'qadam-other-' + suffix + '@example.com');",
  "pm.environment.set('testSuffix', suffix);",
  "pm.environment.set('customerPassword', 'Qadam-test-' + suffix);",
];
const post = (role, data, expected, fields, code) => ({ role, data, expected, fields, code });
const customerData = { name: 'Сынақ тыңдаушысы', email: '{{customerEmail}}', password: '{{customerPassword}}', role: 'admin' };
const course = {
  title: 'Қорғау курсы', slug: 'postman-{{testSuffix}}', description: 'API тексерісіне арналған жеке курс.',
  teacher_id: 1, category: 'Бағдарламалау', level: 'beginner', price: 15000, duration_hours: 12, status: 'published',
};
const errorCodes = { 400: 'VALIDATION_ERROR', 401: 'TOKEN_REQUIRED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'EMAIL_IN_USE', 422: 'COURSE_NOT_PUBLISHED', 429: 'RATE_LIMITED', 500: 'INTERNAL_ERROR', 503: 'FX_UNAVAILABLE' };

function add(group, name, method, route, options = {}) {
  const { role, data, expected = 200, fields = [], code, pre, fixture, format = 'json', save } = options;
  const base = fixture ? '{{fixtureUrl}}' : '{{baseUrl}}';
  const [pathname, query] = route.split('?');
  const url = { raw: base + route, host: [base], path: pathname.split('/').filter(Boolean) };
  if (query) url.query = [...new URLSearchParams(query)].map(([key, value]) => ({ key, value }));
  const request = { method, header: [], url, description: `Күтілетін статус — ${expected}.` };
  if (role) request.auth = { type: 'bearer', bearer: [{ key: 'token', value: role.startsWith('{{') ? role : '{{' + role + 'Token}}', type: 'string' }] };
  if (data) {
    request.header.push({ key: 'Content-Type', value: 'application/json' });
    // Raw strings can retain numeric template variables without quoting IDs.
    request.body = { mode: 'raw', raw: typeof data === 'string' ? data : JSON.stringify(data, null, 2), options: { raw: { language: 'json' } } };
  }
  const lines = [`pm.test("HTTP ${expected}", () => pm.response.to.have.status(${expected}));`];
  if (expected >= 400) {
    lines.push('const j = pm.response.json();', `pm.test("Қате форматы", () => {
  pm.expect(j.success).to.eql(false);
  pm.expect(j.code).to.eql("${code || errorCodes[expected]}");
  pm.expect(j.message).to.be.a("string");
  pm.expect(j).to.not.have.property("stack");
});`);
  } else if (expected === 204) {
    lines.push('pm.test("Дене бос", () => pm.expect(pm.response.text()).to.eql(""));');
  } else if (format === 'html' || format === 'xml') {
    lines.push(`pm.test("Құжат қайтарылды", () => pm.expect(pm.response.text()).to.include(${JSON.stringify(fields[0])}));`);
  } else {
    lines.push('const j = pm.response.json();');
  }
  if (format === 'json' && fields.length) lines.push('pm.test("Жауап өрістері", () => {', ...fields.map(line => '  ' + line), '});');
  if (save) lines.push(`if (pm.response.code === ${expected}) pm.environment.set("${save[0]}", ${save[1]});`);
  const event = [{ listen: 'test', script: { type: 'text/javascript', exec: lines } }];
  if (pre) event.unshift({ listen: 'prerequest', script: { type: 'text/javascript', exec: pre } });
  group.item.push({ name, request, event });
}

add(lab9, '01 · Тіркелу және role=admin → customer', 'POST', '/api/register', {
  ...post(null, customerData, 201, ['pm.expect(j.user.role).to.eql("customer");', 'pm.expect(j.user).to.not.have.property("password_hash");']), pre: runSetup,
});
add(lab9, '02 · Қате email', 'POST', '/auth/register', post(null, { ...customerData, email: 'invalid-email' }, 400, ['pm.expect(j.details).to.have.property("email");']));
add(lab9, '03 · Customer кіреді және JWT алады', 'POST', '/auth/login', {
  ...post(null, { email: '{{customerEmail}}', password: '{{customerPassword}}' }, 200, ['pm.expect(j.token.split(".")).to.have.lengthOf(3);', 'pm.expect(j.expiresIn).to.be.above(0);']),
  save: ['customerToken', 'j.token'],
});
add(lab9, '04 · Қате құпиясөз', 'POST', '/api/login', post(null, { email: '{{customerEmail}}', password: 'wrong-password' }, 401, [], 'INVALID_CREDENTIALS'));
add(lab9, '05 · Токенсіз профиль', 'GET', '/api/profile', { expected: 401 });
add(lab9, 'Admin кіреді', 'POST', '/api/login', {
  ...post(null, { email: '{{adminEmail}}', password: '{{adminPassword}}' }, 200, ['pm.expect(j.user.role).to.eql("admin");']),
  save: ['adminToken', 'j.token'],
});

add(lab10, '06 · Customer профилі', 'GET', '/api/profile', { role: 'customer', fields: ['pm.expect(j.user.email).to.eql(pm.environment.get("customerEmail"));'] });
add(lab10, '07 · Customer курс қоса алмайды', 'POST', '/api/courses', post('customer', course, 403));
add(lab10, '08 · Admin жеке курс қосады', 'POST', '/api/courses', {
  ...post('admin', course, 201, ['pm.expect(j.id).to.be.a("number");', 'pm.expect(j.status).to.eql("published");']), save: ['courseId', 'j.id'],
});
add(lab10, 'Admin курсты өңдейді', 'PUT', '/api/courses/{{courseId}}', post('admin', { ...course, title: 'Өңделген қорғау курсы' }, 200, ['pm.expect(j.title).to.eql("Өңделген қорғау курсы");']));
add(lab10, 'Екінші customer тіркеледі', 'POST', '/auth/register', post(null, { ...customerData, email: '{{otherEmail}}', role: 'customer' }, 201, ['pm.expect(j.user.role).to.eql("customer");']));
add(lab10, 'Екінші customer кіреді', 'POST', '/api/login', {
  ...post(null, { email: '{{otherEmail}}', password: '{{customerPassword}}' }, 200, ['pm.expect(j.user.role).to.eql("customer");']), save: ['otherToken', 'j.token'],
});
add(lab10, 'Бірінші customer курсқа жазылады', 'POST', '/api/enrollments', {
  ...post('customer', '{"course_id": {{courseId}}}', 201, ['pm.expect(j.status).to.eql("active");']), save: ['enrollmentId', 'j.id'],
});
add(lab10, 'Өз жазылуларын оқу', 'GET', '/api/enrollments', { role: 'customer', fields: ['pm.expect(j.some(row => row.id === Number(pm.environment.get("enrollmentId")))).to.eql(true);'] });
add(lab10, 'Бөтен жазылуды өзгерту', 'PUT', '/api/enrollments/{{enrollmentId}}', post('other', { status: 'cancelled' }, 403));
add(lab10, 'Бөтен жазылуды жою', 'DELETE', '/api/enrollments/{{enrollmentId}}', { role: 'other', expected: 403 });
add(lab10, 'Өз жазылуынан бас тарту', 'PUT', '/api/enrollments/{{enrollmentId}}', post('customer', { status: 'cancelled' }, 200, ['pm.expect(j.status).to.eql("cancelled");']));
add(lab10, 'Тест жазылуын жою', 'DELETE', '/api/enrollments/{{enrollmentId}}', { role: 'customer', fields: ['pm.expect(j.id).to.eql(Number(pm.environment.get("enrollmentId")));'] });
add(lab10, '09 · Admin жеке курсты жояды', 'DELETE', '/api/courses/{{courseId}}', { role: 'admin', fields: ['pm.expect(j.id).to.eql(Number(pm.environment.get("courseId")));'] });
add(lab10, 'Жойылған сол ID → 404', 'GET', '/api/courses/{{courseId}}', { expected: 404 });
add(lab10, '10 · Жарамсыз JWT', 'GET', '/api/profile', { role: '{{invalidToken}}', expected: 401, code: 'INVALID_TOKEN', pre: ["pm.variables.set('invalidToken', 'invalid.token.value');"] });

const lab = [
  ['Native MongoDB', 'native-notes', 'nativeId', { title: 'Тест жоспары', text: 'MongoDB native жазбасы.' }, '_id'],
  ['Mongoose', 'mongoose-reviews', 'reviewId', { title: 'Тест пікірі', text: 'Mongoose арқылы курс пікірі.' }, '_id'],
  ['mysql2 pool', 'mysql-sessions', 'sessionId', { title: 'Тест шеберханасы', seats: 20 }, 'id'],
  ['Sequelize', 'sequelize-courses', 'ormCourseId', { title: 'Тест ORM курсы', slug: 'orm-{{testSuffix}}' }, 'id'],
];
for (const [label, endpoint, variable, data, id] of lab) {
  const base = '/api/lab/' + endpoint;
  const item = base + '/{{' + variable + '}}';
  const update = { ...data, title: 'Жаңартылды · ' + label, ...(data.seats && { seats: 28 }) };
  add(lab7, label + ' · қосу', 'POST', base, { ...post('admin', data, 201, [`pm.expect(j).to.have.property("${id}");`]), save: [variable, 'j.' + id] });
  add(lab7, label + ' · оқу', 'GET', item, { role: 'admin', fields: [`pm.expect(j.title).to.eql(${JSON.stringify(data.title)});`] });
  add(lab7, label + ' · өңдеу', 'PUT', item, post('admin', update, 200, [`pm.expect(j.title).to.eql(${JSON.stringify(update.title)});`]));
  add(lab7, label + ' · жою', 'DELETE', item, { role: 'admin', expected: 204 });
  add(lab7, label + ' · жойылған жазбаны оқу', 'GET', item, { role: 'admin', expected: 404 });
}
add(lab7, 'Sequelize · үш байланыс', 'GET', '/api/lab/sequelize/associations', { role: 'admin', fields: [
  'pm.expect(j.users.find(u => u.email === "ali@orm.example").profile).to.be.an("object");',
  'pm.expect(j.users.find(u => u.email === "ali@orm.example").courses.length).to.be.at.least(2);',
  'pm.expect(j.courses.find(c => c.slug === "orm-rest").lessons.length).to.be.at.least(2);',
  'pm.expect(j.courses.find(c => c.slug === "orm-rest").students.length).to.be.at.least(2);',
] });

add(lab8, '400 · Қате email', 'POST', '/api/register', post(null, { ...customerData, email: 'invalid-email' }, 400, ['pm.expect(j.details.email).to.be.a("string");']));
add(lab8, '401 · Токенсіз', 'GET', '/api/profile', { expected: 401 });
add(lab8, '403 · Customer курс қосады', 'POST', '/api/courses', post('customer', course, 403));
add(lab8, '404 · Жойылған курс', 'GET', '/api/courses/{{courseId}}', { expected: 404 });
add(lab8, '409 · Email қайталанды', 'POST', '/auth/register', post(null, customerData, 409));
add(lab8, '422 · Жабық курсқа жазылу', 'POST', '/api/enrollments', post('customer', { course_id: 3 }, 422));
add(lab8, '500 · Оқшауланған ішкі ақау', 'GET', '/api/courses?q=fixture-500', { fixture: true, expected: 500 });
for (let i = 1; i <= 3; i++) add(lab8, `503 · Сыртқы сервис имитациясы ${i}/3`, 'GET', '/api/courses/1/price/USD', { fixture: true, expected: 503 });
add(lab8, '429 · Төртінші FX сұранысы', 'GET', '/api/courses/1/price/USD', { fixture: true, expected: 429, fields: ['pm.expect(pm.response.headers.get("Retry-After")).to.be.a("string");'] });
add(lab8, '200 · Лимит каталогқа әсер етпейді', 'GET', '/api/courses', { fixture: true, fields: ['pm.expect(j).to.be.an("array").that.is.not.empty;'] });

add(sozh, 'Каталог JSON', 'GET', '/api/courses', { fields: ['pm.expect(j).to.be.an("array").that.is.not.empty;'] });
add(sozh, 'Каталог XML', 'GET', '/api/courses/export.xml', { format: 'xml', fields: ['<courses>'] });
add(sozh, 'Frankfurter · нақты KZT → USD', 'GET', '/api/courses/1/price/USD', { fields: [
  'pm.expect(j.base).to.eql("KZT");', 'pm.expect(j.currency).to.eql("USD");',
  'pm.expect(j.rate).to.be.above(0);', 'pm.expect(j.provider).to.eql("Frankfurter");',
  'pm.expect(j.convertedPrice).to.eql(Math.round(j.priceKzt * j.rate * 100) / 100);',
] });
add(sozh, 'Swagger UI', 'GET', '/api-docs/', { format: 'html', fields: ['swagger-ui'] });
add(sozh, 'OpenAPI және Bearer схемасы', 'GET', '/api/openapi.json', { fields: ['pm.expect(j.components.securitySchemes.bearerAuth.scheme).to.eql("bearer");'] });

const output = (...args) => join(__dirname, '../postman', ...args);
writeFileSync(output('Qadam.postman_collection.json'), JSON.stringify({
  info: { name: 'Qadam Courses · №7–10 және СӨЖ №2', description: 'Алдымен №9, одан кейін №10, №7, №8 және СӨЖ №2 папкаларын ретімен іске қосыңыз.', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  item: list,
}, null, 2) + '\n');
const keys = {
  baseUrl: 'http://127.0.0.1:3000', fixtureUrl: 'http://127.0.0.1:3011', adminEmail: 'admin@qadam.test',
  adminPassword: '', customerPassword: '', customerEmail: '', otherEmail: '', testSuffix: '',
  customerToken: '', adminToken: '', otherToken: '', invalidToken: '', courseId: '', enrollmentId: '',
  nativeId: '', reviewId: '', sessionId: '', ormCourseId: '',
};
writeFileSync(output('Qadam.local.postman_environment.json'), JSON.stringify({
  name: 'Qadam · Docker Compose', values: Object.entries(keys).map(([key, value]) => ({
    key, value, enabled: true, type: /Password$|Token$/.test(key) ? 'secret' : 'default',
  })), _postman_variable_scope: 'environment',
}, null, 2) + '\n');
