const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({ testDir: './tests/e2e', timeout: 180000, workers: 1, reporter: 'list', retries: 0, use: { browserName: 'chromium', headless: true, launchOptions: { ...(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL } : {}), args: ['--allow-file-access-from-files'] } } });
