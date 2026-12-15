import { Link } from 'react-router-dom';
import { MessageSquareText, Paperclip, Trash2 } from 'lucide-react';
import type { CaseReportRow } from '../../types/database';
import { formatDate } from '../../utils/format';
import { Avatar, DueHint, PriorityBadge, StatusBadge } from '../ui/Badges';
import { t } from '../../i18n';

/** ຈຳນວນໄຟລ໌ແນບ / ບັນທຶກ (ສະແດງເມື່ອ > 0; ກ່ອນຣັນ migration 1400 ຄ່າຈະບໍ່ມີ ກໍບໍ່ສະແດງ) */
function Counts({ r }: { r: CaseReportRow }) {
  const files = r.attachment_count ?? 0;
  const notes = r.note_count ?? 0;
  return (
    <>
      {files > 0 && <span className="row-count" title={t('ໄຟລ໌ແນບ {0} ໄຟລ໌', files)}><Paperclip size={12} aria-hidden="true" />{files}<span className="visually-hidden"> {t('ໄຟລ໌ແນບ')}</span></span>}
      {notes > 0 && <span className="row-count" title={t('ບັນທຶກ {0} ລາຍການ', notes)}><MessageSquareText size={12} aria-hidden="true" />{notes}<span className="visually-hidden"> {t('ບັນທຶກ')}</span></span>}
    </>
  );
}

function Assignee({ name }: { name: string | null }) {
  return name
    ? <span className="assignee"><Avatar name={name} /><span className="text-truncate" title={name}>{name}</span></span>
    : <span className="text-unassigned">{t('ຍັງບໍ່ມອບໝາຍ')}</span>;
}

function DeleteButton({ r, onDelete }: { r: CaseReportRow; onDelete: (r: CaseReportRow) => void }) {
  return (
    <button type="button" className="btn btn-sm btn-light text-danger row-delete" title={t('ລຶບເຄສ')}
      aria-label={t('ລຶບ {0}', r.case_number)} onClick={() => onDelete(r)}><Trash2 size={14} /></button>
  );
}

export interface CaseSelection {
  selected: ReadonlySet<string>;
  onToggle: (r: CaseReportRow) => void;
  onTogglePage: (on: boolean) => void;
}

function RowCheck({ r, sel }: { r: CaseReportRow; sel: CaseSelection }) {
  return (
    <input type="checkbox" className="form-check-input row-check" checked={sel.selected.has(r.id)}
      aria-label={t('ເລືອກ {0}', r.case_number)} onChange={() => sel.onToggle(r)} />
  );
}

