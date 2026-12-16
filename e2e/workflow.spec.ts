// ทดสอบการใช้งานจริงกับ Supabase ต้องมีบัญชีทดสอบใน .env:
// TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD / TEST_STAFF1_EMAIL / TEST_STAFF1_PASSWORD
// เคสที่สร้างขึ้นต้นด้วย [E2E] และ Admin จะลบทิ้งตอนจบ (ย้ายไปถังขยะ ต้องรัน migration 1800 แล้ว)
import { expect, test, type Page } from '@playwright/test';

const admin = { email: process.env.TEST_ADMIN_EMAIL, password: process.env.TEST_ADMIN_PASSWORD };
const staff = { email: process.env.TEST_STAFF1_EMAIL, password: process.env.TEST_STAFF1_PASSWORD };

test.skip(!admin.email || !staff.email, 'ไม่มีบัญชีทดสอบใน .env');
test.describe.configure({ mode: 'serial' });

async function login(page: Page, u: { email?: string; password?: string }) {
  await page.goto('/login');
  await page.getByLabel('ອີເມວ').fill(u.email!);
  await page.getByLabel('ລະຫັດຜ່ານ').fill(u.password!);
  await page.getByRole('button', { name: 'ເຂົ້າສູ່ລະບົບ' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

const title = `[E2E] ທົດສອບ ${Date.now()}`;
let caseUrl = '';

test('staff creates a case; DB assigns the case number', async ({ page }) => {
  await login(page, staff);
  await page.goto('/cases/new');
  await page.getByLabel('ຫົວຂໍ້ເລື່ອງ').fill(title);
  await page.getByLabel('ປະເພດເຄສ').selectOption({ index: 1 });
  await page.getByLabel('ຊື່ຜູ້ແຈ້ງ').fill('ຜູ້ທົດສອບອັດຕະໂນມັດ');
  await page.getByRole('button', { name: 'ບັນທຶກເຄສ' }).click();
  await expect(page.getByText(/ບັນທຶກເຄສ .+ ຮຽບຮ້ອຍແລ້ວ/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^[A-Z]{2,10}-\d{4}-\d{5}$/);
  caseUrl = page.url();
});

test('staff has no delete button and no admin menu', async ({ page }) => {
  await login(page, staff);
  await page.goto(caseUrl);
  await expect(page.getByRole('button', { name: 'ລຶບເຄສ' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'ຈັດການຜູ້ໃຊ້ງານ' })).toHaveCount(0);
});

test('admin sees the staff case, changes status with a note, then deletes it', async ({ page }) => {
  await login(page, admin);
  await page.goto(`/cases?q=${encodeURIComponent(title)}`);
  await page.getByRole('link', { name: title }).first().click();
  await page.getByRole('button', { name: 'ປ່ຽນສະຖານະ' }).click();
  await page.getByLabel('ສະຖານະໃໝ່').selectOption('in_progress');
  await page.getByLabel('ໝາຍເຫດ').fill('ເລີ່ມດຳເນີນການ (E2E)');
  await page.getByRole('button', { name: 'ບັນທຶກ', exact: true }).click();
  await expect(page.getByText('ເລີ່ມດຳເນີນການ (E2E)')).toBeVisible();
  await page.getByRole('button', { name: 'ລຶບເຄສ' }).click();
  await page.getByRole('button', { name: 'ຕໍ່ໄປ' }).click();
  await page.getByRole('button', { name: /ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ/ }).click(); // ລໍຖ້າປຸ່ມຊັ້ນທີ 2 ປົດລັອກເອງ
  await expect(page).toHaveURL(/\/cases$/);
});
