const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const root = path.join(__dirname, '..');
const target = path.join(root, '.env');
const secrets = ['JWT_SECRET','ADMIN_PASSWORD','MYSQL_PASSWORD','MYSQL_ROOT_PASSWORD','MONGO_PASSWORD'];
let content = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
for (const key of secrets) content = content.replace(new RegExp(`^${key}=$`, 'm'), `${key}=${randomBytes(32).toString('hex')}`);
try { fs.writeFileSync(target, content, { flag: 'wx', mode: 0o600 }); }
catch (e) { if (e.code === 'EEXIST') { console.log('.env already exists; unchanged.'); process.exit(0); } throw e; }
console.log('.env created. Keep it private.');
