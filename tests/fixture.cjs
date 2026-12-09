const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { createApp } = require('../src/app');

async function startFixture(overrides = {}, port = 0, host = '127.0.0.1') {
  const secret = randomBytes(32).toString('hex');
  const { app, db, account, service } = createApp({
    filename: ':memory:', secret, expiresIn: 3600,
  }, {
    service: original => ({
      ...original,
      list(table, query) {
        if (table === 'courses' && query?.q === 'fixture-500') throw new TypeError('test private diagnostic');
        return original.list(table, query);
      },
    }),
    fetchRate: async () => { throw new Error('fixture upstream unavailable'); },
    limits: { price: 3, auth: 80 },
    ...overrides,
  });
  const server = app.listen(port, host);
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}`, secret, db, service, account,
    close: () => new Promise((resolve, reject) => server.close(error => {
      db.close();
      if (error) reject(error);
      else resolve();
    })),
  };
}

if (require.main === module) {
  startFixture({}, Number(process.env.FIXTURE_PORT || 3011), '0.0.0.0').then(async fixture => {
    console.log('№8 тест ортасы дайын · порт ' + new URL(fixture.url).port);
    const reset = async () => { await fixture.close(); };
    process.once('SIGTERM', reset);
    process.once('SIGINT', reset);
  }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { startFixture };
