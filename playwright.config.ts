import { defineConfig,devices } from '@playwright/test';

const origin=process.env.AUREN_TEST_URL??'http://127.0.0.1:4175';
export default defineConfig({
  testDir:'./tests',
  outputDir:process.env.AUREN_TEST_OUTPUT??'test-results',
  timeout:45000,
  workers:1,
  reporter:'list',
  use:{
    baseURL:origin,
    trace:'retain-on-failure',
    reducedMotion:'reduce',
    ...(process.env.AUREN_CHROMIUM_PATH?{launchOptions:{executablePath:process.env.AUREN_CHROMIUM_PATH}}:{}),
  },
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome'],viewport:{width:1440,height:900}}},
    {name:'mobile',use:{...devices['Pixel 7'],viewport:{width:320,height:820}}},
  ],
  webServer:process.env.AUREN_TEST_URL?undefined:{command:'node node_modules/vite/bin/vite.js preview --configLoader runner --port 4175 --strictPort',url:origin,timeout:120000,reuseExistingServer:!process.env.CI},
});
