const { schemas } = require('./service');
const { labResources } = require('./lab');
const { currencies } = require('./integration');

const examples = {
  courses: { title: 'Express практикасы', slug: 'express-practice', description: 'Express арқылы REST API құру практикасы.', teacher_id: 1, category: 'Бағдарламалау', level: 'beginner', price: 15000, duration_hours: 24, status: 'published' },
  teachers: { name: 'Айдана Серік', email: 'aidana@example.com', specialty: 'Веб бағдарламалау' },
  students: { name: 'Әли Нұрлан', email: 'ali@example.com' },
  lessons: { course_id: 1, title: 'HTTP негіздері', content: 'Сұраныс және жауап.', position: 1, duration_minutes: 30 },
  enrollments: { student_id: 1, course_id: 1, status: 'active' },
  progress: { enrollment_id: 1, lesson_id: 1, completed: true },
  'native-notes': { title: 'Сабақ жоспары', text: 'Express бойынша жаңа жоспар.' },
  'mongoose-reviews': { title: 'Курс пікірі', text: 'Сабақтар түсінікті болды.' },
  'mysql-sessions': { title: 'Express шеберханасы', seats: 20 },
  'sequelize-courses': { title: 'REST API негіздері', slug: 'rest-api' },
};
const names = {
  courses: 'Курстар', teachers: 'Оқытушылар', students: 'Студенттер',
  lessons: 'Сабақтар', enrollments: 'Жазылулар', progress: 'Прогресс',
  'native-notes': 'MongoDB жазбалары', 'mongoose-reviews': 'Mongoose пікірлері',
  'mysql-sessions': 'MySQL шеберханалары', 'sequelize-courses': 'Sequelize курстары',
};
const descriptions = {
  200: 'Сұраныс орындалды', 201: 'Жазба құрылды', 204: 'Жазба жойылды',
  400: 'Пішім, тип немесе параметр қате', 401: 'Құпиясөз немесе токен жарамсыз',
  403: 'Рөл немесе жазба иесі сәйкес емес', 404: 'Жазба табылмады',
  409: 'Қайталанған мән немесе байланысқан жазбалар', 413: 'Сұраныс тым ірі',
  415: 'application/json қажет', 422: 'Бизнес ережесі операцияға жол бермеді',
  429: 'Сұраныс лимиті асты', 500: 'Күтпеген ішкі қате', 503: 'Қызмет уақытша қолжетімсіз',
};
const failureCodes = { 400:'VALIDATION_ERROR', 401:'TOKEN_REQUIRED', 403:'FORBIDDEN', 404:'NOT_FOUND', 409:'DUPLICATE', 413:'BODY_TOO_LARGE', 415:'JSON_REQUIRED', 422:'COURSE_NOT_PUBLISHED', 429:'RATE_LIMITED', 500:'INTERNAL_ERROR', 503:'FX_UNAVAILABLE' };
const account = { id: 7, name: 'Дана Нұр', email: 'dana@example.com', role: 'customer', student_id: 5 };
const integerId = { type: 'integer', minimum: 1 };
const mongoId = { type: 'string', pattern: '^[0-9a-fA-F]{24}$', example: '650000000000000000000001' };
const anyObject = { type: 'object' };
const tokenSecurity = [{ bearerAuth: [] }];
const content = (schema, example) => ({ 'application/json': { schema, example } });
const body = (schema, example) => ({ required: true, content: content(schema, example) });
const parameter = (name, where, schema, description) => ({ name, in: where, required: where === 'path', schema, description });

