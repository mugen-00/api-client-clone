const { defineConfig } = require('@playwright/test');

const PORT = process.env.PORT || 4400;

module.exports = defineConfig({
  testDir: 'tests',
  workers: 1, // specs share the server's history file
  use: {
    baseURL: `http://localhost:${PORT}`,
  },
  webServer: {
    command: `node server.js ${PORT}`,
    port: Number(PORT),
    reuseExistingServer: true,
  },
});
