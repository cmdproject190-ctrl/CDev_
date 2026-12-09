import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type RealtimeStatus = 'connecting' | 'live' | 'offline';

export interface RealtimeTarget {
  table: 'cases' | 'case_history' | 'case_attachments';
  filter?: string; // เช่น 'case_id=eq.<uuid>'
}

let channelSeq = 0;

/**
 * Subscribe การเปลี่ยนแปลงของตารางแล้วเรียก onChange (debounce 400ms)
 * - ยกเลิก subscription เมื่อ component unmount
 * - เรียก onChange เมื่อกลับมาออนไลน์ หรือเมื่อเชื่อมต่อ Realtime ใหม่ได้ เพื่อดึงข้อมูลที่พลาดไป
 */
export function useRealtime(targets: RealtimeTarget[], onChange: () => void, enabled = true): RealtimeStatus {
  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const cb = useRef(onChange);
  cb.current = onChange;
  const key = JSON.stringify(targets);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasLive = false;
    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => cb.current(), 400);
    };

    const parsed = JSON.parse(key) as RealtimeTarget[];
    let channel: RealtimeChannel = supabase.channel(`rt-${++channelSeq}`);
    for (const t of parsed) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: t.table, filter: t.filter }, fire);
    }
    channel.subscribe((s) => {
      if (s === 'SUBSCRIBED') {
        if (wasLive) fire(); // เชื่อมต่อใหม่ -> ดึงข้อมูลที่อาจพลาดไป
        wasLive = true;
        setStatus('live');
      } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
        setStatus('offline');
      }
    });

    const onOnline = () => fire();
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      void supabase.removeChannel(channel);
    };
  }, [key, enabled]);

  return status;
}
