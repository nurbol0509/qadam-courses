const mysql = require('mysql2/promise');

function mysqlConfig(env = process.env) {
  for (const field of ['MYSQL_HOST', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD']) {
    if (!env[field]) throw new Error(`${field} қажет.`);
  }
  return {
    host: env.MYSQL_HOST, port: Number(env.MYSQL_PORT || 3306), database: env.MYSQL_DATABASE,
    user: env.MYSQL_USER, password: env.MYSQL_PASSWORD, connectTimeout: 4500, charset: 'utf8mb4',
  };
}

async function connectMysql(config, demo) {
  const pool = mysql.createPool({ ...config, connectionLimit: 8, queueLimit: 20 });
  const execute = async (sql, values = []) => (await pool.execute(sql, values))[0];
  const get = async id => (await execute('SELECT id, title, seats FROM workshop_sessions WHERE id=?', [id]))[0];
  try {
    await execute(`CREATE TABLE IF NOT EXISTS workshop_sessions (
      id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT, title VARCHAR(150) NOT NULL,
      seats INT UNSIGNED NOT NULL CHECK (seats BETWEEN 1 AND 500)
    ) CHARACTER SET utf8mb4`);
    if (demo) await execute('INSERT IGNORE INTO workshop_sessions (id,title,seats) VALUES (?,?,?)', [1, 'Express шеберханасы', 20]);
    return {
      ping: () => pool.query({ sql: 'SELECT 1', timeout: 1800 }),
      close: () => pool.end(),
      sessions: {
        list: () => execute('SELECT id, title, seats FROM workshop_sessions ORDER BY id DESC LIMIT 100'),
        get,
        async add({ title, seats }) {
          const result = await execute('INSERT INTO workshop_sessions (title,seats) VALUES (?,?)', [title, seats]);
          return get(result.insertId);
        },
        async update(id, { title, seats }) {
          await execute('UPDATE workshop_sessions SET title=?, seats=? WHERE id=?', [title, seats, id]);
          return get(id);
        },
        async remove(id) {
          return (await execute('DELETE FROM workshop_sessions WHERE id=?', [id])).affectedRows > 0;
        },
      },
    };
  } catch (error) {
    await pool.end();
    throw error;
  }
}

module.exports = { mysqlConfig, connectMysql };
