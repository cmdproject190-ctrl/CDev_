// ทดสอบหน้าจอที่ต้อง login โดยจำลองคำตอบของ Supabase (ไม่แตะฐานข้อมูลจริง)
// ใช้ตรวจ layout, การแสดงผลภาษาไทย, Dashboard, ตาราง และหน้าเคส บน desktop และมือถือ
import fs from 'node:fs';
import { expect, test, type Page, type Route } from '@playwright/test';

const SUPA = process.env.VITE_SUPABASE_URL ?? 'https://example.supabase.co';
const STORAGE_KEY = `sb-${new URL(SUPA).hostname.split('.')[0]}-auth-token`;
const ADMIN = '00000000-0000-4000-8000-000000000001';
const S1 = '00000000-0000-4000-8000-000000000002';
const S2 = '00000000-0000-4000-8000-000000000003';
const CAT = ['10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003'];

const now = new Date().toISOString();
const profiles = [
  { id: ADMIN, full_name: 'สมศักดิ์ ผู้ดูแล', email: 'admin@test.local', role: 'admin', department: 'IT', is_active: true, created_at: now, updated_at: now },
  { id: S1, full_name: 'สมหญิง ใจดี', email: 's1@test.local', role: 'staff', department: 'บริการ', is_active: true, created_at: now, updated_at: now },
  { id: S2, full_name: 'วิชัย ขยันงาน', email: 's2@test.local', role: 'staff', department: 'บริการ', is_active: true, created_at: now, updated_at: now },
];
const categories = [
  { id: CAT[0], name: 'ฮาร์ดแวร์', description: 'อุปกรณ์คอมพิวเตอร์', is_active: true, created_at: now },
  { id: CAT[1], name: 'ซอฟต์แวร์', description: null, is_active: true, created_at: now },
  { id: CAT[2], name: 'เครือข่าย', description: null, is_active: true, created_at: now },
];
const MOD = ['30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002'];
const companies = [
  { id: 'co1', name: 'AIF Group Co.,Ltd', sort_order: 1, is_active: true, created_at: now },
  { id: 'co2', name: 'Boss House', sort_order: 2, is_active: true, created_at: now },
  { id: 'co3', name: 'KNK Community Hall', sort_order: 3, is_active: false, created_at: now },
];
const departments = [
  { id: 'd1', name: 'Accounting', sort_order: 1, is_active: true, created_at: now },
  { id: 'd2', name: 'IT', sort_order: 2, is_active: true, created_at: now },
  { id: 'd3', name: 'Legal', sort_order: 3, is_active: false, created_at: now },
];
const modules = [
  { id: MOD[0], name: 'Accounting', sort_order: 1, is_active: true, created_at: now },
  { id: MOD[1], name: 'Budget', sort_order: 2, is_active: true, created_at: now },
];
const functions = [
  { id: '40000000-0000-4000-8000-000000000001', module_id: MOD[0], name: 'Customers › Invoices', sort_order: 1, is_active: true, created_at: now },
  { id: '40000000-0000-4000-8000-000000000002', module_id: MOD[0], name: 'General Ledger › Journal Vouchers', sort_order: 2, is_active: true, created_at: now },
  { id: '40000000-0000-4000-8000-000000000003', module_id: MOD[1], name: 'Planning › OPEX', sort_order: 1, is_active: true, created_at: now },
];
const statuses = ['new', 'pending', 'in_progress', 'resolved', 'closed', 'rejected', 'in_progress', 'new'];
const cases = statuses.map((status, i) => ({
  id: `20000000-0000-4000-8000-00000000000${i + 1}`,
  case_number: `CASE-2026-0000${i + 1}`,
  received_date: `2026-12-0${(i % 8) + 1}`,
  title: ['เครื่องพิมพ์ชั้น 3 กระดาษติด', 'ขอติดตั้งโปรแกรมบัญชี', 'Wi-Fi ห้องประชุมใหญ่ใช้งานไม่ได้', 'จอคอมพิวเตอร์กะพริบ', 'ขอสิทธิ์เข้าระบบเอกสาร', 'ขอซื้อเมาส์ใหม่', 'อีเมลส่งออกไม่ได้', 'คอมพิวเตอร์เปิดไม่ติด'][i],
  reporter_name: ['คุณสมชาย', 'คุณมาลี', 'คุณประยุทธ', 'คุณอรุณี', 'คุณวีระ', 'คุณนภา', 'คุณกิตติ', 'คุณสุดา'][i],
  department: ['บัญชี', 'การเงิน', 'ธุรการ', null, 'บุคคล', 'บัญชี', 'การตลาด', 'ธุรการ'][i],
  category_name: categories[i % 3].name, category_id: categories[i % 3].id,
  module_name: ['Accounting', 'Budget', null, 'Accounting', 'Purchase', null, 'Finance', 'Expenses'][i],
  function_name: ['General Ledger › Journal Vouchers', 'Planning › OPEX', null, null, 'Requests › Purchase Request', null, 'Payments', null][i],
  priority: ['high', 'medium', 'urgent', 'low', 'medium', 'low', 'high', 'urgent'][i],
  status,
  assignee_name: i === 7 ? null : profiles[i % 3].full_name, assigned_to: i === 7 ? null : profiles[i % 3].id,
  due_date: i < 3 ? '2026-12-05' : '2026-12-20',
  resolution: null,
  is_overdue: i < 3 && ['new', 'pending', 'in_progress'].includes(status),
  attachment_count: [2, 0, 1, 0, 0, 0, 3, 0][i], note_count: [1, 0, 0, 2, 0, 0, 0, 0][i],
  created_by_name: profiles[1].full_name, created_at: now, updated_by_name: profiles[2].full_name, updated_at: now,
}));
function mondayWeeksAgo(n: number): string {
  const d = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - n * 7);
  return d.toISOString().slice(0, 10);
}

