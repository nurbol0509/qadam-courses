const { join } = require('node:path');

function loadConfig(env = process.env) {
  const admin = env.ADMIN_EMAIL || env.ADMIN_PASSWORD
    ? { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD, name: env.ADMIN_NAME || 'Qadam әкімшісі' }
    : null;
  const trustProxy = Number(env.TRUST_PROXY_HOPS ?? 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0) throw new Error('TRUST_PROXY_HOPS мәні жарамсыз.');
  return {
    filename: env.DB_PATH || join(__dirname, '../data/platform.sqlite'),
    port: Number(env.PORT || 3000), secret: env.JWT_SECRET,
    expiresIn: Number(env.JWT_TTL_SECONDS || 3600), trustProxy, admin,
    labEnabled: env.LAB_ENABLED === 'true', labDemo: env.LAB_DEMO === 'true',
  };
}

module.exports = { loadConfig };
