import { Link } from 'react-router-dom';
import type { CaseReportRow } from '../../types/database';
import { formatDate } from '../../utils/format';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../ui/Badges';
import { t } from '../../i18n';

export function CaseTable({ rows }: { rows: CaseReportRow[] }) {
  return (
    <>
      <div className="table-responsive d-none d-md-block">
        <table className="table table-hover align-middle data-table mb-0">
          <thead>
            <tr>
              <th>{t('ລະຫັດເຄສ')}</th>
              <th>{t('ຫົວຂໍ້ເລື່ອງ')}</th>
              <th>Module</th>
              <th>{t('ປະເພດ')}</th>
              <th>{t('ຄວາມສຳຄັນ')}</th>
              <th>{t('ສະຖານະ')}</th>
              <th>{t('ຜູ້ຮັບຜິດຊອບ')}</th>
              <th>{t('ຮັບເລື່ອງ')}</th>
              <th>{t('ກຳນົດສຳເລັດ')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="text-nowrap"><Link to={`/cases/${r.id}`} className="fw-semibold text-decoration-none">{r.case_number}</Link></td>
                <td className="mw-title">
                  <Link to={`/cases/${r.id}`} className="text-body text-decoration-none d-block text-truncate" title={r.title}>{r.title}</Link>
                  <div className="small text-secondary text-truncate">{r.reporter_name}{r.department ? ` · ${r.department}` : ''}</div>
                </td>
                <td className="mw-module">
                  {r.module_name
                    ? <>
                      <div className="small text-truncate" title={r.module_name}>{r.module_name}</div>
                      {r.function_name && <div className="small text-secondary text-truncate" title={r.function_name}>{r.function_name}</div>}
                    </>
                    : <span className="small text-secondary">-</span>}
                </td>
                <td className="small">{r.category_name}</td>
                <td><PriorityBadge priority={r.priority} /></td>
                <td><StatusBadge status={r.status} /></td>
                <td className="small">{r.assignee_name ?? <span className="text-secondary">{t('ຍັງບໍ່ມອບໝາຍ')}</span>}</td>
                <td className="small text-nowrap">{formatDate(r.received_date)}</td>
                <td className="small text-nowrap">
                  {formatDate(r.due_date)}
                  {r.is_overdue && <div><OverdueBadge /></div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="list-unstyled d-md-none mb-0 case-cards">
        {rows.map((r) => (
          <li key={r.id}>
            <Link to={`/cases/${r.id}`} className="case-card">
              <div className="d-flex justify-content-between gap-2">
                <span className="fw-semibold">{r.case_number}</span>
                <StatusBadge status={r.status} />
              </div>
              <div className="my-1">{r.title}</div>
              <div className="d-flex flex-wrap gap-2 align-items-center small text-secondary">
                <PriorityBadge priority={r.priority} />
                <span>{r.category_name}</span>
                {r.module_name && <span>· {r.module_name}</span>}
                <span>· {r.assignee_name ?? t('ຍັງບໍ່ມອບໝາຍ')}</span>
                {r.is_overdue && <OverdueBadge />}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