const summary = {
  generated_at: now, total: 8,
  by_status: { new: 2, pending: 1, in_progress: 2, resolved: 1, closed: 1, rejected: 1 },
  by_priority: { low: 2, medium: 2, high: 2, urgent: 2 }, overdue: 3,
  by_category: [{ id: CAT[0], name: 'ฮาร์ดแวร์', count: 3 }, { id: CAT[1], name: 'ซอฟต์แวร์', count: 3 }, { id: CAT[2], name: 'เครือข่าย', count: 2 }],
  by_assignee: [{ id: ADMIN, name: 'สมศักดิ์ ผู้ดูแล', count: 3, open: 2, new: 1, pending: 0, in_progress: 1, overdue: 1 }, { id: S1, name: 'สมหญิง ใจดี', count: 3, open: 1, new: 0, pending: 1, in_progress: 0, overdue: 0 }, { id: S2, name: 'วิชัย ขยันงาน', count: 1, open: 1, new: 0, pending: 0, in_progress: 1, overdue: 2 }, { id: null, name: 'ยังไม่มอบหมาย', count: 1, open: 1, new: 1, pending: 0, in_progress: 0, overdue: 0 }],
  previous_total: 6,
  by_priority_open: { low: 1, medium: 1, high: 1, urgent: 2 },
  attention: { overdue: 3, due_soon: 2, unassigned: 1 },
  resolution: { resolved: 2, avg_days: 2.5, with_due: 2, on_time: 1 },
  by_company: [
    ...Array.from({ length: 11 }, (_, i) => ({ id: `co-${i}`, name: i === 0 ? 'Boss House' : `Company ${i}`, count: 12 - i, open: 1 })),
    { id: null, name: null, count: 2, open: 2 },
  ],
  by_module: [{ id: 'm1', name: 'Accounting', count: 5, open: 3 }, { id: 'm2', name: 'Budget', count: 2, open: 1 }, { id: null, name: null, count: 1, open: 0 }],
  by_department: [{ name: 'Accounting', count: 4, open: 2 }, { name: 'IT', count: 3, open: 1 }, { name: null, count: 1, open: 1 }],
  // ລາຍອາທິດ 12 ອາທິດຫຼ້າສຸດ (ຕົ້ນອາທິດວັນຈັນ) ແບບດຽວກັບ date_trunc('week') ຂອງ SQL
  timeline: Array.from({ length: 12 }, (_, i) => ({ period: mondayWeeksAgo(11 - i), created: [3, 5, 2, 8, 6, 4, 9, 7, 5, 11, 6, 8][i], resolved: [2, 4, 3, 6, 5, 4, 7, 8, 4, 9, 7, 5][i] })),
};
const detail = {
  ...cases[0], description: 'กระดาษติดบ่อยหลังเปลี่ยนตลับหมึก\nเกิดขึ้นทุกเช้า', note: null, created_by: S1, updated_by: S2,
  category: { id: CAT[0], name: 'ฮาร์ดแวร์' }, assignee: { id: ADMIN, full_name: profiles[0].full_name },
  creator: { id: S1, full_name: profiles[1].full_name }, updater: { id: S2, full_name: profiles[2].full_name },
};
const history = [
  { id: 'h3', case_id: detail.id, case_number: detail.case_number, changed_by: S2, action: 'status_changed', old_value: { status: 'new' }, new_value: { status: 'high' === 'x' ? '' : 'new' }, note: 'รับเรื่องแล้ว กำลังตรวจสอบ', created_at: now, actor: { full_name: profiles[2].full_name } },
  { id: 'h2', case_id: detail.id, case_number: detail.case_number, changed_by: S2, action: 'updated', old_value: { title: 'เครื่องพิมพ์เสีย' }, new_value: { title: detail.title }, note: null, created_at: now, actor: { full_name: profiles[2].full_name } },
  { id: 'h1', case_id: detail.id, case_number: detail.case_number, changed_by: S1, action: 'created', old_value: null, new_value: { title: 'เครื่องพิมพ์เสีย' }, note: null, created_at: now, actor: { full_name: profiles[1].full_name } },
];

function b64url(o: object) {
  return Buffer.from(JSON.stringify(o)).toString('base64url');
}

const uploads: { path: string; method: string; contentType?: string; size?: number; body?: string }[] = [];
const fnCalls: { name: string; body: string }[] = [];
const settingWrites: string[] = [];
const dashCalls: string[] = [];

async function mockSupabase(page: Page, me: string) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: me, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  const user = { id: me, aud: 'authenticated', role: 'authenticated', email: profiles.find((p) => p.id === me)!.email, app_metadata: {}, user_metadata: {}, created_at: now };
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, JSON.stringify({
    access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'fake-refresh', user,
  })]);

  await page.route(`${SUPA}/**`, async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const single = (req.headers().accept ?? '').includes('vnd.pgrst.object');
    const send = (body: unknown, total?: number) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: total !== undefined ? { 'content-range': `0-${Math.max(0, total - 1)}/${total}`, 'access-control-expose-headers': 'content-range' } : {},
      body: JSON.stringify(single && Array.isArray(body) ? body[0] ?? null : body),
    });
    if (path.startsWith('/auth/v1/user')) return send(user);
    if (path === '/rest/v1/rpc/purge_expired_trash') return send([]);
    if (path === '/rest/v1/rpc/list_trash') {
      return send([
        { kind: 'case', id: cases[1].id, case_id: cases[1].id, case_number: cases[1].case_number, label: cases[1].title, file_type: null, file_size: 245760, file_count: 2, deleted_at: now, deleted_by_name: profiles[0].full_name },
        { kind: 'attachment', id: 'att-trash-1', case_id: detail.id, case_number: detail.case_number, label: 'screenshot-20261216-100026.webp', file_type: 'image/webp', file_size: 93700, file_count: 1, deleted_at: new Date(Date.now() - 28 * 864e5).toISOString(), deleted_by_name: profiles[1].full_name },
      ]);
    }
    if (path === '/rest/v1/rpc/restore_case' || path === '/rest/v1/rpc/restore_attachment' || path === '/rest/v1/rpc/purge_trash') {
      fnCalls.push({ name: path.split('/').pop()!, body: req.postData() ?? '' });
      return send(path.endsWith('purge_trash') ? [] : 'ok');
    }
    if (path === '/rest/v1/rpc/trash_case' && req.method() === 'POST') {
      fnCalls.push({ name: 'trash_case', body: req.postData() ?? '' });
      const id = JSON.parse(req.postData() ?? '{}').p_case_id;
      // CASE-2026-00003 ຈຳລອງວ່າລຶບບໍ່ໄດ້ ເພື່ອທົດສອບກໍລະນີລົ້ມເຫຼວ
      if (cases.find((c) => c.id === id)?.case_number === 'CASE-2026-00003') return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'boom' }) });
      return send(cases.find((c) => c.id === id)?.case_number ?? '');
    }
    if (path === '/rest/v1/profiles') {
      const id = url.searchParams.get('id');
      return send(id ? profiles.filter((p) => `eq.${p.id}` === id) : profiles);
    }
    if (path === '/rest/v1/case_categories') return send(categories);
    if (path === '/rest/v1/departments') return send(departments);
    if (path === '/rest/v1/companies') return send(companies);
    if (path === '/rest/v1/case_modules') return send(modules);
    if (path === '/rest/v1/case_functions') return send(functions);
    if (path === '/rest/v1/system_settings' && req.method() === 'POST') { settingWrites.push(req.postData() ?? ''); return send(null); }
    if (path === '/rest/v1/system_settings') return send([{ id: 's1', setting_key: 'organization_name', setting_value: 'สำนักงานตัวอย่าง', updated_at: now, updated_by: ADMIN }]);
    if (path === '/rest/v1/rpc/dashboard_summary') { dashCalls.push(req.postData() ?? ''); return send(summary); }
    if (path === '/rest/v1/cases_report') return send(cases, cases.length);
    if (path === '/rest/v1/cases') return send([detail]);
    if (path === '/rest/v1/case_history') return send(history, history.length);
    if (path.startsWith('/storage/v1/object/case-attachments/')) {
      uploads.push({ path, method: req.method(), contentType: req.headers()['content-type'], size: req.postDataBuffer()?.length ?? 0 });
      return send({ Key: path });
    }
    if (path === '/rest/v1/case_attachments') {
      if (req.method() === 'POST') uploads.push({ path, method: 'POST', body: req.postData() ?? '' });
      return send(req.method() === 'POST' ? null : []);
    }
    return route.fulfill({ status: 404, body: '{}' });
  });
}

