// ทดสอบโดยไม่ต้องมีบัญชี: การป้องกันหน้า, หน้า Login, ข้อความ error
import { expect, test } from '@playwright/test';

test('unauthenticated visitors are sent to the login page', async ({ page }) => {
  for (const path of ['/', '/cases', '/users', '/settings']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await expect(page.getByRole('heading', { name: 'ระบบจัดการเคส' })).toBeVisible();
});

test('wrong credentials show a Thai error and stay on login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('อีเมล').fill('nobody@example.invalid');
  await page.getByLabel('รหัสผ่าน').fill('wrong-pass-1');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await expect(page.getByRole('alert')).toContainText(/อีเมลหรือรหัสผ่านไม่ถูกต้อง|เกิดข้อผิดพลาด/);
  await expect(page).toHaveURL(/\/login$/);
});

test('client-side validation runs before contacting the server', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('อีเมล').fill('not-an-email');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await expect(page.getByRole('alert')).toHaveText('รูปแบบอีเมลไม่ถูกต้อง');
});

test('login page screenshot', async ({ page }, info) => {
  await page.goto('/login');
  await page.screenshot({ path: `test-results/login-${info.project.name}.png` });
});
