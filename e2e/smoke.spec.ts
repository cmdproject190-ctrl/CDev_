// ทดสอบโดยไม่ต้องมีบัญชี: การป้องกันหน้า, หน้า Login, ข้อความ error
import { expect, test } from '@playwright/test';

test('unauthenticated visitors are sent to the login page', async ({ page }) => {
  for (const path of ['/', '/cases', '/users', '/settings']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await expect(page.getByRole('heading', { name: 'ລະບົບຈັດການເຄສ' })).toBeVisible();
});

test('wrong credentials show a Lao error and stay on login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('ອີເມວ').fill('nobody@example.invalid');
  await page.getByLabel('ລະຫັດຜ່ານ').fill('wrong-pass-1');
  await page.getByRole('button', { name: 'ເຂົ້າສູ່ລະບົບ' }).click();
  await expect(page.getByRole('alert')).toContainText(/ອີເມວ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ|ເກີດຂໍ້ຜິດພາດ/);
  await expect(page).toHaveURL(/\/login$/);
});

test('client-side validation runs before contacting the server', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('ອີເມວ').fill('not-an-email');
  await page.getByRole('button', { name: 'ເຂົ້າສູ່ລະບົບ' }).click();
  await expect(page.getByRole('alert')).toHaveText('ຮູບແບບອີເມວບໍ່ຖືກຕ້ອງ');
});

test('login page screenshot', async ({ page }, info) => {
  await page.goto('/login');
  await page.screenshot({ path: `test-results/login-${info.project.name}.png` });
});
