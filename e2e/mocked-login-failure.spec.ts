// ถ้า login สำเร็จแต่โหลดโปรไฟล์ไม่ได้ หน้า Login ต้องแสดงสาเหตุ ไม่ใช่เงียบ
import { expect, test } from '@playwright/test';

const SUPA = process.env.VITE_SUPABASE_URL ?? 'https://example.supabase.co';
const ID = '00000000-0000-4000-8000-000000000001';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

test('profile load failure after sign-in is shown to the user', async ({ page }) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ID, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  const user = { id: ID, aud: 'authenticated', role: 'authenticated', email: 'a@test.local', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  await page.route(`${SUPA}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/token') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }) });
    }
    if (url.pathname === '/rest/v1/profiles') {
      return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'permission denied for function is_active_member' }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.goto('/login');
  await page.getByLabel('ອີເມວ').fill('a@test.local');
  await page.getByLabel('ລະຫັດຜ່ານ').fill('abc12345');
  await page.getByRole('button', { name: 'ເຂົ້າສູ່ລະບົບ' }).click();
  await expect(page.getByRole('alert')).toContainText('ໂຫຼດຂໍ້ມູນຜູ້ໃຊ້ບໍ່ສຳເລັດ', { timeout: 10_000 });
  await expect(page.getByRole('alert')).toContainText('permission denied for function is_active_member');
});
