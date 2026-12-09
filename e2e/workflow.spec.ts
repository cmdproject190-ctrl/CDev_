// ทดสอบการใช้งานจริงกับ Supabase ต้องมีบัญชีทดสอบใน .env:
// TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD / TEST_STAFF1_EMAIL / TEST_STAFF1_PASSWORD
// เคสที่สร้างขึ้นต้นด้วย [E2E] และ Admin จะลบทิ้งตอนจบ (ต้อง deploy Edge Function delete-case แล้ว)
import { expect, test, type Page } from '@playwright/test';

const admin = { email: process.env.TEST_ADMIN_EMAIL, password: process.env.TEST_ADMIN_PASSWORD };
const staff = { email: process.env.TEST_STAFF1_EMAIL, password: process.env.TEST_STAFF1_PASSWORD };

test.skip(!admin.email || !staff.email, 'ไม่มีบัญชีทดสอบใน .env');
test.describe.configure({ mode: 'serial' });

async function login(page: Page, u: { email?: string; password?: string }) {
  await page.goto('/login');
  await page.getByLabel('อีเมล').fill(u.email!);
  await page.getByLabel('รหัสผ่าน').fill(u.password!);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

const title = `[E2E] ทดสอบ ${Date.now()}`;
let caseUrl = '';

test('staff creates a case; DB assigns the case number', async ({ page }) => {
  await login(page, staff);
  await page.goto('/cases/new');
  await page.getByLabel('ชื่อเรื่อง').fill(title);
  await page.getByLabel('ประเภทเคส').selectOption({ index: 1 });
  await page.getByLabel('ชื่อผู้แจ้ง').fill('ผู้ทดสอบอัตโนมัติ');
  await page.getByRole('button', { name: 'บันทึกเคส' }).click();
  await expect(page.getByText(/บันทึกเคส .+ เรียบร้อยแล้ว/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^[A-Z]{2,10}-\d{4}-\d{5}$/);
  caseUrl = page.url();
});

test('staff has no delete button and no admin menu', async ({ page }) => {
  await login(page, staff);
  await page.goto(caseUrl);
  await expect(page.getByRole('button', { name: 'ลบเคส' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'จัดการผู้ใช้งาน' })).toHaveCount(0);
});

test('admin sees the staff case, changes status with a note, then deletes it', async ({ page }) => {
  await login(page, admin);
  await page.goto(`/cases?q=${encodeURIComponent(title)}`);
  await page.getByRole('link', { name: title }).first().click();
  await page.getByRole('button', { name: 'เปลี่ยนสถานะ' }).click();
  await page.getByLabel('สถานะใหม่').selectOption('in_progress');
  await page.getByLabel('หมายเหตุ').fill('เริ่มดำเนินการ (E2E)');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page.getByText('เริ่มดำเนินการ (E2E)')).toBeVisible();
  await page.getByRole('button', { name: 'ลบเคส' }).click();
  await page.getByRole('button', { name: 'ลบเคสถาวร' }).click();
  await expect(page).toHaveURL(/\/cases$/);
});