test('admin dashboard renders tiles, charts and tables', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.locator('.stat-label', { hasText: 'ເຄສທັງໝົດ' })).toBeVisible();
  await expect(page.locator('.stat-tile', { hasText: 'ເຄສທັງໝົດ' })).toContainText('2 ຈາກຊ່ວງກ່ອນ');
  await expect(page.locator('.stat-tile', { hasText: 'ກາຍກຳນົດ' })).toContainText('ໃກ້ຄົບກຳນົດອີກ 2 ເຄສ');
  await expect(page.locator('.stat-tile', { hasText: 'ປິດແລ້ວ' })).toContainText('ສຳເລັດຕາມກຳນົດ 50%');
  await expect(page.locator('.stat-tile')).toHaveCount(4);
  await expect(page.locator('a.stat-tile', { hasText: 'ຍັງຄ້າງ' })).toHaveAttribute('href', /status=open/);
  // ວົງມົນສະຖານະ: ຈຳນວນລວມຢູ່ກາງ ແລະ ລິ້ງໄປລາຍການເຄສ
  await expect(page.getByRole('img', { name: /ທັງໝົດ 8 ເຄສ/ })).toBeVisible();
  await expect(page.locator('.donut-legend').getByRole('link', { name: 'ເຄສໃໝ່' })).toHaveAttribute('href', /status=new/);
  // ກຣາຟແທ່ງຄູ່ ຮັບເຂົ້າ / ແກ້ໄຂແລ້ວ ພ້ອມຕົວເລກເທິງແທ່ງ
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();
  await expect(page.locator('.recharts-label-list').first()).toBeVisible();
  await page.screenshot({ path: `test-results/dashboard-${info.project.name}.png`, fullPage: true });
  const timeline = page.locator('section', { has: page.getByRole('heading', { name: 'ຮັບເຂົ້າ ທຽບກັບ ແກ້ໄຂແລ້ວ' }) });
  await expect(timeline.locator('.recharts-bar-rectangle')).toHaveCount(24);
  await timeline.getByRole('button', { name: 'ຕາຕະລາງ' }).click();
  await expect(timeline.getByRole('cell', { name: '11', exact: true })).toBeVisible();
  await expect(timeline.getByRole('row', { name: / 11 9$/ })).toBeVisible();
  // ຕາຕະລາງ
  await expect(page.getByRole('heading', { name: 'ຕ້ອງຈັດການດ່ວນ' })).toBeVisible();
  // ຕາຕະລາງດ່ວນ: ບອກເຫດຜົນ ແລະ ລາຍລະອຽດສັ້ນໆ
  const urgent = page.locator('section', { has: page.getByRole('heading', { name: 'ຕ້ອງຈັດການດ່ວນ' }) });
  await expect(urgent.getByRole('columnheader', { name: 'ເຫດຜົນ' })).toBeVisible();
  await expect(urgent.getByText(/^ກາຍກຳນົດ \d+ ວັນ$/).first()).toBeVisible();
  await expect(urgent.locator('.reason-unassigned', { hasText: 'ຍັງບໍ່ມອບໝາຍ' })).toHaveCount(1);
  await expect(urgent.locator('.dash-case-desc').first()).toHaveText('กระดาษติดบ่อยหลังเปลี่ยนตลับหมึก เกิดขึ้นทุกเช้า');
  const team = page.locator('section', { has: page.getByRole('heading', { name: 'ແຕ່ລະຄົນຖືເຄສ' }) });
  await expect(team.getByRole('columnheader', { name: 'ກາຍກຳນົດ' })).toBeVisible();
  await expect(team.getByRole('row').nth(1)).toContainText('สมศักดิ์ ผู้ดูแล');
  await expect(team.getByRole('row').last()).toContainText('ຍັງບໍ່ມອບໝາຍ');
  const sources = page.locator('section', { has: page.getByRole('heading', { name: 'ເຄສມາຈາກໃສ' }) });
  // 11 ບໍລິສັດ: 9 ອັນດັບ + "ອື່ນໆ (2 ລາຍການ)" + ບໍ່ລະບຸ
  await expect(sources.getByText('ອື່ນໆ (2 ລາຍການ)')).toBeVisible();
  await expect(sources.getByRole('link', { name: 'Boss House' })).toHaveAttribute('href', /companyId=co-0/);
  await sources.getByRole('button', { name: 'Module' }).click();
  await expect(sources.getByRole('link', { name: 'Accounting' })).toHaveAttribute('href', /moduleId=m1/);
  await sources.getByRole('button', { name: 'ປະເພດເຄສ' }).click();
  await expect(sources.getByRole('row', { name: /ฮาร์ดแวร์ 3 - -/ })).toBeVisible();
  await sources.getByRole('button', { name: 'BU & ບໍລິສັດ' }).click();
  if (info.project.name === 'desktop') await expect(page.getByRole('link', { name: 'ຈັດການຜູ້ໃຊ້ງານ' })).toBeVisible();
});

