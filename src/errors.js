const { randomUUID } = require('node:crypto');

class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

function fail(status, code, message, details) {
  throw new AppError(status, code, message, details);
}

function normalize(error) {
  if (error instanceof AppError) return error;
  if (error.type === 'entity.parse.failed') return new AppError(400, 'INVALID_JSON', 'JSON синтаксисі қате.');
  if (error.type === 'entity.too.large') return new AppError(413, 'BODY_TOO_LARGE', 'Сұраныс 100 КБ шегінен асты.');
  const driverCode = error.original?.code ?? error.code;
  if (/UNIQUE constraint failed/.test(error.message) || driverCode === 11000 || driverCode === 'ER_DUP_ENTRY') {
    return new AppError(409, 'DUPLICATE', 'Бірегей мән қайталанды.');
  }
  if (/FOREIGN KEY constraint failed/.test(error.message) || driverCode === 'ER_ROW_IS_REFERENCED_2') {
    return new AppError(409, 'RESOURCE_IN_USE', 'Байланысқан жазбалар бар.');
  }
  if (driverCode === 121 || driverCode === 'ER_CHECK_CONSTRAINT_VIOLATED') {
    return new AppError(400, 'VALIDATION_ERROR', 'Дерекқор шектеуі бұзылды.');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Серверде күтпеген қате болды.');
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const { status, code, message, details } = normalize(error);
  const requestId = randomUUID();
  res.set('X-Request-Id', requestId);
  if (status === 401) res.set('WWW-Authenticate', 'Bearer');
  if (status >= 500) console.error(JSON.stringify({ requestId, method: req.method, status, code, type: error.name }));
  if (req.path.startsWith('/api') || req.path.startsWith('/auth/') || req.path === '/health') {
    return res.status(status).json({ success: false, code, message, ...(details && { details }) });
  }
  return res.status(status).render('error', { title: String(status), status, message });
}

function jsonOnly(req, res, next) {
  if (!req.is('application/json')) fail(415, 'JSON_REQUIRED', 'Content-Type: application/json қажет.');
  next();
}

module.exports = { AppError, fail, errorHandler, jsonOnly };
