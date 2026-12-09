import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, FilePlus2 } from 'lucide-react';
import { getDashboard } from '../services/dashboard';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../components/ui/States';
import { RealtimeIndicator } from '../components/ui/RealtimeIndicator';
import { ChartCard } from '../components/charts/ChartCard';
import { TimelineChart } from '../components/charts/TimelineChart';
import { RankedBars } from '../components/charts/RankedBars';
import { STATUSES, STATUS_LABEL } from '../utils/labels';
import { addDays, formatDateTime, formatNumber, formatPeriod, todayBangkok } from '../utils/format';

type Range = '30d' | '90d' | 'year' | 'all';
const RANGES: { key: Range; label: string }[] = [
  { key: '30d', label: '30 ວັນ' },
  { key: '90d', label: '90 ວັນ' },
  { key: 'year', label: 'ປີນີ້' },
  { key: 'all', label: 'ທັງໝົດ' },
];

function rangeParams(r: Range): { from: string | null; bucket: 'day' | 'week' | 'month' } {
  const today = todayBangkok();
  if (r === '30d') return { from: addDays(today, -29), bucket: 'day' };
  if (r === '90d') return { from: addDays(today, -89), bucket: 'week' };
  if (r === 'year') return { from: `${today.slice(0, 4)}-01-01`, bucket: 'month' };
  return { from: null, bucket: 'month' };
}

export function DashboardPage() {
  const [range, setRange] = useState<Range>('90d');
  const { from, bucket } = rangeParams(range);
  const { data, error, loading, reload } = useAsync(() => getDashboard(from, null, bucket), [from, bucket]);
  const rt = useRealtime([{ table: 'cases' }], () => void reload(true));

  const tiles = useMemo(() => {
    if (!data) return [];
    const s = data.by_status;
    return [
      { key: 'total', label: 'ເຄສທັງໝົດ', value: data.total, to: '/cases' },
      ...STATUSES.filter((st) => st !== 'rejected').map((st) => ({ key: st, label: STATUS_LABEL[st], value: s[st] ?? 0, to: `/cases?status=${st}` })),
      { key: 'rejected', label: STATUS_LABEL.rejected, value: s.rejected ?? 0, to: '/cases?status=rejected' },
    ];
  }, [data]);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={data ? `ພາບລວມດຽວກັນສຳລັບສະມາຊິກທຸກຄົນ · ຂໍ້ມູນ ນະ ${formatDateTime(data.generated_at)}` : 'ພາບລວມດຽວກັນສຳລັບສະມາຊິກທຸກຄົນ'}
        actions={(
          <>
            <RealtimeIndicator status={rt} onRefresh={() => void reload()} refreshing={loading} />
            <Link to="/cases/new" className="btn btn-primary btn-sm"><FilePlus2 size={14} className="me-1" />ເພີ່ມເຄສ</Link>
          </>
        )}
      />
      <div className="btn-group btn-group-sm mb-3" role="group" aria-label="ຊ່ວງເວລາ (ຕາມວັນທີຮັບເລື່ອງ)">
        {RANGES.map((r) => (
          <button key={r.key} type="button" className={`btn ${range === r.key ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setRange(r.key)} aria-pressed={range === r.key}>
            {r.label}
          </button>
        ))}
      </div>

      {error && !data ? <ErrorState error={error} onRetry={() => void reload()} /> : !data ? <LoadingState /> : (
        <>
          <div className="stat-grid mb-3">
            {tiles.map((t) => (
              <Link key={t.key} to={t.to} className={`stat-tile stat-${t.key}`}>
                <span className="stat-label">{t.label}</span>
                <span className="stat-value">{formatNumber(t.value)}</span>
              </Link>
            ))}
            <Link to="/cases?overdue=1" className={`stat-tile stat-overdue${data.overdue > 0 ? ' has-overdue' : ''}`}>
              <span className="stat-label"><AlertCircle size={14} aria-hidden="true" /> ກາຍກຳນົດ</span>
              <span className="stat-value">{formatNumber(data.overdue)}</span>
            </Link>
          </div>

          <div className="row g-3">
            <div className="col-12">
              <ChartCard
                title="ຈຳນວນເຄສທີ່ຮັບເລື່ອງ"
                subtitle={`ລາຍ${bucket === 'day' ? 'ວັນ' : bucket === 'week' ? 'ອາທິດ (ເລີ່ມວັນຈັນ)' : 'ເດືອນ'}`}
                table={{ headers: ['ຊ່ວງເວລາ', 'ຈຳນວນເຄສ'], rows: data.timeline.map((t) => [formatPeriod(t.period, bucket), t.created]) }}
              >
                {data.timeline.length === 0
                  ? <div className="text-secondary small py-5 text-center">ບໍ່ມີເຄສໃນຊ່ວງເວລານີ້</div>
                  : <TimelineChart data={data.timeline.map((t) => ({ label: formatPeriod(t.period, bucket), value: t.created }))} />}
              </ChartCard>
            </div>
            <div className="col-lg-6">
              <ChartCard
                title="ຈຳນວນເຄສຕາມປະເພດ"
                table={{ headers: ['ປະເພດ', 'ຈຳນວນເຄສ'], rows: data.by_category.map((c) => [c.name, c.count]) }}
              >
                <RankedBars items={data.by_category.map((c) => ({ key: c.id, label: c.name, value: c.count }))} />
              </ChartCard>
            </div>
            <div className="col-lg-6">
              <ChartCard
                title="ຈຳນວນເຄສຕາມຜູ້ຮັບຜິດຊອບ"
                subtitle="ຄ່າທີ່ປາຍແຖບແມ່ນເຄສທັງໝົດ ຕົວເລກດ້ານລຸ່ມແມ່ນເຄສທີ່ຍັງເປີດຢູ່"
                table={{ headers: ['ຜູ້ຮັບຜິດຊອບ', 'ທັງໝົດ', 'ຍັງເປີດຢູ່'], rows: data.by_assignee.map((a) => [a.name, a.count, a.open]) }}
              >
                <RankedBars items={data.by_assignee.map((a) => ({ key: a.id ?? 'none', label: a.name, value: a.count, detail: `ຍັງເປີດຢູ່ ${formatNumber(a.open)}` }))} />
              </ChartCard>
            </div>
          </div>
        </>
      )}
    </>
  );
}