test('open filter lists new, pending and in-progress cases together', async ({ page }) => {
  await mockSupabase(page, ADMIN);
  const req = page.waitForRequest((r) => r.url().includes('/rest/v1/cases_report') && decodeURIComponent(r.url()).includes('status=in.(new,pending,in_progress)') && r.method() === 'GET');
  await page.goto('/cases?status=open');
  await req;
  await expect(page.getByRole('tab', { name: /ຍັງຄ້າງ/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: /ທັງໝົດ/ }).click();
  await expect(page).not.toHaveURL(/status=open/);
});

test('department filter narrows the case list and stays in the URL', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/cases');
  const sel = page.getByRole('combobox', { name: 'ໜ່ວຍງານ/ພະແນກ' });
  await expect(sel.locator('option').first()).toHaveText('ທຸກໜ່ວຍງານ/ພະແນກ');
  const name = departments[0].name;
  const req = page.waitForRequest((r) => r.url().includes('/rest/v1/cases_report') && decodeURIComponent(r.url()).includes(`department=eq.${name}`) && r.method() === 'GET');
  await sel.selectOption(name);
  await req;
  await expect(page).toHaveURL(new RegExp(`department=${encodeURIComponent(name).replace(/%20/g, '\\+')}`));
  await page.screenshot({ path: `test-results/cases-department-${info.project.name}.png` });
});

async function xlsx(rows: (string | null)[][]): Promise<Buffer> {
  const { default: write } = await import('write-excel-file/node');
  return write(rows.map((r) => r.map((v) => (v === null ? null : { value: v })))).toBuffer();
}

test('staff imports cases from Excel: rows are checked, duplicates held back, only saved rows reported', async ({ page }, info) => {
  await mockSupabase(page, S1);
  const posted: unknown[][] = [];
  await page.route(`${SUPA}/rest/v1/cases*`, async (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      const body = JSON.parse(req.postData() ?? '[]') as unknown[];
      const list = Array.isArray(body) ? body : [body];
      posted.push(list);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(list.map((_, i) => ({ case_number: `CASE-2026-0010${i}` }))) });
    }
    if (req.url().includes('received_date=gte')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ received_date: '2026-12-02', title: 'มีอยู่แล้ว', reporter_name: 'ข' }]) });
    }
    return route.fallback();
  });
  await page.goto('/import');
  await expect(page.getByRole('heading', { name: 'ນຳເຂົ້າຂໍ້ມູນ' })).toBeVisible();
  // Staff ນຳເຂົ້າໄດ້ສະເພາະເຄສ (ລາຍການຕັ້ງຄ່າເປັນສິດ Admin)
  await expect(page.getByRole('tablist')).toHaveCount(0);
  // ແບບຟອມ: ແຜ່ນທຳອິດເປັນຫົວຖັນ, ແຜ່ນທີສອງເປັນຄ່າທີ່ໃຊ້ໄດ້ຈາກລະບົບ
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'ດາວໂຫຼດແບບຟອມເຄສ' }).click();
  const { default: readXlsx } = await import('read-excel-file/node');
  const sheets = await readXlsx(await (await dl).path());
  expect(sheets.map((s) => s.sheet)).toEqual(['Cases', 'ຄ່າທີ່ໃຊ້ໄດ້']);
  expect(sheets[0].data[0]).toContain('ຫົວຂໍ້ເລື່ອງ *');
  expect(sheets[1].data.map((r) => r[0])).toContain('ฮาร์ดแวร์');
  const file = await xlsx([
    ['ວັນທີຮັບເລື່ອງ', 'ຫົວຂໍ້ເລື່ອງ *', 'ປະເພດເຄສ *', 'ຊື່ຜູ້ແຈ້ງ *', 'ໜ່ວຍງານ/ພະແນກ', 'BU & ບໍລິສັດ', 'Module', 'Function', 'ສະຖານະ', 'ຜູ້ຮັບຜິດຊອບ', 'ເລກເຄສເກົ່າ'],
    ['01/12/2026', 'นำเข้าเคสแรก', 'ฮาร์ดแวร์', 'ก', 'Accounting', 'Boss House', null, null, 'Closed', 's1@test.local', 'OLD-7'],
    ['01/12/2026', 'ประเภทผิด', 'ไม่มีประเภทนี้', 'ก', null, null, null, null, null, null, null],
    ['02/12/2026', 'มีอยู่แล้ว', 'ซอฟต์แวร์', 'ข', null, null, null, null, null, null, null],
    ['03/12/2026', 'เคสมีโมดูล', 'ซอฟต์แวร์', 'ค', null, null, 'Accounting', 'Customers › Invoices', 'ກຳລັງດຳເນີນການ', null, null],
  ]);
  await page.locator('#import-file').setInputFiles({ name: 'cases.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: file });
  const summary = page.locator('.import-summary');
  await expect(summary).toContainText('2ພ້ອມນຳເຂົ້າ');
  await expect(summary).toContainText('1ອາດຊ້ຳກັບເຄສທີ່ມີ');
  await expect(summary).toContainText('1ມີບັນຫາ (ຈະບໍ່ນຳເຂົ້າ)');
  await expect(page.getByText('ບໍ່ພົບປະເພດເຄສ "ไม่มีประเภทนี้" ໃນລະບົບ')).toBeVisible();
  await page.screenshot({ path: `test-results/import-preview-${info.project.name}.png`, fullPage: true });

  await page.getByRole('button', { name: 'ນຳເຂົ້າ 2 ເຄສ' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'ນຳເຂົ້າ', exact: true }).click();
  await expect(page.getByText('ບັນທຶກເຄສແລ້ວ 2 ເຄສ').first()).toBeVisible();
  expect(posted).toHaveLength(1);
  const sent = posted[0] as Record<string, unknown>[];
  expect(sent.map((r) => r.title)).toEqual(['นำเข้าเคสแรก', 'เคสมีโมดูล']);
  expect(sent[0]).toMatchObject({ category_id: CAT[0], department: 'Accounting', company_id: 'co2', status: 'closed', assigned_to: S1, note: 'ເລກເຄສເກົ່າ: OLD-7' });
  expect(sent[1]).toMatchObject({ module_id: MOD[0], function_id: functions[0].id, status: 'in_progress' });
  expect(sent[0]).not.toHaveProperty('case_number');
  expect(sent[0]).not.toHaveProperty('created_by');
  await page.screenshot({ path: `test-results/import-done-${info.project.name}.png`, fullPage: true });
});

