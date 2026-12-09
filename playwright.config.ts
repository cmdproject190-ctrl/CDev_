import { defineConfig, devices } from '@playwright/test';

try {
  process.loadEnvFile('.env');
} catch {
  // ไม่มีไฟล์ .env: ข้ามการทดสอบที่ต้องใช้บัญชีจริง
}

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5173', locale: 'lo-LA', timezoneId: 'Asia/Vientiane', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /smoke|mocked/ },
  ],
  webServer: { command: 'npm run dev -- --strictPort', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 60_000 },
});
