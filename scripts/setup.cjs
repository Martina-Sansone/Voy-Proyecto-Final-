const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const files = {
  'backend/.env': `PORT=5000\nHOST=127.0.0.1\nNODE_ENV=development\nMONGO_URI=mongodb://127.0.0.1:27017/voyproject_local?replicaSet=voyLocal\nJWT_SECRET=${crypto.randomBytes(64).toString('hex')}\nJWT_EXPIRES_IN=30d\nFRONTEND_URL=http://localhost:5173\nALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173\n`,
  'frontend/.env': 'VITE_API_URL=http://localhost:5000/api\n'
};
for (const [name, contents] of Object.entries(files)) {
  const file = path.join(root, name);
  if (!fs.existsSync(file)) { fs.writeFileSync(file, contents); console.log(`Creado ${name}`); }
  else console.log(`Conservado ${name}`);
}
