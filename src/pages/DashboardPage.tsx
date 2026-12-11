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
import { RankedBars, type RankedItem } from '../components/charts/RankedBars';
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../utils/labels';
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

const NONE = 'ບໍ່ລະບຸ';

/** ຂໍ້ຄວາມໃຕ້ແຖບ: ເຄສທີ່ຍັງບໍ່ຈົບ (ໃໝ່ / ລໍຖ້າ / ກຳລັງດຳເນີນການ) */
const openText = (open: number) => (open > 0 ? `ຍັງຄ້າງ ${formatNumber(open)} ເຄສ` : 'ສຳເລັດທັງໝົດ');
const TOP = 10;

interface Group { id?: string | null; name: string | null; count: number; open: number }

/**
 * ແຖບຮຽງຈາກຫຼາຍຫາໜ້ອຍ: ສະແດງ TOP ລາຍການ ສ່ວນທີ່ເຫຼືອລວມເປັນ "ອື່ນໆ"
 * ແລະ ເຄສທີ່ບໍ່ລະບຸ ໄວ້ທ້າຍສຸດສະເໝີ (ຕາຕະລາງຍັງສະແດງຄົບທຸກລາຍການ)
 */
function toBars(groups: Group[], link: (g: Group) => string | undefined): RankedItem[] {
  const named = groups.filter((g) => g.name !== null);
  const none = groups.find((g) => g.name === null);
  const items: RankedItem[] = named.slice(0, named.length > TOP ? TOP - 1 : TOP).map((g) => ({
    key: g.id ?? g.name ?? '', label: g.name ?? NONE, value: g.count, detail: openText(g.open), to: link(g),
  }));
  if (named.length > TOP) {
    const rest = named.slice(TOP - 1);
    items.push({
      key: '__other', label: `ອື່ນໆ (${rest.length} ລາຍການ)`, muted: true,
      value: rest.reduce((t, g) => t + g.count, 0), detail: openText(rest.reduce((t, g) => t + g.open, 0)),
    });
  }
  if (none) items.push({ key: '__none', label: NONE, value: none.count, detail: openText(none.open), muted: true });
  return items;
}

const groupTable = (head: string, groups: Group[]) => ({
  headers: [head, 'ທັງໝົດ', 'ຍັງຄ້າງ'],
  rows: groups.map((g) => [g.name ?? NONE, g.count, g.open]),
});

export function DashboardPage() {
  const [range, setRange] = useState<Range>('90d');
  const { from, bucket } = rangeParams(range);
  const { data, error, loading, reload } = useAsync(() => getDashboard(from, null, bucket), [from, bucket]);
  const rt = useRealtime([{ table: 'cases' }], () => void reload(true));
  /** ລິ້ງໄປໜ້າລາຍການເຄສ ໂດຍຮັກສາຊ່ວງເວລາທີ່ເລືອກໄວ້ */
  const casesLink = (params: Record<string, string>) => {
    const qs = new URLSearchParams({ ...params, ...(from ? { from } : {}) });
    return `/cases?${qs.toString()}`;
  };

  const companies = data?.by_company ?? [];
  const modulesData = data?.by_module ?? [];
  const departmentsData = data?.by_department ?? [];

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
            <div className="col-lg-8">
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
            <div className="col-lg-4">
              <ChartCard
                title="ຕາມລະດັບຄວາມສຳຄັນ"
                table={{ headers: ['ລະດັບ', 'ຈຳນວນເຄສ'], rows: [...PRIORITIES].reverse().map((p) => [PRIORITY_LABEL[p], data.by_priority[p] ?? 0]) }}
              >
                <RankedBars items={data.total === 0 ? [] : [...PRIORITIES].reverse().map((p) => ({
                  key: p, label: PRIORITY_LABEL[p], value: data.by_priority[p] ?? 0, to: casesLink({ priority: p }),
                }))} />
              </ChartCard>
            </div>

            <div className="col-lg-6">
              <ChartCard title="ຕາມ BU & ບໍລິສັດ" subtitle="ຕົວເລກທ້າຍແຖບ = ເຄສທັງໝົດ · ກົດຊື່ເພື່ອເບິ່ງລາຍການເຄສ"
                table={groupTable('BU & ບໍລິສັດ', companies)}>
                <RankedBars items={toBars(companies, (g) => (g.id ? casesLink({ companyId: g.id }) : undefined))} />
              </ChartCard>
            </div>
            <div className="col-lg-6">
              <ChartCard title="ຕາມ Module" subtitle="ຕົວເລກທ້າຍແຖບ = ເຄສທັງໝົດ · ກົດຊື່ເພື່ອເບິ່ງລາຍການເຄສ"
                table={groupTable('Module', modulesData)}>
                <RankedBars items={toBars(modulesData, (g) => (g.id ? casesLink({ moduleId: g.id }) : undefined))} />
              </ChartCard>
            </div>

            <div className="col-lg-6">
              <ChartCard title="ຕາມໜ່ວຍງານ" subtitle="ຕົວເລກທ້າຍແຖບ = ເຄສທັງໝົດ"
                table={groupTable('ໜ່ວຍງານ', departmentsData)}>
                <RankedBars items={toBars(departmentsData, (g) => (g.name ? casesLink({ q: g.name }) : undefined))} />
              </ChartCard>
            </div>
            <div className="col-lg-6">
              <ChartCard
                title="ຕາມປະເພດເຄສ"
                table={{ headers: ['ປະເພດ', 'ຈຳນວນເຄສ'], rows: data.by_category.map((c) => [c.name, c.count]) }}
              >
                <RankedBars items={data.by_category.map((c) => ({ key: c.id, label: c.name, value: c.count, to: casesLink({ categoryId: c.id }) }))} />
              </ChartCard>
            </div>

            <div className="col-12">
              <ChartCard
                title="ຕາມຜູ້ຮັບຜິດຊອບ"
                subtitle="ຕົວເລກທ້າຍແຖບ = ເຄສທັງໝົດ · ກົດຊື່ເພື່ອເບິ່ງລາຍການເຄສ"
                table={{ headers: ['ຜູ້ຮັບຜິດຊອບ', 'ທັງໝົດ', 'ຍັງຄ້າງ'], rows: data.by_assignee.map((a) => [a.name, a.count, a.open]) }}
              >
                <RankedBars items={data.by_assignee.map((a) => ({
                  key: a.id ?? 'none', label: a.id ? a.name : 'ຍັງບໍ່ມອບໝາຍ', value: a.count, detail: openText(a.open),
                  to: casesLink({ assignedTo: a.id ?? 'none' }), muted: !a.id,
                }))} />
              </ChartCard>
            </div>
          </div>
        </>
      )}
    </>
  );
}
