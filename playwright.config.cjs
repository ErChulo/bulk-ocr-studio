const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({ testDir: './tests/e2e', timeout: 180000, workers: 1, reporter: 'list', use: { browserName: 'chromium', headless: true, launchOptions: { args: ['--allow-file-access-from-files'] } } });
