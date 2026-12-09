/** แปลง error จาก Supabase / เครือข่าย เป็นข้อความภาษาไทยที่ผู้ใช้เข้าใจ */
export function toThaiError(err: unknown): string {
  const raw = extractMessage(err);
  const m = raw.toLowerCase();

  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request failed') || m.includes('load failed')) {
    return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง ข้อมูลยังไม่ถูกบันทึก';
  }
  if (m.includes('invalid login credentials')) return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  if (m.includes('user is banned') || m.includes('account is not active')) return 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ';
  if (m.includes('email not confirmed')) return 'บัญชียังไม่ได้ยืนยันอีเมล กรุณาติดต่อผู้ดูแลระบบ';
  if (m.includes('jwt expired') || m.includes('invalid or expired session') || m.includes('missing bearer')) {
    return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่';
  }
  if (m.includes('modified by someone else')) return 'มีผู้อื่นแก้ไขเคสนี้ก่อนหน้าแล้ว กรุณาโหลดข้อมูลล่าสุดแล้วลองอีกครั้ง';
  if (m.includes('last active admin')) return 'ไม่สามารถลดสิทธิ์หรือระงับผู้ดูแลระบบคนสุดท้ายได้';
  if (m.includes('cannot change your own role')) return 'ไม่สามารถเปลี่ยนบทบาทของตนเองได้';
  if (m.includes('cannot deactivate your own')) return 'ไม่สามารถระงับบัญชีของตนเองได้';
  if (m.includes('email already registered')) return 'อีเมลนี้มีบัญชีอยู่แล้ว';
  if (m.includes('admin only')) return 'เฉพาะผู้ดูแลระบบเท่านั้น';
  if (m.includes('assignee must be an active member')) return 'ผู้รับผิดชอบต้องเป็นสมาชิกที่ใช้งานอยู่';
  if (m.includes('category must be active')) return 'ประเภทเคสนี้ถูกปิดใช้งานแล้ว กรุณาเลือกประเภทอื่น';
  if (m.includes('cases_due_after_received')) return 'วันที่กำหนดเสร็จต้องไม่ก่อนวันที่รับเรื่อง';
  if (m.includes('case_categories_name_key') || (m.includes('duplicate key') && m.includes('categor'))) return 'มีประเภทเคสชื่อนี้อยู่แล้ว';
  if (m.includes('duplicate key')) return 'ข้อมูลซ้ำกับที่มีอยู่แล้ว';
  if (m.includes('violates foreign key') && m.includes('case_categories')) return 'ลบไม่ได้เพราะมีเคสใช้ประเภทนี้อยู่ ให้ปิดใช้งานแทน';
  if (m.includes('violates foreign key')) return 'ข้อมูลอ้างอิงไม่ถูกต้องหรือถูกใช้งานอยู่';
  if (m.includes('check constraint')) return 'ข้อมูลไม่ถูกต้องตามเงื่อนไขของระบบ กรุณาตรวจสอบอีกครั้ง';
  if (m.includes('row-level security') || m.includes('permission denied') || m.includes('not permitted')) {
    return 'คุณไม่มีสิทธิ์ทำรายการนี้';
  }
  if (m.includes('mime type') || m.includes('invalid_mime_type')) return 'ไม่รองรับไฟล์ชนิดนี้';
  if (m.includes('payload too large') || m.includes('exceeded the maximum allowed size')) return 'ไฟล์มีขนาดใหญ่เกินกำหนด';
  if (m.includes('resource already exists')) return 'มีไฟล์ชื่อนี้อยู่แล้ว';
  if (m.includes('function') && (m.includes('not found') || m.includes('404'))) {
    return 'ยังไม่ได้ติดตั้ง Edge Function บน Supabase กรุณาให้ผู้ดูแลระบบ deploy ตามคู่มือ';
  }
  return raw ? `เกิดข้อผิดพลาด: ${raw}` : 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ';
}

function extractMessage(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  if (typeof err === 'object') {
    const o = err as Record<string, unknown>;
    return String(o.message ?? o.error_description ?? o.error ?? o.details ?? '');
  }
  return String(err);
}
