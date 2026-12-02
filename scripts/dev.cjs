const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { startLocalMongo } = require('./localMongo.cjs');
const root = path.resolve(__dirname, '..');
const children = [];
let mongo;
let stopping = false;
function launch(file, args, cwd) {
  const child = spawn(process.execPath, [file, ...args], { cwd, stdio: 'inherit', windowsHide: true });
  children.push(child);
  child.on('error', err => { console.error(err); stop(1); });
  return child;
}
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  if (mongo) await mongo.stop({ doCleanup: false, force: false });
  process.exit(code);
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
(async () => {
  const dbPath = path.join(root, '.runtime', 'mongodb');
  fs.mkdirSync(dbPath, { recursive: true });
  mongo = await startLocalMongo({ dbPath, downloadDir: path.join(root, '.runtime', 'bin'), port: 27017 });
  const mongoose = require('../backend/node_modules/mongoose');
  // Only populate this project's empty local database; never reset existing data.
  await mongoose.connect('mongodb://127.0.0.1:27017/voyproject_local?replicaSet=voyLocal');
  const collections = await mongoose.connection.db.listCollections().toArray();
  await mongoose.disconnect();
  if (collections.length === 0) {
    const seed = launch(path.join(root, 'backend', 'seed.js'), [], path.join(root, 'backend'));
    await new Promise((resolve, reject) => seed.on('exit', code => code === 0 ? resolve() : reject(new Error('Falló la carga inicial'))));
  }
  const backend = launch(path.join(root, 'backend', 'server.js'), [], path.join(root, 'backend'));
  const frontend = launch(path.join(root, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js'), ['--host', '127.0.0.1', '--port', '5173', '--strictPort'], path.join(root, 'frontend'));
  for (const child of [backend, frontend]) child.on('exit', code => { if (!stopping) stop(code || 1); });
  console.log('VOY local: http://localhost:5173 — datos persistentes en .runtime/mongodb');
})().catch(err => { console.error(err); stop(1); });
