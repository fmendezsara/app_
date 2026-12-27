import {defineConfig,devices} from '@playwright/test';

export default defineConfig({
  testDir:'./tests/browser',fullyParallel:false,workers:1,
  use:{baseURL:'http://127.0.0.1:3510'},
  webServer:{command:'node scripts/demo.mjs',url:'http://127.0.0.1:3510/api/health',
    env:{PORT:'3510',DEMO_DB:':memory:'},reuseExistingServer:false},
  projects:[{name:'escritorio',use:{...devices['Desktop Chrome']}},{name:'movil',use:{...devices['Pixel 7']}}],
});
