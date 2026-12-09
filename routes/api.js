const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { schemas } = require('../src/service');
const { fail, jsonOnly } = require('../src/errors');
const { requireRole } = require('../src/auth');

const escapeXml = value => String(value).replace(/[<>&"']/g, ch => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
}[ch]));

function limiter(limit, windowMs) {
  return rateLimit({
    limit, windowMs, standardHeaders: 'draft-7', legacyHeaders: false,
    handler: () => fail(429, 'RATE_LIMITED', 'Сұраныс лимиті асты. Кейінірек қайталаңыз.'),
  });
}

function owns(user, enrollment) {
  if (user.role !== 'admin' && enrollment.student_id !== user.student_id) {
    fail(403, 'FORBIDDEN', 'Бұл жазылуға рұқсат жоқ.');
  }
  return enrollment;
}

function api({ service, account, convert, lab, limits = {} }) {
  const router = express.Router();
  const { authenticate } = account;
  const admin = [authenticate, requireRole('admin')];
  const priceLimit = limiter(limits.price ?? 8, limits.priceWindow ?? 60_000);

  function enrollment(user, id) {
    return owns(user, service.get('enrollments', id));
  }

  function accountRows(user, table, query) {
    if (user.role === 'admin') return service.list(table, query);
    if (table === 'enrollments') return service.list(table, { ...query, student_id: user.student_id });
    const permitted = new Set(service.list('enrollments', { student_id: user.student_id }).map(row => row.id));
    return service.list('progress', query).filter(row => permitted.has(row.enrollment_id));
  }

  router.get('/profile', authenticate, (req, res) => {
    res.json({ success: true, user: req.user, profile: req.user.student_id ? service.get('students', req.user.student_id).profile : null });
  });
  router.get('/courses/export.xml', (req, res) => {
    const rows = service.list('courses', req.query);
    const body = rows.map(row => '<course>' + Object.entries(row)
      .map(([key, value]) => `<${key}>${escapeXml(value)}</${key}>`).join('') + '</course>').join('');
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<courses>' + body + '</courses>');
  });
  router.get('/courses/:id/price/:currency', priceLimit, async (req, res) => {
    res.json(await convert(service.get('courses', req.params.id), req.params.currency));
  });
  router.get('/enrollments/:id/summary', authenticate, (req, res) => {
    enrollment(req.user, req.params.id);
    res.json(service.summary(req.params.id));
  });

  // Admin routes reuse the original resource service and response shapes.
  for (const table of Object.keys(schemas)) {
    const collection = '/' + table;
    const item = collection + '/:id';
    const personal = table === 'enrollments' || table === 'progress';
    const reads = ['courses', 'teachers', 'lessons'].includes(table) ? [] : personal ? [authenticate] : admin;
    const writes = personal ? [authenticate] : admin;

    function get(user, id) {
      const row = service.get(table, id);
      if (table === 'enrollments') owns(user, row);
      if (table === 'progress') enrollment(user, row.enrollment_id);
      return row;
    }

    function write(req) {
      const body = req.body;
      const id = req.params.id;
      if (table === 'progress') {
        if (id) get(req.user, id);
        if (Number.isSafeInteger(body?.enrollment_id)) enrollment(req.user, body.enrollment_id);
      }
      if (table === 'enrollments' && req.user.role === 'customer') {
        if (id) {
          const old = enrollment(req.user, id);
          if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['student_id','course_id','status'].includes(key))) {
            fail(400, 'VALIDATION_ERROR', 'status өрісі қажет.');
          }
          if ((body.student_id !== undefined && body.student_id !== old.student_id) ||
            (body.course_id !== undefined && body.course_id !== old.course_id)) {
            fail(403, 'FORBIDDEN', 'Жазылу иесі және курс өзгертілмейді.');
          }
          const status = body.status;
          if (!['active', 'cancelled'].includes(status)) fail(400, 'VALIDATION_ERROR', 'status: active немесе cancelled.');
          return service.write(table, { student_id: old.student_id, course_id: old.course_id, status }, id);
        }
        if (!body || typeof body !== 'object' || Array.isArray(body) ||
          Object.keys(body).some(key => !['student_id', 'course_id', 'status'].includes(key)) ||
          !Number.isSafeInteger(body.course_id) || body.course_id <= 0 ||
          (body.status !== undefined && body.status !== 'active')) {
          fail(400, 'VALIDATION_ERROR', 'Оң бүтін course_id және active күйі қажет.');
        }
        if (body.student_id !== undefined && body.student_id !== req.user.student_id) {
          fail(403, 'FORBIDDEN', 'Тек өз атыңыздан жазыла аласыз.');
        }
        service.get('courses', body.course_id);
        return service.write(table, { student_id: req.user.student_id, course_id: body.course_id, status: 'active' });
      }
      return service.write(table, body, id);
    }

    router.get(collection, ...reads, (req, res) => {
      res.json(personal ? accountRows(req.user, table, req.query) : service.list(table, req.query));
    });
    router.get(item, ...reads, (req, res) => res.json(get(req.user, req.params.id)));
    router.post(collection, ...writes, jsonOnly, (req, res) => {
      const row = write(req);
      res.location(`/api/${table}/${row.id}`).status(201).json(row);
    });
    router.put(item, ...writes, jsonOnly, (req, res) => res.json(write(req)));
    router.delete(item, ...writes, (req, res) => {
      if (personal) get(req.user, req.params.id);
      res.json(service.remove(table, req.params.id));
    });
    router.all(collection, (req, res) => {
      res.set('Allow', 'GET, HEAD, POST');
      fail(405, 'METHOD_NOT_ALLOWED', 'Әдіске рұқсат жоқ.');
    });
    router.all(item, (req, res) => {
      res.set('Allow', 'GET, HEAD, PUT, DELETE');
      fail(405, 'METHOD_NOT_ALLOWED', 'Әдіске рұқсат жоқ.');
    });
  }

  if (lab) router.use('/lab', ...admin, lab.router);
  return router;
}

module.exports = { api, limiter };
