# Frontend: รันในเครื่องและ Deploy บน Cloudflare Pages

## รันในเครื่อง
1. คัดลอก `.env.example` เป็น `.env` แล้วใส่ `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
2. ติดตั้งและรัน
```bash
npm install
npm run dev
```
3. เปิด http://localhost:5173

## คำสั่งที่ใช้บ่อย
| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `npm run dev` | รันเว็บสำหรับพัฒนา |
| `npm run build` | ตรวจ TypeScript และสร้างไฟล์สำหรับขึ้นเว็บใน `dist/` |
| `npm test` | Unit tests ของ utilities |
| `npm run test:db` | ทดสอบ SQL และ RLS บน PGlite |
| `npm run test:functions` | ทดสอบ helper ของ Edge Functions |
| `npm run test:e2e` | ทดสอบหน้าเว็บด้วย Playwright (ชุด workflow ต้องมีบัญชีทดสอบใน `.env`) |
| `npm run build:sql` | สร้าง `supabase/setup-all.sql` ใหม่จาก migrations |

## Deploy บน Cloudflare Pages (Free)
1. Push โปรเจกต์ขึ้น GitHub หรือ GitLab
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git แล้วเลือก repository
3. ตั้งค่า build:
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Environment variables (Production และ Preview): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
5. กด Deploy แล้วจดโดเมน เช่น `https://<project>.pages.dev`

ไฟล์ `wrangler.jsonc` ตั้งค่า `not_found_handling: "single-page-application"` ทำให้เปิดลิงก์ตรงหรือกดรีเฟรชหน้าใดก็ได้ และ `public/_headers` ใส่ security headers ให้

## หลัง Deploy
1. Supabase → Authentication → URL Configuration: ตั้ง Site URL เป็นโดเมน Cloudflare Pages
2. อัปเดต CORS ของ Edge Functions:
```bash
npx supabase secrets set ALLOWED_ORIGINS="https://<project>.pages.dev,http://localhost:5173"
```

## ข้อจำกัดที่ควรรู้
- **PDF:** ปุ่ม PDF ในหน้ารายงานเปิดหน้าต่างพิมพ์ของเบราว์เซอร์ ให้เลือก "บันทึกเป็น PDF" วิธีนี้แสดงภาษาไทยถูกต้องโดยไม่ต้องฝังฟอนต์ และไม่มีค่าใช้จ่าย
- **Realtime:** ถ้าจุดสถานะข้างปุ่มรีเฟรชเป็นสีเทา แปลว่าอัปเดตอัตโนมัติไม่ทำงาน ให้กดรีเฟรช ระบบจะดึงข้อมูลใหม่เองเมื่อกลับมาออนไลน์
- **การแก้ทับกัน:** ถ้ามีคนแก้เคสเดียวกันก่อน ระบบจะปฏิเสธการบันทึกและให้โหลดข้อมูลล่าสุด
