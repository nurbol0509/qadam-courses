const express = require('express');
const path = require('node:path');
const swaggerUi = require('swagger-ui-express');
const { openDatabase } = require('./db');
const { createService, schemas } = require('./service');
const { auth } = require('./auth');
const { exchange } = require('./integration');
const { fail, errorHandler, jsonOnly } = require('./errors');
const { loadConfig } = require('./config');
const { api, limiter } = require('../routes/api');

function createApp(config = loadConfig(), options = {}) {
  const db = openDatabase(config.filename);
  let account;
  try {
    account = auth(db, config.secret, config.expiresIn);
  } catch (error) {
    db.close();
    throw error;
  }
  const service = options.service ? options.service(createService(db)) : createService(db);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy ?? 0);
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '../views'));
  app.locals.levels = { beginner: 'Бастапқы', intermediate: 'Орта', advanced: 'Жоғары' };
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
    });
    if (req.get('Authorization') || req.path.startsWith('/auth/')) res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use('/assets', express.static(path.join(__dirname, '../public')));

  const authLimit = limiter(options.limits?.auth ?? 30, 60_000);
  app.post(['/api/register', '/auth/register'], authLimit, jsonOnly, account.register);
  app.post(['/api/login', '/auth/login'], authLimit, jsonOnly, account.login);
  app.get('/health', async (req, res) => {
    try {
      db.prepare('SELECT 1').get();
      await options.lab?.ping();
    } catch {
      fail(503, 'DATABASE_UNAVAILABLE', 'Дерекқор уақытша қолжетімсіз.');
    }
    res.json({ success: true, status: 'ready' });
  });
  const spec = require('./openapi').openapi(Boolean(options.lab));
  app.get('/api/openapi.json', (req, res) => res.json(spec));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec, {
    customSiteTitle: 'Qadam Courses · OpenAPI',
    swaggerOptions: { persistAuthorization: false },
  }));
  app.use('/api', api({
    service, account, convert: exchange(options.fetchRate, options.timeoutMs), lab: options.lab, limits: options.limits,
  }));

  app.get('/', (req, res) => res.render('home', {
    title: 'Курс каталогы',
    courses: service.list('courses', req.query),
    teachers: service.list('teachers'),
    q: typeof req.query.q === 'string' ? req.query.q : '',
    counts: {
      courses: service.list('courses').length, students: service.list('students').length,
      enrollments: service.list('enrollments').length,
    },
  }));
  app.get('/courses/:id', (req, res) => {
    const course = service.get('courses', req.params.id);
    res.render('course', {
      title: course.title, course, teacher: service.get('teachers', course.teacher_id),
      lessons: service.list('lessons', { course_id: String(course.id) }).sort((a, b) => a.position - b.position),
    });
  });
  app.get('/learning', (req, res) => res.render('learning', { title: 'Оқу прогресі' }));
  app.get('/manage', (req, res) => res.render('manage', { title: 'Ресурстарды басқару', schemas }));
  app.get('/account', (req, res) => res.render('account', { title: 'Жеке кабинет' }));
  app.use((req, res) => fail(404, 'NOT_FOUND', 'Ресурс табылмады.'));
  app.use(errorHandler);
  return { app, db, service, account };
}

module.exports = { createApp };
