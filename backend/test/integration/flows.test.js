const request = require('supertest');
const { startFixture } = require('../fixture.cjs');

describe('API VOY con MongoDB temporal', function () {
  this.timeout(30000);
  let fixture;
  const qa = {};

  before(async () => {
    fixture = await startFixture();
  });

  beforeEach(async () => {
    Object.assign(qa, await fixture.reset());
    qa.call = (method, route, role) => {
      const req = request(fixture.url)[method]('/api' + route);
      return role ? req.auth(qa.users[role].token, { type: 'bearer' }) : req;
    };
  });

  after(async () => {
    await fixture?.close();
  });

  require('./accounts.cjs')(qa);
  require('./events.cjs')(qa);
  require('./social.cjs')(qa);
  require('./orders.cjs')(qa);
});
