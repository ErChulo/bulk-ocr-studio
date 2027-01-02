// No file-access flag: the tests must use the same security rules as a browser after a normal double-click.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({ testDir: './tests/e2e', timeout: 180000, workers: 1, reporter: [['list'], ['json', { outputFile: 'test-results/playwright-report.json' }]], retries: 0, use: { browserName: 'chromium', headless: true, launchOptions: { ...(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL } : {}) } } });
