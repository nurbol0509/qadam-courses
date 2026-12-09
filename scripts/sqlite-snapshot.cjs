const { DatabaseSync, backup } = require('node:sqlite');
const { mkdtemp, rm } = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pipeline } = require('node:stream/promises');

async function run() {
  if (!process.env.DB_PATH) throw new Error('DB_PATH қажет.');
  const directory = await mkdtemp(join(tmpdir(), 'qadam-snapshot-'));
  const destination = join(directory, 'catalog.sqlite');
  try {
    const db = new DatabaseSync(process.env.DB_PATH, { readOnly: true });
    try {
      await backup(db, destination);
    } finally {
      db.close();
    }
    await pipeline(createReadStream(destination), process.stdout);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
