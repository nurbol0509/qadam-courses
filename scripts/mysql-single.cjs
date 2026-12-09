const mysql = require('mysql2/promise');
const { mysqlConfig } = require('../src/lab/mysql');

async function main() {
  const connection = await mysql.createConnection(mysqlConfig());
  let transaction = false;
  try {
    await connection.beginTransaction();
    transaction = true;
    const [created] = await connection.execute('INSERT INTO workshop_sessions (title,seats) VALUES (?,?)', ['Жеке connection', 12]);
    const id = created.insertId;
    const [before] = await connection.execute('SELECT id,title,seats FROM workshop_sessions WHERE id=?', [id]);
    await connection.execute('UPDATE workshop_sessions SET seats=? WHERE id=?', [18, id]);
    const [after] = await connection.execute('SELECT id,title,seats FROM workshop_sessions WHERE id=?', [id]);
    const [deleted] = await connection.execute('DELETE FROM workshop_sessions WHERE id=?', [id]);
    const [remaining] = await connection.execute('SELECT id FROM workshop_sessions WHERE id=?', [id]);
    await connection.commit();
    transaction = false;
    console.log(JSON.stringify({ before: before[0], after: after[0], deleted: deleted.affectedRows, remaining: remaining.length }, null, 2));
  } finally {
    try {
      if (transaction) await connection.rollback();
    } finally {
      await connection.end();
    }
  }
}
main().catch(error => {
  console.error(error.code ?? error.name);
  process.exitCode = 1;
});
