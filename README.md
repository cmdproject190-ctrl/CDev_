# Case Management System

ระบบบันทึกและจัดการข้อมูลเคสแบบ Shared Workspace สำหรับทีม 4 คน (Admin 1, Staff 3)
React + Vite + TypeScript บน Cloudflare Pages และ Supabase (Postgres, Auth, Storage, Realtime)

- เอกสารออกแบบ: [docs/01-system-design.md](docs/01-system-design.md)
- ติดตั้ง Supabase: [docs/02-setup-supabase.md](docs/02-setup-supabase.md)
- SQL: [supabase/migrations/](supabase/migrations/) และ [supabase/seed.sql](supabase/seed.sql)
- Frontend และ Deploy: [docs/03-frontend-deploy.md](docs/03-frontend-deploy.md)
- คู่มือผู้ใช้: [docs/04-user-guide.md](docs/04-user-guide.md)
- Edge Functions: [supabase/functions/](supabase/functions/) (admin-users, delete-case)

เริ่มใช้งาน:
```bash
npm install
npm run dev
```

ทดสอบ:
```bash
npm test                 # unit tests ฝั่งเว็บ
npm run test:e2e         # หน้าเว็บด้วย Playwright
npm run test:db          # SQL + RLS บน PGlite
npm run test:functions   # Edge Function helpers บน Deno
npm run verify:backend   # ทดสอบกับ Supabase จริง (ต้องมี .env)
```
