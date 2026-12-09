import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

/** เรียก Edge Function และดึงข้อความ error จาก body ออกมาให้ชัดเจน */
export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response;
      let msg = `${res.status}`;
      try {
        const j = await res.json();
        msg = j.error ?? msg;
      } catch {
        // ignore
      }
      if (res.status === 404 && msg === '404') msg = 'function not found';
      throw new Error(msg);
    }
    throw error;
  }
  return data as T;
}
