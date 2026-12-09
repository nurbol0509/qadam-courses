const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { fail } = require('./errors');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISSUER = 'qadam-courses';
const AUDIENCE = 'qadam-api';
const COST = 12;
const DUMMY_HASH = '$2b$12$yiVooXAF5zfZcAODqK2DjeiB/.YkyHJo2BL3KpU5N8JykDvqY.iNu';

function credentials(input, register = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    fail(400, 'VALIDATION_ERROR', 'JSON объектісі қажет.');
  }
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const { password, role } = input;
  const errors = {};
  if (!EMAIL.test(email) || email.length > 254) errors.email = 'Email пішімі дұрыс емес.';
  if (typeof password !== 'string' || password.length < (register ? 8 : 1) || Buffer.byteLength(password) > 72) {
    errors.password = register ? 'Кемінде 8 таңба, ең көбі 72 байт.' : 'Құпиясөзді енгізіңіз (ең көбі 72 байт).';
  }
  if (register && (name.length < 2 || name.length > 100)) errors.name = '2–100 таңбалы аты-жөн қажет.';
  if (register && role !== undefined && !['admin', 'customer'].includes(role)) errors.role = 'admin немесе customer мәнін таңдаңыз.';
  if (Object.keys(errors).length) fail(400, 'VALIDATION_ERROR', 'Енгізілген деректерді тексеріңіз.', errors);
  return { name, email, password };
}

function auth(db, secret, expiresIn = 3600) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET кемінде 32 байт болуы керек.');
  if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 86400) throw new Error('JWT_TTL_SECONDS: 1–86400.');
  const publicFields = 'id, name, email, role, student_id';
  const find = db.prepare('SELECT * FROM users WHERE email=?');
  const get = db.prepare(`SELECT ${publicFields} FROM users WHERE id=?`);

  async function register(req, res) {
    const { name, email, password } = credentials(req.body, true);
    if (find.get(email) || db.prepare('SELECT 1 FROM students WHERE email=?').get(email)) {
      fail(409, 'EMAIL_IN_USE', 'Бұл email бұрын қолданылған.');
    }
    const hash = await bcrypt.hash(password, COST);
    db.exec('BEGIN IMMEDIATE');
    let id;
    try {
      if (find.get(email) || db.prepare('SELECT 1 FROM students WHERE email=?').get(email)) {
        fail(409, 'EMAIL_IN_USE', 'Бұл email бұрын қолданылған.');
      }
      const studentId = db.prepare('INSERT INTO students(name,email) VALUES(?,?)').run(name, email).lastInsertRowid;
      db.prepare('INSERT INTO student_profiles(student_id) VALUES(?)').run(studentId);
      id = db.prepare('INSERT INTO users(name,email,password_hash,student_id) VALUES(?,?,?,?)')
        .run(name, email, hash, studentId).lastInsertRowid;
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json({ success: true, user: get.get(id) });
  }

  async function login(req, res) {
    const { email, password } = credentials(req.body);
    const account = find.get(email);
    if (!(await bcrypt.compare(password, account?.password_hash ?? DUMMY_HASH)) || !account) {
      fail(401, 'INVALID_CREDENTIALS', 'Email немесе құпиясөз қате.');
    }
    const token = jwt.sign({ role: account.role }, secret, {
      algorithm: 'HS256', subject: String(account.id), issuer: ISSUER, audience: AUDIENCE, expiresIn,
    });
    res.set('Cache-Control', 'no-store').json({ success: true, token, expiresIn, user: get.get(account.id) });
  }

  function authenticate(req, res, next) {
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') ?? '');
    if (!match) fail(401, 'TOKEN_REQUIRED', 'Bearer токені қажет.');
    let claims;
    try {
      claims = jwt.verify(match[1], secret, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
    } catch (error) {
      if (error.name === 'TokenExpiredError') fail(401, 'TOKEN_EXPIRED', 'Токен мерзімі аяқталды.');
      fail(401, 'INVALID_TOKEN', 'Токен жарамсыз.');
    }
    const id = Number(claims.sub);
    const user = Number.isSafeInteger(id) && id > 0 ? get.get(id) : null;
    if (!user) fail(401, 'INVALID_TOKEN', 'Тіркелгі табылмады.');
    req.user = user;
    next();
  }

  async function seedAdmin(input) {
    const { name, email, password } = credentials(input, true);
    const existing = find.get(email);
    if (existing) {
      if (existing.role !== 'admin') throw new Error('Admin email басқа тіркелгіде қолданылған.');
      return get.get(existing.id);
    }
    const hash = await bcrypt.hash(password, COST);
    db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin') ON CONFLICT(email) DO NOTHING")
      .run(name, email, hash);
    const account = find.get(email);
    if (account.role !== 'admin') throw new Error('Admin email басқа тіркелгіде қолданылған.');
    return get.get(account.id);
  }

  return { register, login, authenticate, seedAdmin };
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) fail(403, 'FORBIDDEN', 'Бұл әрекетке рұқсат жоқ.');
    next();
  };
}

module.exports = { auth, requireRole };
