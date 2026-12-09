const { loadConfig } = require('../src/config');
const { openDatabase } = require('../src/db');
const { auth } = require('../src/auth');

async function run() {
  const config = loadConfig();
  if (!config.admin) throw new Error('ADMIN_EMAIL және ADMIN_PASSWORD қажет.');
  const db = openDatabase(config.filename);
  try {
    const user = await auth(db, config.secret, config.expiresIn).seedAdmin(config.admin);
    console.log(`Admin дайын: #${user.id}`);
  } finally {
    db.close();
  }
}
run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