function ruleSchema([type, a, b, ...other]) {
  return ({
    text: () => ({ type: 'string', minLength: a, maxLength: b }),
    int: () => ({ type: 'integer', minimum: a, maximum: b }),
    id: () => integerId, email: () => ({ type: 'string', format: 'email', maxLength: 254 }),
    slug: () => ({ type: 'string', maxLength: 100, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' }),
    enum: () => ({ type: 'string', enum: [a, b, ...other] }), bool: () => ({ type: 'boolean' }),
  })[type]();
}
function objectSchema(fields, required = Object.keys(fields)) {
  return { type: 'object', properties: Object.fromEntries(Object.entries(fields).map(([name, rule]) => [name, ruleSchema(rule)])), required, additionalProperties: false };
}
function response(status, schema, example) {
  return { description: descriptions[status], ...(status !== 204 && { content: content(schema, example) }) };
}
function operation(tag, summary, access, status, example, options = {}) {
  const { shape = anyObject, parameters, requestBody, errors = [], errorOverrides = {} } = options;
  const responses = { [status]: response(status, shape, example) };
  const codes = [...new Set([...errors, ...(access !== 'Ашық' ? [401] : []), ...(access.includes('Admin') || access.includes('иесі') ? [403] : []), ...(requestBody ? [400, 413, 415] : []), 500])];
  for (const error of codes) {
    responses[error] = response(error, { $ref: '#/components/schemas/Error' }, {
      success: false, code: errorOverrides[error] || failureCodes[error], message: descriptions[error],
      ...(error === 400 && requestBody && { details: { email: 'Өріс пішімін тексеріңіз.' } }),
    });
  }
  return {
    tags: [tag], summary, description: `Қолжетімділік — ${access}.`, security: access === 'Ашық' ? [] : tokenSecurity,
    ...(parameters?.length && { parameters }), ...(requestBody && { requestBody }), responses,
  };
}

function openapi(labEnabled = true) {
  const paths = {};
  const add = (url, method, value) => { (paths[url] ??= {})[method] = value; };
  const protectedAccess = 'Тіркелген пайдаланушы';
  const personal = 'Admin немесе жазбаның иесі';
  const password = { type: 'string', minLength: 8, description: 'Ең көбі 72 UTF-8 байт.', writeOnly: true };
  const email = { type: 'string', format: 'email', maxLength: 254 };
  const loginExample = { email: account.email, password: '<құпиясөз>' };
  const authData = { type: 'object', required: ['email', 'password'], properties: { email, password } };
  for (const prefix of ['/api', '/auth']) {
    add(prefix + '/register', 'post', operation('Тіркелгі', 'Тіркелу', 'Ашық', 201, { success: true, user: account }, {
      requestBody: body({ ...authData, required: [...authData.required, 'name'], properties: {
        ...authData.properties, name: { type: 'string', minLength: 2, maxLength: 100 },
        role: { type: 'string', enum: ['customer', 'admin'], description: 'Ашық тіркелуде сервер customer тағайындайды.' },
      } }, { name: account.name, ...loginExample, role: 'customer' }), errors: [409, 429], errorOverrides: { 409: 'EMAIL_IN_USE' },
    }));
    add(prefix + '/login', 'post', operation('Тіркелгі', 'JWT алу', 'Ашық', 200, {
      success: true, token: '<JWT>', expiresIn: 3600, user: account,
    }, { requestBody: body({ ...authData, properties: { email, password: { ...password, minLength: 1 } } }, loginExample), errors: [401, 429], errorOverrides: { 401: 'INVALID_CREDENTIALS' } }));
  }
  add('/api/profile', 'get', operation('Тіркелгі', 'Өз профилін оқу', protectedAccess, 200, {
    success: true, user: account, profile: { bio: '', joined_at: '2026-12-04 12:00:00' },
  }));
  add('/health', 'get', operation('Қызмет', 'Қызмет пен дерекқорлардың дайындығы', 'Ашық', 200, { success: true, status: 'ready' }, {
    errors: [503], errorOverrides: { 503: 'DATABASE_UNAVAILABLE' },
  }));
  add('/api/openapi.json', 'get', operation('Қызмет', 'OpenAPI құжатын оқу', 'Ашық', 200, { openapi: '3.0.3', info: { title: 'Qadam Courses', version: '2.0.0' }, paths: {} }));

  function crud(prefix, resource, schema, read, write) {
    const base = prefix + resource;
    const item = base + '/{id}';
    const tag = names[resource];
    const isMongo = ['native-notes','mongoose-reviews'].includes(resource);
    const idSchema = isMongo ? mongoId : integerId;
    const id = isMongo ? mongoId.example : 12;
    const idField = isMongo ? '_id' : 'id';
    const output = { [idField]: id, ...examples[resource] };
    const collectionParameters = Object.keys(schema).filter(name => name.endsWith('_id') && name !== 'lesson_id')
      .map(name => parameter(name, 'query', integerId, 'Байланысқан жазбаның ID-і.'));
    if (resource === 'courses') {
      for (const field of ['q', 'category', 'level', 'status']) {
        collectionParameters.push(parameter(field, 'query', { type: 'string' }, 'Каталогты сүзу.'));
      }
    }
    const itemParameters = [parameter('id', 'path', idSchema, 'Жазба идентификаторы.')];
    const input = body(objectSchema(schema), examples[resource]);
    const create = resource === 'enrollments' ? {
      ...input, description: 'Customer үшін course_id жеткілікті. Admin үш өрісті жібереді.',
      content: content(objectSchema(schema, ['course_id']), { course_id: 1 }),
    } : input;
    const update = resource === 'enrollments' ? {
      ...input, description: 'Customer тек күйін өзгертеді. Admin барлық өрісті жібереді.',
      content: content(objectSchema(schema, ['status']), { status: 'cancelled' }),
    } : input;
    add(base, 'get', operation(tag, 'Тізімді оқу', read, 200, [output], {
      parameters: collectionParameters, shape: { type: 'array', items: anyObject }, errors: collectionParameters.length ? [400] : [],
    }));
    add(base, 'post', operation(tag, 'Жазба қосу', write, 201, output, {
      requestBody: create, errors: [409, ...(['enrollments','progress'].includes(resource) ? [404, 422] : [])],
    }));
    add(item, 'get', operation(tag, 'ID бойынша оқу', read, 200, output, { parameters: itemParameters, errors: [400, 404] }));
    add(item, 'put', operation(tag, 'Жазбаны өңдеу', write, 200, output, {
      parameters: itemParameters, requestBody: update, errors: [404, 409, ...(['enrollments','progress'].includes(resource) ? [422] : [])],
    }));
    const lab = prefix === '/api/lab/';
    add(item, 'delete', operation(tag, 'Жазбаны жою', write, lab ? 204 : 200, { id, message: 'Ресурс өшірілді' }, {
      parameters: itemParameters, errors: lab ? [400, 404] : [400, 404, 409],
    }));
  }

  for (const [resource, fields] of Object.entries(schemas)) {
    const profileAccess = ['enrollments','progress'].includes(resource) ? personal : 'Admin';
    const read = ['courses','teachers','lessons'].includes(resource) ? 'Ашық' : profileAccess;
    crud('/api/', resource, fields, read, profileAccess);
  }
  add('/api/enrollments/{id}/summary', 'get', operation('Прогресс', 'Аяқталған сабақтарды санау', personal, 200, {
    enrollment: { id: 1, ...examples.enrollments }, total_lessons: 3, completed_lessons: 1, percent: 33,
  }, { parameters: [parameter('id','path',integerId,'Жазылу ID-і.')], errors: [400, 404] }));
  const xml = operation('Курстар', 'Каталогты XML форматында жүктеу', 'Ашық', 200, null, {
    parameters: paths['/api/courses'].get.parameters, errors: [400],
  });
  xml.responses[200].content = { 'application/xml': { schema: { type: 'string' }, example: '<courses><course><id>1</id><title>Node.js және REST API</title></course></courses>' } };
  add('/api/courses/export.xml', 'get', xml);
  add('/api/courses/{id}/price/{currency}', 'get', operation('Сыртқы интеграция', 'KZT бағасын валютаға түрлендіру', 'Ашық', 200, {
    courseId: 1, base: 'KZT', currency: 'USD', priceKzt: 15000, convertedPrice: 32.78, rate: 0.0021852, date: '2026-12-04', provider: 'Frankfurter',
  }, { parameters: [parameter('id','path',integerId,'Курс ID-і.'), parameter('currency','path',{ type: 'string', enum: currencies },'Мақсатты валюта.')], errors: [400,404,429,503] }));
  if (labEnabled) {
    for (const [resource, fields] of Object.entries(labResources)) crud('/api/lab/', resource, fields, 'Admin', 'Admin');
    add('/api/lab/sequelize/associations', 'get', operation('Sequelize курстары', 'User–Profile, Course–Lesson және User–Course байланыстарын оқу', 'Admin', 200, {
      users: [{ id: 1, name: 'Әли', email: 'ali@orm.example', profile: { id: 1, user_id: 1, bio: 'Express үйреніп жүрмін.' }, courses: [{ id: 1, ...examples['sequelize-courses'] }, { id: 2, title: 'SQL негіздері', slug: 'orm-sql' }] }],
      courses: [{ id: 1, ...examples['sequelize-courses'], lessons: [{ id: 1, title: 'HTTP әдістері', course_id: 1 }], students: [{ id: 1, name: 'Әли', email: 'ali@orm.example' }] }],
    }));
  }
  return {
    openapi: '3.0.3',
    info: { title: 'Qadam Courses', version: '2.0.0', description: 'Курс платформасы және №7–10 зертханалық жұмыстар. JWT енгізу үшін Authorize батырмасын қолданыңыз.' },
    servers: [{ url: '/' }],
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: { Error: { type: 'object', required: ['success','code','message'], properties: {
        success: { type: 'boolean', enum: [false] }, code: { type: 'string' }, message: { type: 'string' },
        details: { type: 'object', additionalProperties: { type: 'string' } },
      } } },
    },
  };
}

module.exports = { openapi };