test('admin imports departments and skips names that already exist', async ({ page }) => {
  await mockSupabase(page, ADMIN);
  const posted: unknown[] = [];
  await page.route(`${SUPA}/rest/v1/departments*`, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = JSON.parse(route.request().postData() ?? '[]') as unknown[];
    posted.push(...body);
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(body.map((_, i) => ({ id: `new${i}` }))) });
  });
  await page.goto('/import');
  await page.getByRole('tab', { name: 'ໜ່ວຍງານ/ພະແນກ' }).click();
  await page.locator('#import-file').setInputFiles({ name: 'd.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await xlsx([['ຊື່'], ['accounting'], ['HR'], ['Logistics'], ['hr']]) });
  await expect(page.locator('.import-summary')).toContainText('2ພ້ອມນຳເຂົ້າ');
  await page.getByRole('button', { name: 'ນຳເຂົ້າ 2 ລາຍການ' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'ນຳເຂົ້າ', exact: true }).click();
  await expect(page.locator('.panel-body', { hasText: 'ເພີ່ມໜ່ວຍງານ/ພະແນກແລ້ວ 2 ລາຍການ' })).toBeVisible();
  expect(posted).toEqual([{ name: 'HR', sort_order: 4 }, { name: 'Logistics', sort_order: 5 }]);
});

test('history page groups consecutive events per case under day headings', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  const other = { ...history[2], id: 'h0', case_id: 'other-case', case_number: 'CASE-2026-00099', created_at: yesterday, new_value: { title: 'เคสเมื่อวาน' } };
  const rows = [...history, other];
  // route ທີ່ລົງທະບຽນທີຫຼັງຈະຖືກໃຊ້ກ່ອນ
  await page.route(`${SUPA}/rest/v1/case_history*`, (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'content-range': `0-${rows.length - 1}/${rows.length}` }, body: JSON.stringify(rows),
  }));
  await page.goto('/history');
  await expect(page.locator('.feed-day-title').first()).toContainText('ມື້ນີ້');
  await expect(page.locator('.feed-day-title').nth(1)).toContainText('ມື້ວານ');
  const groups = page.locator('.feed-group');
  await expect(groups).toHaveCount(2);
  await expect(groups.first().locator('.feed-line')).toHaveCount(1);
  await groups.first().getByRole('button', { name: 'ເບິ່ງອີກ 2 ລາຍການ' }).click();
  await expect(groups.first().locator('.feed-line')).toHaveCount(3);
  await groups.first().getByRole('button', { name: 'ຍຸບລົງ' }).click();
  await expect(groups.first().locator('.feed-line')).toHaveCount(1);
  await expect(groups.first().getByRole('link', { name: detail.case_number })).toBeVisible();
  await expect(groups.nth(1)).toContainText('CASE-2026-00099');
  await page.screenshot({ path: `test-results/history-${info.project.name}.png`, fullPage: true });
});

test('language switch shows the UI in English and back to Lao', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/');
  await expect(page.locator('.stat-label', { hasText: 'ເຄສທັງໝົດ' })).toBeVisible();
  await page.getByRole('button', { name: 'EN' }).click();
  await expect(page.locator('.stat-label', { hasText: 'Total cases' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Where cases come from' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.screenshot({ path: `test-results/en-dashboard-${info.project.name}.png`, fullPage: true });
  for (const [path, file] of [['/cases', 'cases'], ['/cases/new', 'create'], ['/history', 'history'], ['/reports', 'reports'], [`/cases/${detail.id}`, 'detail']]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `test-results/en-${file}-${info.project.name}.png`, fullPage: true });
  }
  await page.goto('/cases/new');
  await expect(page.getByText('Fields marked * are required')).toBeVisible();
  await page.getByRole('button', { name: 'ລາວ' }).click();
  await expect(page.getByText('ຊ່ອງທີ່ມີ * ຈຳເປັນຕ້ອງປ້ອນ')).toBeVisible();
});

test('case list renders rows, badges and pagination', async ({ page }, info) => {
  await mockSupabase(page, S1);
  await page.goto('/cases');
  await expect(page.getByText('CASE-2026-00001').filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('.badge-overdue').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/ສະແດງ 1–8 ຈາກ 8 ລາຍການ/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^ລຶບ CASE-/ })).toHaveCount(0); // Staff ລຶບບໍ່ໄດ້
  await page.screenshot({ path: `test-results/cases-${info.project.name}.png`, fullPage: true });
  if (info.project.name === 'desktop') {
    await expect(page.getByRole('columnheader', { name: 'Module' })).toBeVisible();
    await expect(page.getByRole('cell', { name: /Accounting.*General Ledger › Journal Vouchers/ })).toBeVisible();
    await expect(page.getByRole('table').getByTitle('ໄຟລ໌ແນບ 2 ໄຟລ໌')).toBeVisible();
    await expect(page.locator('th', { hasText: 'BU & ບໍລິສັດ / ປະເພດ' })).toHaveCount(1); // ສະແດງເມື່ອຈໍ ≥ 1400px
  }
  // ແຖບສະຖານະ (ພ້ອມຈຳນວນ) ແລະ ກອງດ່ວນ
  await expect(page.getByRole('tab', { name: /ທັງໝົດ\s*8/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: /ກຳລັງດຳເນີນການ/ }).click();
  await expect(page).toHaveURL(/status=in_progress/);
  await page.getByRole('button', { name: 'ເຄສຂອງຂ້ອຍ' }).click();
  await expect(page).toHaveURL(new RegExp(`assignedTo=${S1}`));
  await expect(page.getByRole('button', { name: 'ເຄສຂອງຂ້ອຍ' })).toHaveAttribute('aria-pressed', 'true');
});

test('admin deletes a case from the list after confirming', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/cases');
  const btn = page.getByRole('button', { name: 'ລຶບ CASE-2026-00002' }).filter({ visible: true });
  await expect(btn).toBeVisible();
  await page.screenshot({ path: `test-results/cases-admin-${info.project.name}.png`, fullPage: true });
  const before = fnCalls.length;
  await btn.click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('CASE-2026-00002');
  await dlg.getByRole('button', { name: 'ຍົກເລີກ' }).click();
  await expect(dlg).toHaveCount(0);
  expect(fnCalls.length).toBe(before); // ຍົກເລີກແລ້ວບໍ່ຖືກລຶບ
  // ຊັ້ນທີ 2: ຍົກເລີກກໍບໍ່ຖືກລຶບ
  await btn.click();
  await dlg.getByRole('button', { name: 'ຕໍ່ໄປ' }).click();
  await expect(dlg).toContainText('ຢືນຢັນອີກຄັ້ງ');
  await dlg.getByRole('button', { name: 'ຍົກເລີກ' }).click();
  await expect(dlg).toHaveCount(0);
  expect(fnCalls.length).toBe(before);
  // ຢືນຢັນຄົບ 2 ຊັ້ນ ຈຶ່ງລຶບ; ປຸ່ມຊັ້ນທີ 2 ລັອກໄວ້ກ່ອນ
  await btn.click();
  await dlg.getByRole('button', { name: 'ຕໍ່ໄປ' }).click();
  const final = dlg.getByRole('button', { name: /ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ/ });
  await expect(final).toBeDisabled();
  await page.screenshot({ path: `test-results/delete-step2-${info.project.name}.png` });
  expect(fnCalls.length).toBe(before);
  await expect(final).toBeEnabled({ timeout: 4000 });
  await final.click();
  await expect(page.getByText('ຍ້າຍເຄສ CASE-2026-00002 ໄປຖັງຂີ້ເຫຍື້ອແລ້ວ')).toBeVisible();
  const call = fnCalls.slice(before);
  expect(call).toHaveLength(1);
  expect(JSON.parse(call[0].body).p_case_id).toBe(cases.find((c) => c.case_number === 'CASE-2026-00002')!.id);
});

