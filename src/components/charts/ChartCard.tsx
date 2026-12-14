import { useState, type ReactNode } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { t } from '../../i18n';

interface Props {
  title: string;
  subtitle?: string;
  children: ReactNode;
  table: { headers: string[]; rows: (string | number)[][] };
}

/** การ์ดกราฟที่สลับดูเป็นตารางได้ (ทางเลือกสำหรับผู้ที่อ่านกราฟลำบาก) */
export function ChartCard({ title, subtitle, children, table }: Props) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="card panel h-100">
      <div className="panel-header">
        <div>
          <h2 className="h6 mb-0">{title}</h2>
          {subtitle && <div className="small text-secondary">{subtitle}</div>}
        </div>
        <button type="button" className="btn-icon" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}
          aria-label={asTable ? t('ກຣາຟ') : t('ຕາຕະລາງ')} title={asTable ? t('ກຣາຟ') : t('ຕາຕະລາງ')}>
          {asTable ? <BarChart3 size={15} aria-hidden="true" /> : <Table2 size={15} aria-hidden="true" />}
        </button>
      </div>
      <div className="panel-body">
        {asTable ? (
          <div className="table-responsive chart-table">
            <table className="table table-sm mb-0">
              <thead><tr>{table.headers.map((h, i) => <th key={h} className={i > 0 ? 'text-end' : ''}>{h}</th>)}</tr></thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j} className={j > 0 ? 'text-end tabular' : ''}>{c}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : children}
      </div>
    </section>
  );
}
