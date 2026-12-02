const { MongoMemoryServer } = require('mongodb-memory-server');
const { mongo: { MongoClient } } = require('../backend/node_modules/mongoose');

async function startLocalMongo({ dbPath, downloadDir, port }) {
  const name = 'voyLocal';
  const server = await MongoMemoryServer.create({
    binary: { version: '8.0.16', downloadDir },
    instance: { ip: '127.0.0.1', port, dbPath, storageEngine: 'wiredTiger', replSet: name, portGeneration: false }
  });
  const direct = new MongoClient(server.getUri(), { directConnection: true });
  try {
    await direct.connect();
    const admin = direct.db('admin');
    const info = await admin.command({ hello: 1 });
    if (info.isreplicaset && !info.setName) {
      await admin.command({
        replSetInitiate: { _id: name, members: [{ _id: 0, host: 'localhost:' + port }] }
      });
    }
    return server;
  } catch (error) {
    await server.stop({ doCleanup: false, force: false });
    throw error;
  } finally {
    await direct.close();
  }
}

module.exports = { startLocalMongo };
