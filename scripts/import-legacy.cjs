const { DatabaseSync } = require('node:sqlite');
const { createWriteStream } = require('node:fs');
const { link, mkdtemp, rm } = require('node:fs/promises');
const { dirname, join } = require('node:path');
const { pipeline } = require('node:stream/promises');

async function run() {
  const destination = process.env.DB_PATH;
  if (!destination) throw new Error('DB_PATH қажет.');
  const temporary = await mkdtemp(join(dirname(destination), '.legacy-'));
  const file = join(temporary, 'legacy.sqlite');
  try {
    await pipeline(process.stdin, createWriteStream(file, { mode: 0o600, flags: 'wx' }));
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const quick = db.prepare('PRAGMA quick_check').get();
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
      const required = ['metadata','teachers','students','student_profiles','courses','lessons','enrollments','progress'];
      if (quick.quick_check !== 'ok' || !required.every(table => tables.includes(table))) {
        throw new Error('СӨЖ №1 SQLite көшірмесі жарамсыз.');
      }
    } finally { db.close(); }
    await link(file, destination);
    console.log('СӨЖ №1 SQLite көшірмесі қабылданды. Compose API-ді іске қосуға болады.');
  } finally {
    await rm(temporary, { force: true, recursive: true });
  }
}

run().catch(error => {
  console.error(error.code === 'EEXIST' ? 'SQLite файлы бұрыннан бар. Бөлек Compose жобасын қолданыңыз.' : error.message);
  process.exitCode = 1;
});
