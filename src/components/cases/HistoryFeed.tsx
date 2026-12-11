import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { CaseHistoryRow } from '../../types/database';
import { ACTION_LABEL } from '../../utils/labels';
import { addDays, dayKey, formatDate, formatTime, todayBangkok } from '../../utils/format';
import { HISTORY_ICON, HistoryDetail } from './HistoryTimeline';
import { t } from '../../i18n';

interface CaseGroup { key: string; caseId: string | null; caseNumber: string; rows: CaseHistoryRow[] }
interface DayGroup { day: string; groups: CaseGroup[] }

/** ແບ່ງຕາມວັນ ແລ້ວລວມການກະທຳທີ່ຕິດກັນຂອງເຄສດຽວກັນເປັນກຸ່ມດຽວ (rows ຮຽງຈາກໃໝ່ຫາເກົ່າ) */
export function groupHistory(rows: CaseHistoryRow[]): DayGroup[] {
  const days: DayGroup[] = [];
  for (const h of rows) {
    const day = dayKey(h.created_at);
    let d = days[days.length - 1];
    if (!d || d.day !== day) days.push((d = { day, groups: [] }));
    const caseKey = h.case_id ?? h.case_number;
    const g = d.groups[d.groups.length - 1];
    if (g && (g.caseId ?? g.caseNumber) === caseKey) g.rows.push(h);
    else d.groups.push({ key: h.id, caseId: h.case_id, caseNumber: h.case_number, rows: [h] });
  }
  return days;
}

function dayLabel(day: string): string {
  const today = todayBangkok();
  if (day === today) return t('ມື້ນີ້ · {0}', formatDate(day));
  if (day === addDays(today, -1)) return t('ມື້ວານ · {0}', formatDate(day));
  return formatDate(day);
}

const actorOf = (h: CaseHistoryRow) => h.actor?.full_name ?? t('ລະບົບ');

/** ແຕ່ລະເຄສສະແດງແຕ່ການກະທຳລ່າສຸດ ທີ່ເຫຼືອກົດເບິ່ງເພີ່ມໄດ້ */
export function HistoryFeed({ rows }: { rows: CaseHistoryRow[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (key: string) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(key)) n.delete(key); else n.add(key);
    return n;
  });
  return (
    <div className="feed">
      {groupHistory(rows).map((d) => (
        <section key={d.day} className="feed-day">
          <h3 className="feed-day-title">{dayLabel(d.day)}</h3>
          {d.groups.map((g) => {
            const actors = [...new Set(g.rows.map(actorOf))];
            const newest = formatTime(g.rows[0].created_at);
            const oldest = formatTime(g.rows[g.rows.length - 1].created_at);
            const expanded = open.has(g.key);
            const hidden = g.rows.length - 1;
            const shown = expanded ? g.rows : g.rows.slice(0, 1);
            return (
              <article key={g.key} className="feed-group">
                <header className="feed-group-head">
                  {g.caseId
                    ? <Link to={`/cases/${g.caseId}`} className="feed-case">{g.caseNumber}</Link>
                    : <span className="feed-case text-secondary">{g.caseNumber}</span>}
                  <span className="feed-meta">{actors.join(', ')}</span>
                  <span className="feed-meta ms-auto text-nowrap">{oldest === newest ? newest : `${oldest}–${newest}`}</span>
                </header>
                <ol className="feed-lines">
                  {shown.map((h) => {
                    const Icon = HISTORY_ICON[h.action];
                    return (
                      <li key={h.id} className={`feed-line tl-${h.action}`}>
                        <span className="feed-icon" aria-hidden="true"><Icon size={12} /></span>
                        <div className="feed-body">
                          <span className="feed-action">{ACTION_LABEL[h.action]}</span>
                          {actors.length > 1 && <span className="feed-meta"> · {actorOf(h)}</span>}
                          <HistoryDetail h={h} />
                          {h.note && <div className="timeline-note">{h.note}</div>}
                        </div>
                        {expanded && <span className="feed-meta text-nowrap">{formatTime(h.created_at)}</span>}
                      </li>
                    );
                  })}
                </ol>
                {hidden > 0 && (
                  <button type="button" className="feed-more" aria-expanded={expanded} onClick={() => toggle(g.key)}>
                    {expanded
                      ? <><ChevronUp size={14} aria-hidden="true" /> {t('ຍຸບລົງ')}</>
                      : <><ChevronDown size={14} aria-hidden="true" /> {t('ເບິ່ງອີກ {0} ລາຍການ', hidden)}</>}
                  </button>
                )}
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