test('admin selects several cases and deletes them together', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/cases');
  const check = (n: string) => page.getByRole('checkbox', { name: `ເລືອກ ${n}` }).filter({ visible: true });
  await check('CASE-2026-00002').check();
  await check('CASE-2026-00003').check();
  await check('CASE-2026-00005').check();
  await expect(page.getByText('ເລືອກແລ້ວ 3 ເຄສ')).toBeVisible();
  await check('CASE-2026-00005').uncheck();
  await expect(page.getByText('ເລືອກແລ້ວ 2 ເຄສ')).toBeVisible();
  if (info.project.name === 'desktop') {
    // ເລືອກທັງໝົດ / ຍົກເລີກທັງໝົດໃນໜ້ານີ້
    const all = page.getByRole('checkbox', { name: 'ເລືອກທັງໝົດໃນໜ້ານີ້' });
    await all.check();
    await expect(page.getByText('ເລືອກແລ້ວ 8 ເຄສ')).toBeVisible();
    await all.uncheck();
    await expect(page.getByText(/ເລືອກແລ້ວ/)).toHaveCount(0);
    await check('CASE-2026-00002').check();
    await check('CASE-2026-00003').check();
  }
  await page.screenshot({ path: `test-results/cases-bulk-${info.project.name}.png`, fullPage: true });
  const before = fnCalls.length;
  await page.getByRole('button', { name: 'ລຶບທີ່ເລືອກ (2)' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('CASE-2026-00002');
  await expect(dlg).toContainText('CASE-2026-00003');
  await dlg.getByRole('button', { name: 'ຕໍ່ໄປ' }).click();
  await expect(dlg).toContainText('2 ເຄສ');
  await dlg.getByRole('button', { name: /ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ/ }).click(); // ລໍຖ້າປຸ່ມປົດລັອກເອງ
  await expect(page.getByText('ຍ້າຍ 1 ເຄສ ໄປຖັງຂີ້ເຫຍື້ອແລ້ວ')).toBeVisible();
  await expect(page.getByText(/ລຶບບໍ່ສຳເລັດ 1 ເຄສ: CASE-2026-00003/)).toBeVisible();
  expect(fnCalls.slice(before)).toHaveLength(2);
  // ເຄສທີ່ລຶບບໍ່ສຳເລັດຍັງຖືກເລືອກໄວ້ ໃຫ້ລອງໃໝ່ໄດ້
  await expect(page.getByText('ເລືອກແລ້ວ 1 ເຄສ')).toBeVisible();
  await expect(check('CASE-2026-00003')).toBeChecked();
});

test('staff sees no checkboxes in the case list', async ({ page }) => {
  await mockSupabase(page, S1);
  await page.goto('/cases');
  await expect(page.getByText('CASE-2026-00001').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^ເລືອກ/ })).toHaveCount(0);
});

test('status dialog offers no closed or rejected option', async ({ page }) => {
  await mockSupabase(page, ADMIN);
  await page.goto(`/cases/${detail.id}`);
  await page.getByRole('button', { name: 'ປ່ຽນສະຖານະ' }).click();
  const opts = await page.getByLabel('ສະຖານະໃໝ່').locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(opts).toEqual(['new', 'pending', 'in_progress', 'resolved']);
});

test('case detail renders info, history and staff has no delete button', async ({ page }, info) => {
  await mockSupabase(page, S1);
  await page.goto(`/cases/${detail.id}`);
  await expect(page.getByRole('heading', { name: 'CASE-2026-00001' })).toBeVisible();
  await expect(page.getByText('รับเรื่องแล้ว กำลังตรวจสอบ')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ຂໍ້ມູນເຄສ' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'ຄວາມຄືບໜ້າ' }).locator('[aria-current="step"]')).toContainText('ເຄສໃໝ່');
  await expect(page.getByRole('button', { name: 'ລຶບເຄສ' })).toHaveCount(0);
  await page.screenshot({ path: `test-results/detail-${info.project.name}.png`, fullPage: true });
});

test('case history folds long text and merges back-to-back edits', async ({ page }, info) => {
  await mockSupabase(page, S1);
  const t0 = Date.parse(now);
  const long = (i: number) => `รายละเอียดฉบับที่ ${i} `.repeat(20);
  const edits = Array.from({ length: 6 }, (_, i) => ({
    id: `e${i}`, case_id: detail.id, case_number: detail.case_number, changed_by: S2, action: 'updated',
    old_value: { description: long(5 - i) }, new_value: { description: long(6 - i) }, note: null,
    created_at: new Date(t0 - i * 4 * 60_000).toISOString(), actor: { full_name: profiles[2].full_name },
  }));
  const rows = [...edits, history[2]];
  await page.route(`${SUPA}/rest/v1/case_history*`, (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    headers: { 'content-range': `0-${rows.length - 1}/${rows.length}`, 'access-control-expose-headers': 'content-range' },
    body: JSON.stringify(rows),
  }));
  await page.goto(`/cases/${detail.id}`);
  const tl = page.locator('ol.timeline');
  await expect(tl.getByText('ແກ້ໄຂຂໍ້ມູນ 6 ຄັ້ງ')).toBeVisible();
  await expect(tl.locator(':scope > li')).toHaveCount(2);
  await expect(tl.getByText(long(6).trim())).toBeHidden();
  await page.screenshot({ path: `test-results/history-compact-${info.project.name}.png`, fullPage: true });
  await tl.getByText('ເບິ່ງການປ່ຽນແປງ').click();
  await expect(tl.getByText(long(6).trim())).toBeVisible();
  await expect(tl.getByText(long(0).trim())).toBeVisible();
  await tl.getByRole('button', { name: 'ເບິ່ງແຕ່ລະຄັ້ງ' }).click();
  await expect(tl.locator('.hist-sub > li')).toHaveCount(6);
  await page.screenshot({ path: `test-results/history-expanded-${info.project.name}.png`, fullPage: true });
});

