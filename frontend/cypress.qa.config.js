import { defineConfig } from 'cypress';
import { createServer } from 'vite';
import fixtureSupport from '../backend/test/fixture.cjs';

export default defineConfig({
  video: false,
  allowCypressEnv: false,
  viewportWidth: 1280,
  viewportHeight: 800,
  e2e: {
    specPattern: 'cypress/qa/**/*.cy.js',
    supportFile: false,
    async setupNodeEvents(on, config) {
      const fixture = await fixtureSupport.startFixture();
      let vite;
      try {
        process.env.VITE_API_URL = fixture.url + '/api';
        process.env.VITE_GOOGLE_CLIENT_ID = '';
        vite = await createServer({ server: { host: '127.0.0.1', port: 5190 } });
        await vite.listen();
        config.baseUrl = 'http://127.0.0.1:' + vite.httpServer.address().port;
        config.expose = { apiUrl: process.env.VITE_API_URL };
        on('task', {
          async 'voy:reset'() {
            const { users, events } = await fixture.reset();
            return {
              users,
              events: Object.fromEntries(Object.entries(events).map(([key, event]) => [key, String(event._id)]))
            };
          }
        });
        on('after:run', async () => {
          try {
            await vite.close();
          } finally {
            await fixture.close();
          }
        });
        return config;
      } catch (error) {
        try {
          await vite?.close();
        } finally {
          await fixture.close();
        }
        throw error;
      }
    }
  }
});