/** onDelete / selection: ສົ່ງມາສະເພາະ Admin (RLS ກໍອະນຸຍາດໃຫ້ລຶບສະເພາະ Admin) */
export function CaseTable({ rows, onDelete, selection }: { rows: CaseReportRow[]; onDelete?: (r: CaseReportRow) => void; selection?: CaseSelection }) {
  const picked = selection ? rows.filter((r) => selection.selected.has(r.id)).length : 0;
  const all = rows.length > 0 && picked === rows.length;
  return (
    <>
      <div className="table-responsive d-none d-md-block">
        <table className={`table table-hover align-middle data-table case-table mb-0${selection || onDelete ? ' has-actions' : ''}`}>
          <thead>
            <tr>
              {selection && (
                <th className="col-check">
                  <input type="checkbox" className="form-check-input" checked={all} aria-label={t('ເລືອກທັງໝົດໃນໜ້ານີ້')}
                    ref={(el) => { if (el) el.indeterminate = picked > 0 && !all; }}
                    onChange={() => selection.onTogglePage(!all)} />
                </th>
              )}
              <th>{t('ລະຫັດ / ວັນທີຮັບ')}</th>
              <th>{t('ຫົວຂໍ້ເລື່ອງ / ຜູ້ແຈ້ງ')}</th>
              <th>Module</th>
              <th className="d-none d-xxl-table-cell">{t('BU & ບໍລິສັດ / ປະເພດ')}</th>
              <th>{t('ສະຖານະ')}</th>
              <th>{t('ຄວາມສຳຄັນ')}</th>
              <th>{t('ຜູ້ຮັບຜິດຊອບ')}</th>
              <th>{t('ກຳນົດສຳເລັດ')}</th>
              {onDelete && <th className="col-actions"><span className="visually-hidden">{t('ລຶບ')}</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={selection?.selected.has(r.id) ? 'row-selected' : undefined}>
                {selection && <td className="col-check"><RowCheck r={r} sel={selection} /></td>}
                <td className="text-nowrap">
                  <Link to={`/cases/${r.id}`} className="case-no">{r.case_number}</Link>
                  <div className="small text-secondary">{t('ຮັບ {0}', formatDate(r.received_date))}</div>
                </td>
                <td className="mw-title">
                  <Link to={`/cases/${r.id}`} className="text-body text-decoration-none d-block text-truncate fw-medium" title={r.title}>{r.title}</Link>
                  <div className="small text-secondary d-flex align-items-center gap-2 min-w-0">
                    <span className="text-truncate">{r.reporter_name}{r.department ? ` · ${r.department}` : ''}</span>
                    <Counts r={r} />
                  </div>
                </td>
                <td className="mw-module">
                  {r.module_name
                    ? <>
                      <div className="small text-truncate" title={r.module_name}>{r.module_name}</div>
                      {r.function_name && <div className="small text-secondary text-truncate" title={r.function_name}>{r.function_name}</div>}
                    </>
                    : <span className="small text-secondary">-</span>}
                </td>
                <td className="mw-company d-none d-xxl-table-cell">
                  <div className="small text-truncate" title={r.company_name ?? undefined}>{r.company_name ?? <span className="text-secondary">-</span>}</div>
                  <div className="small text-secondary text-truncate">{r.category_name}</div>
                </td>
                <td><StatusBadge status={r.status} /></td>
                <td><PriorityBadge priority={r.priority} /></td>
                <td className="small"><Assignee name={r.assignee_name} /></td>
                <td className="small text-nowrap">
                  {formatDate(r.due_date)}
                  <div><DueHint due={r.due_date} status={r.status} /></div>
                </td>
                {onDelete && <td className="col-actions text-end"><DeleteButton r={r} onDelete={onDelete} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="list-unstyled d-md-none mb-0 case-cards">
        {rows.map((r) => (
          <li key={r.id} className={[onDelete || selection ? 'has-delete' : '', selection?.selected.has(r.id) ? 'row-selected' : ''].join(' ').trim() || undefined}>
            <Link to={`/cases/${r.id}`} className="case-card">
              <div className="d-flex justify-content-between gap-2">
                <span className="case-no">{r.case_number}</span>
                <StatusBadge status={r.status} />
              </div>
              <div className="my-1 fw-medium">{r.title}</div>
              <div className="small text-secondary mb-1">
                {r.reporter_name}{r.department ? ` · ${r.department}` : ''}{r.company_name ? ` · ${r.company_name}` : ''}
              </div>
              <div className="d-flex flex-wrap gap-2 align-items-center small text-secondary">
                <PriorityBadge priority={r.priority} />
                <span>{r.category_name}</span>
                {r.module_name && <span>· {r.module_name}</span>}
                <span>· {r.assignee_name ?? t('ຍັງບໍ່ມອບໝາຍ')}</span>
                <Counts r={r} />
              </div>
              <div className="d-flex flex-wrap gap-2 align-items-center small text-secondary mt-1">
                <span>{t('ຮັບ {0}', formatDate(r.received_date))}</span>
                {r.due_date && <span>· {t('ກຳນົດ {0}', formatDate(r.due_date))}</span>}
                <DueHint due={r.due_date} status={r.status} />
              </div>
            </Link>
            {selection && <RowCheck r={r} sel={selection} />}
            {onDelete && <DeleteButton r={r} onDelete={onDelete} />}
          </li>
        ))}
      </ul>
    </>
  );
}