test('staff cannot open admin pages', async ({ page }) => {
  await mockSupabase(page, S1);
  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.goto('/backup');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ສຳຮອງຂໍ້ມູນ' })).toHaveCount(0);
});

test('admin downloads a backup as Excel and JSON', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/backup');
  await expect(page.getByRole('heading', { name: 'ສຳຮອງຂໍ້ມູນ' })).toBeVisible();
  await expect(page.getByText('ຍັງບໍ່ເຄີຍສຳຮອງຂໍ້ມູນ')).toBeVisible();
  const before = settingWrites.length;

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'ດາວໂຫຼດເປັນ Excel' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^cmd-backup-\d{8}-\d{4}\.xlsx$/);
  const { default: readXlsx } = await import('read-excel-file/node');
  const sheets = await readXlsx(await file.path());
  expect(sheets.map((x) => x.sheet)).toEqual(['summary', 'profiles', 'system_settings', 'case_categories', 'case_modules', 'case_functions', 'departments', 'companies', 'cases', 'case_history', 'case_attachments']);
  const caseSheet = sheets.find((x) => x.sheet === 'cases')!.data;
  expect(caseSheet[0]).toContain('case_number');
  expect(caseSheet[1]).toContain(detail.case_number);
  const hist = sheets.find((x) => x.sheet === 'case_history')!.data;
  expect(hist.length).toBe(history.length + 1);
  expect(sheets.find((x) => x.sheet === 'case_attachments')!.data[0][0]).toBe('(ບໍ່ມີຂໍ້ມູນ)');
  await expect(page.getByText('ສຳຮອງສຳເລັດ')).toBeVisible();
  await page.screenshot({ path: `test-results/backup-${info.project.name}.png`, fullPage: true });

  const dj = page.waitForEvent('download');
  await page.getByRole('button', { name: 'ດາວໂຫຼດເປັນ JSON' }).click();
  const json = JSON.parse(fs.readFileSync(await (await dj).path(), 'utf8'));
  expect(json.format).toBe('cmd-case-backup');
  expect(json.counts.cases).toBe(1);
  expect(json.tables.profiles.length).toBe(profiles.length);
  expect(json.tables.case_history.length).toBe(history.length);

  // ບັນທຶກເວລາສຳຮອງລ່າສຸດ 2 ຄັ້ງ (Excel + JSON)
  const writes = settingWrites.slice(before).map((w) => JSON.parse(w));
  expect(writes).toHaveLength(2);
  expect(writes[0].setting_key).toBe('last_backup');
  expect(writes[1].setting_value.format).toBe('json');
});

test('create form validates before saving', async ({ page }, info) => {
  await mockSupabase(page, S1);
  await page.goto('/cases/new');
  await page.getByRole('button', { name: 'ບັນທຶກເຄສ' }).click();
  await expect(page.getByText('ຫົວຂໍ້ເລື່ອງຕ້ອງມີຢ່າງໜ້ອຍ 3 ຕົວອັກສອນ')).toBeVisible();
  await expect(page.getByText('ກະລຸນາເລືອກປະເພດເຄສ')).toBeVisible();
  await page.screenshot({ path: `test-results/create-${info.project.name}.png`, fullPage: true });
});

test('module/function search box filters across modules and fills both fields', async ({ page }, info) => {
  await mockSupabase(page, S1);
  await page.goto('/cases/new');
  const box = page.getByRole('combobox', { name: 'Module / Function' });
  await box.click();
  const options = page.getByRole('listbox', { name: 'Module / Function' }).getByRole('option');
  await expect(options).toHaveCount(3);
  await page.screenshot({ path: `test-results/picker-open-${info.project.name}.png` });
  await box.fill('journal');
  await expect(options).toHaveText(['General Ledger › Journal Vouchers']);
  await box.press('Enter');
  await expect(box).toHaveValue('Accounting › General Ledger › Journal Vouchers');
  await box.click();
  await box.fill('opex');
  await options.first().click();
  await expect(box).toHaveValue('Budget › Planning › OPEX');
  await box.fill('ไม่มีแน่นอน');
  await expect(page.getByText('ບໍ່ພົບລາຍການ')).toBeVisible();
  await box.press('Escape');
  await expect(box).toHaveValue('Budget › Planning › OPEX');
  await page.getByRole('button', { name: 'ລ້າງ Module / Function' }).click();
  await expect(box).toHaveValue('');
});

test('department search box lists active departments and filters by typing', async ({ page }) => {
  await mockSupabase(page, S1);
  await page.goto('/cases/new');
  const box = page.getByRole('combobox', { name: 'ໜ່ວຍງານ/ພະແນກ' });
  const options = page.getByRole('listbox', { name: 'ໜ່ວຍງານ/ພະແນກ' }).getByRole('option');
  await box.click();
  await expect(options).toHaveText(['Accounting', 'IT']);
  await box.fill('acc');
  await expect(options).toHaveText(['Accounting']);
  await box.press('Enter');
  await expect(box).toHaveValue('Accounting');
  await page.getByRole('button', { name: 'ລ້າງ ໜ່ວຍງານ/ພະແນກ' }).click();
  await expect(box).toHaveValue('');
});

test('BU & company search box lists active companies and filters by typing', async ({ page }, info) => {
  await mockSupabase(page, S1);
  await page.goto('/cases/new');
  const box = page.getByRole('combobox', { name: 'BU & ບໍລິສັດ' });
  const options = page.getByRole('listbox', { name: 'BU & ບໍລິສັດ' }).getByRole('option');
  await box.click();
  await expect(options).toHaveText(['AIF Group Co.,Ltd', 'Boss House']);
  await box.fill('boss');
  await expect(options).toHaveText(['Boss House']);
  await page.screenshot({ path: `test-results/company-search-${info.project.name}.png` });
  await box.press('Enter');
  await expect(box).toHaveValue('Boss House');
  await box.fill('knk');
  await expect(page.getByText('ບໍ່ພົບລາຍການ')).toBeVisible();
  await box.press('Escape');
  await expect(box).toHaveValue('Boss House');
  await page.getByRole('button', { name: 'ລ້າງ BU & ບໍລິສັດ' }).click();
  await expect(box).toHaveValue('');
});

test('admin sees the companies management page', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/companies');
  await expect(page.getByRole('heading', { name: 'BU & ບໍລິສັດ' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KNK Community Hall', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ເພີ່ມບໍລິສັດ' })).toBeVisible();
  await page.screenshot({ path: `test-results/companies-${info.project.name}.png`, fullPage: true });
});

