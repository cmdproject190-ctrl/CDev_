// ทดสอบขั้นตอนกรอกฟอร์ม Login จริง โดยจำลองคำตอบของ Supabase Auth และ REST
import { expect, test } from '@playwright/test';

const SUPA = process.env.VITE_SUPABASE_URL ?? 'https://example.supabase.co';
const ID = '00000000-0000-4000-8000-000000000001';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

test('login form signs in and lands on the dashboard', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ID, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  const now = new Date().toISOString();
  const user = { id: ID, aud: 'authenticated', role: 'authenticated', email: 'a@test.local', app_metadata: {}, user_metadata: {}, created_at: now };
  const profile = { id: ID, full_name: 'ผู้ดูแล', email: 'a@test.local', role: 'admin', department: null, is_active: true, created_at: now, updated_at: now };

  await page.route(`${SUPA}/**`, async (route) => {
    const url = new URL(route.request().url());
    const single = (route.request().headers().accept ?? '').includes('vnd.pgrst.object');
    const json = (b: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (url.pathname === '/auth/v1/token') {
      return json({ access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user });
    }
    if (url.pathname === '/auth/v1/user') return json(user);
    if (url.pathname === '/rest/v1/profiles') return json(single ? profile : [profile]);
    if (url.pathname === '/rest/v1/rpc/dashboard_summary') {
      return json({ generated_at: now, total: 0, by_status: {}, by_priority: {}, overdue: 0, by_category: [], by_assignee: [], timeline: [] });
    }
    if (url.pathname.startsWith('/rest/v1/')) return json([]);
    return route.fulfill({ status: 404, body: '{}' });
  });

  await page.goto('/login');
  await page.getByLabel('ອີເມວ').fill('a@test.local');
  await page.getByLabel('ລະຫັດຜ່ານ').fill('abc12345');
  await page.getByRole('button', { name: 'ເຂົ້າສູ່ລະບົບ' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 10_000 });
  console.log('console errors:', logs);
});