test('admin sees the departments management page', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/departments');
  await expect(page.getByRole('cell', { name: 'Legal', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ເພີ່ມໜ່ວຍງານ/ພະແນກ' })).toBeVisible();
  await page.screenshot({ path: `test-results/departments-${info.project.name}.png`, fullPage: true });
});

/** จำลองการกด Ctrl+V หลังแคปหน้าจอ: clipboard มีแต่ไฟล์ภาพชื่อ image.png */
async function pasteScreenshot(page: Page) {
  await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 40; c.height = 30;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1b64be'; ctx.fillRect(0, 0, 40, 30);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
}

test('pasting a screenshot on the create page queues it as an attachment', async ({ page }, info) => {
  await mockSupabase(page, S1);
  await page.goto('/cases/new');
  await expect(page.getByText('ແຄັບໜ້າຈໍແລ້ວກົດ')).toBeVisible();
  await pasteScreenshot(page);
  await expect(page.getByText(/^screenshot-\d{8}-\d{6}\.png$/)).toBeVisible();
  await expect(page.locator('img.file-thumb')).toHaveCount(1);
  await page.getByText('ເອກະສານແນບ').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/paste-create-${info.project.name}.png` });
});

test('pasting a screenshot on the case detail page uploads it right away', async ({ page }) => {
  uploads.length = 0;
  await mockSupabase(page, S1);
  await page.goto(`/cases/${detail.id}`);
  await expect(page.getByText('(ອັບໂຫຼດທັນທີ)')).toBeVisible();
  await pasteScreenshot(page);
  await expect(page.getByText('ອັບໂຫຼດສຳເລັດ 1 ໄຟລ໌')).toBeVisible();
  expect(uploads.some((u) => /\/storage\/v1\/object\/case-attachments\/CASE-2026-00001\/.+-screenshot-\d{8}-\d{6}\.png$/.test(u.path))).toBe(true);
  expect(uploads.some((u) => u.path === '/rest/v1/case_attachments' && u.method === 'POST')).toBe(true);
});

test('a large pasted screenshot is shrunk and uploaded as WebP', async ({ page }) => {
  uploads.length = 0;
  await mockSupabase(page, S1);
  await page.goto(`/cases/${detail.id}`);
  await expect(page.getByText('(ອັບໂຫຼດທັນທີ)')).toBeVisible();
  const pngBytes = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 2600; c.height = 1600;
    const ctx = c.getContext('2d')!;
    // ຄ້າຍພາບໜ້າຈໍຈິງ: ພື້ນ gradient + ຂໍ້ຄວາມຫຼາຍແຖວ
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, '#e8f1fc'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#fde8e8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
    for (let y = 20; y < c.height; y += 22) {
      ctx.fillStyle = `hsl(${(y * 7) % 360} 60% 35%)`;
      ctx.font = `${14 + (y % 5)}px sans-serif`;
      ctx.fillText(`Invoice FR/2026/${y} Customer/Vendor Administrator ${'x'.repeat(y % 40)} ${Math.sin(y).toFixed(6)} total 1,234,567.89 LAK`, 10 + (y % 60), y);
      ctx.fillText(`Row ${y} journal voucher petty cash budget transfer ${Math.cos(y).toFixed(8)}`, 1300 + (y % 80), y);
    }
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    return blob.size;
  });
  expect(pngBytes).toBeGreaterThan(200 * 1024);
  await expect(page.getByText('ອັບໂຫຼດສຳເລັດ 1 ໄຟລ໌')).toBeVisible();
  const stored = uploads.find((u) => u.path.startsWith('/storage/'));
  expect(stored?.path).toMatch(/-screenshot-\d{8}-\d{6}\.webp$/);
  expect(stored?.size).toBeLessThan(pngBytes);
  const row = uploads.find((u) => u.path === '/rest/v1/case_attachments' && u.method === 'POST');
  expect(JSON.parse(row?.body ?? '{}')).toMatchObject({ file_type: 'image/webp', file_name: expect.stringMatching(/\.webp$/) });
});

test('pasting text into a textarea is not hijacked', async ({ page }) => {
  await mockSupabase(page, S1);
  await page.goto('/cases/new');
  const desc = page.locator('#f-description');
  await desc.focus();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'hello');
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('img.file-thumb')).toHaveCount(0);
  await expect(page.getByText(/^screenshot-/)).toHaveCount(0);
});

test('admin restores and permanently deletes items in the trash', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/trash');
  await expect(page.getByRole('heading', { name: 'ຖັງຂີ້ເຫຍື້ອ' })).toBeVisible();
  await expect(page.getByText(cases[1].case_number)).toBeVisible();
  await expect(page.getByText('screenshot-20261216-100026.webp')).toBeVisible();
  await page.screenshot({ path: `test-results/trash-${info.project.name}.png`, fullPage: true });
  const before = fnCalls.length;
  await page.getByRole('button', { name: `ກູ້ຄືນ ${cases[1].case_number}` }).click();
  await expect(page.getByText(`ກູ້ຄືນເຄສ ${cases[1].case_number} ແລ້ວ`)).toBeVisible();
  await page.getByRole('button', { name: 'ລຶບຖາວອນ screenshot-20261216-100026.webp' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'ຕໍ່ໄປ' }).click();
  await dlg.getByRole('button', { name: /ລຶບຖາວອນ/ }).click();
  await expect(page.getByText('ລຶບຖາວອນແລ້ວ')).toBeVisible();
  expect(fnCalls.slice(before).map((c) => c.name)).toEqual(['restore_case', 'purge_trash']);
  expect(JSON.parse(fnCalls[fnCalls.length - 1].body)).toEqual({ p_kind: 'attachment', p_id: 'att-trash-1' });
});

test('staff has no trash menu', async ({ page }) => {
  await mockSupabase(page, S1);
  await page.goto('/cases');
  await expect(page.getByRole('link', { name: 'ຖັງຂີ້ເຫຍື້ອ' })).toHaveCount(0);
});

test('dashboard accepts a custom date range', async ({ page }, info) => {
  await mockSupabase(page, ADMIN);
  await page.goto('/');
  await page.getByRole('button', { name: 'ກຳນົດເອງ' }).click();
  await page.getByLabel('ຈາກວັນທີ').fill('2026-12-01');
  await page.getByLabel('ຫາວັນທີ').fill('2026-12-10');
  await expect(page.getByText('10 ວັນ')).toBeVisible();
  await expect.poll(() => dashCalls.map((b) => JSON.parse(b)).some((b) => b.p_from === '2026-12-01' && b.p_to === '2026-12-10' && b.p_bucket === 'day')).toBe(true);
  await page.screenshot({ path: `test-results/dashboard-custom-${info.project.name}.png` });
});
