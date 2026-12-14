import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, FilePlus2 } from 'lucide-react';
import { getDashboard, listAttentionCases } from '../services/dashboard';
import { listHistory } from '../services/history';
import type { CaseHistoryRow, CaseReportRow, CaseStatus, DashboardSummary } from '../types/database';
import { Avatar, DueHint, PriorityBadge } from '../components/ui/Badges';
import { VIZ } from '../components/charts/theme';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../components/ui/States';
import { RealtimeIndicator } from '../components/ui/RealtimeIndicator';
import { ChartCard } from '../components/charts/ChartCard';
import { TimelineChart } from '../components/charts/TimelineChart';
import { RankedBars, type RankedItem } from '../components/charts/RankedBars';
import { ACTION_LABEL, PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../utils/labels';
import { addDays, dayKey, formatDate, formatDateTime, formatNumber, formatPeriod, formatTime, todayBangkok } from '../utils/format';
import { t } from '../i18n';

type Range = '30d' | '90d' | 'year' | 'all';
const RANGES: { key: Range; label: string }[] = [
  { key: '30d', label: t('30 ວັນ') },
  { key: '90d', label: t('90 ວັນ') },
  { key: 'year', label: t('ປີນີ້') },
  { key: 'all', label: t('ທັງໝົດ') },
];

function rangeParams(r: Range): { from: string | null; bucket: 'day' | 'week' | 'month' } {
  const today = todayBangkok();
  if (r === '30d') return { from: addDays(today, -29), bucket: 'day' };
  if (r === '90d') return { from: addDays(today, -89), bucket: 'week' };
  if (r === 'year') return { from: `${today.slice(0, 4)}-01-01`, bucket: 'month' };
  return { from: null, bucket: 'month' };
}

const NONE = t('ບໍ່ລະບຸ');

/** ຂໍ້ຄວາມໃຕ້ແຖບ: ເຄສທີ່ຍັງບໍ່ຈົບ (ໃໝ່ / ລໍຖ້າ / ກຳລັງດຳເນີນການ) */
const openText = (open: number) => (open > 0 ? t('ຍັງຄ້າງ {0} ເຄສ', formatNumber(open)) : t('ສຳເລັດທັງໝົດ'));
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
      key: '__other', label: t('ອື່ນໆ ({0} ລາຍການ)', rest.length), muted: true,
      value: rest.reduce((sum, g) => sum + g.count, 0), detail: openText(rest.reduce((sum, g) => sum + g.open, 0)),
    });
  }
  if (none) items.push({ key: '__none', label: NONE, value: none.count, detail: openText(none.open), muted: true });
  return items;
}

const groupTable = (head: string, groups: Group[]) => ({
  headers: [head, t('ທັງໝົດ'), t('ຍັງຄ້າງ')],
  rows: groups.map((g) => [g.name ?? NONE, g.count, g.open]),
});

const PCT = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

/** ແຖບແຈ້ງເຕືອນ: ເຄສທີ່ຍັງເປີດທີ່ຕ້ອງຈັດການ (ທຸກຊ່ວງເວລາ) */
function AttentionBar({ a }: { a: NonNullable<DashboardSummary['attention']> }) {
  if (a.overdue + a.due_soon + a.unassigned === 0) {
    return <div className="attention-bar attention-ok mb-3" role="status"><CheckCircle2 size={16} aria-hidden="true" />{t('ບໍ່ມີເຄສທີ່ຕ້ອງຈັດການດ່ວນ')}</div>;
  }
  const parts = [
    a.overdue > 0 && <Link key="o" to="/cases?overdue=1"><strong>{t('ກາຍກຳນົດ {0} ເຄສ', formatNumber(a.overdue))}</strong></Link>,
    a.due_soon > 0 && <Link key="s" to="/cases?sort=due_asc">{t('ຄົບກຳນົດພາຍໃນ 3 ວັນ {0} ເຄສ', formatNumber(a.due_soon))}</Link>,
    a.unassigned > 0 && <Link key="u" to="/cases?assignedTo=none">{t('ຍັງບໍ່ມອບໝາຍ {0} ເຄສ', formatNumber(a.unassigned))}</Link>,
  ].filter(Boolean);
  return (
    <div className={`attention-bar mb-3${a.overdue > 0 ? ' attention-danger' : ''}`} role="status">
      <AlertTriangle size={16} aria-hidden="true" />
      <span className="d-flex flex-wrap gap-1">{parts.map((p, i) => <span key={i}>{i > 0 && ' · '}{p}</span>)}</span>
    </div>
  );
}

interface Tile { key: string; label: string; value: string; sub?: ReactNode; to?: string; tone?: 'danger' | 'warn' | 'brand' }

function KpiTile({ tile }: { tile: Tile }) {
  const body = (
    <>
      <span className="stat-label">{tile.label}</span>
      <span className="stat-value">{tile.value}</span>
      {tile.sub && <span className="stat-sub">{tile.sub}</span>}
    </>
  );
  const cls = `stat-tile${tile.tone ? ` stat-tone-${tile.tone}` : ''}`;
  return tile.to ? <Link to={tile.to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** ລາຍການເຄສທີ່ຕ້ອງຈັດການດ່ວນ */
function AttentionList({ rows }: { rows: CaseReportRow[] | null }) {
  if (!rows) return <LoadingState />;
  if (!rows.length) return <div className="text-secondary small py-4 text-center">{t('ບໍ່ມີເຄສທີ່ຕ້ອງຈັດການດ່ວນ')}</div>;
  return (
    <ul className="attention-list">
      {rows.map((r) => (
        <li key={r.id}>
          <Link to={`/cases/${r.id}`} className="attention-item">
            <span className="case-no attention-no">{r.case_number}</span>
            <span className="attention-main">
              <span className="attention-title">{r.title}</span>
              <span className="attention-meta">
                {r.company_name ?? r.reporter_name} · {r.assignee_name ?? <span className="text-unassigned">{t('ຍັງບໍ່ມອບໝາຍ')}</span>}
              </span>
            </span>
            <span className="attention-tags"><PriorityBadge priority={r.priority} /><DueHint due={r.due_date} status={r.status} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const STATUS_COLOR: Record<CaseStatus, string> = {
  new: VIZ.statusNew, pending: VIZ.statusPending, in_progress: VIZ.statusProgress, resolved: VIZ.resolved, closed: '#a1a1aa', rejected: '#e5484d',
};

function StatusBreakdown({ data, link }: { data: DashboardSummary; link: (p: Record<string, string>) => string }) {
  const total = data.total;
  if (!total) return <div className="text-secondary small py-4 text-center">{t('ບໍ່ມີເຄສໃນຊ່ວງເວລານີ້')}</div>;
  return (
    <>
      <div className="stack-bar" aria-hidden="true">
        {STATUSES.map((s) => (data.by_status[s] ?? 0) > 0 && <span key={s} style={{ flexGrow: data.by_status[s], background: STATUS_COLOR[s] }} />)}
      </div>
      <ul className="status-list">
        {STATUSES.map((s) => {
          const n = data.by_status[s] ?? 0;
          return (
            <li key={s}>
              <span className="status-dot" style={{ background: STATUS_COLOR[s] }} aria-hidden="true" />
              <Link to={link({ status: s })}>{STATUS_LABEL[s]}</Link>
              <span className="ms-auto fw-medium tabular">{formatNumber(n)}</span>
              <span className="status-pct tabular">{PCT(n, total)}%</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** ພາລະງານຕໍ່ຜູ້ຮັບຜິດຊອບ: ເຄສທີ່ຍັງຄ້າງແຍກຕາມສະຖານະ + ຈຳນວນທີ່ປິດແລ້ວ */
function Workload({ data, link }: { data: DashboardSummary; link: (p: Record<string, string>) => string }) {
  const rows = data.by_assignee;
  if (!rows.length) return <div className="text-secondary small py-4 text-center">{t('ບໍ່ມີຂໍ້ມູນ')}</div>;
  const max = Math.max(...rows.map((a) => a.open), 1);
  const split = rows.some((a) => a.new !== undefined);
  return (
    <>
      <ul className="workload-list">
        {rows.map((a) => (
          <li key={a.id ?? 'none'}>
            <div className="d-flex align-items-center gap-2 small">
              {a.id ? <><Avatar name={a.name} /><Link to={link({ assignedTo: a.id })} className="text-body text-truncate">{a.name}</Link></>
                : <Link to={link({ assignedTo: 'none' })} className="text-unassigned">{t('ຍັງບໍ່ມອບໝາຍ')}</Link>}
              <span className="ms-auto text-secondary text-nowrap">{t('ຄ້າງ')} <strong className="text-body">{formatNumber(a.open)}</strong> · {t('ປິດແລ້ວ {0}', formatNumber(a.count - a.open))}</span>
            </div>
            <div className="workload-track" title={split ? `${STATUS_LABEL.new} ${a.new ?? 0} · ${STATUS_LABEL.pending} ${a.pending ?? 0} · ${STATUS_LABEL.in_progress} ${a.in_progress ?? 0}` : undefined}>
              {split ? (
                <>
                  {(a.new ?? 0) > 0 && <span style={{ width: `${((a.new ?? 0) / max) * 100}%`, background: VIZ.statusNew }} />}
                  {(a.pending ?? 0) > 0 && <span style={{ width: `${((a.pending ?? 0) / max) * 100}%`, background: VIZ.statusPending }} />}
                  {(a.in_progress ?? 0) > 0 && <span style={{ width: `${((a.in_progress ?? 0) / max) * 100}%`, background: VIZ.statusProgress }} />}
                </>
              ) : a.open > 0 && <span style={{ width: `${(a.open / max) * 100}%`, background: VIZ.series }} />}
            </div>
          </li>
        ))}
      </ul>
      {split && (
        <div className="chart-legend mt-3">
          <span><span className="legend-swatch" style={{ background: VIZ.statusNew }} />{STATUS_LABEL.new}</span>
          <span><span className="legend-swatch" style={{ background: VIZ.statusPending }} />{STATUS_LABEL.pending}</span>
          <span><span className="legend-swatch" style={{ background: VIZ.statusProgress }} />{STATUS_LABEL.in_progress}</span>
        </div>
      )}
    </>
  );
}

/** ລະດັບຄວາມສຳຄັນ: ຍັງຄ້າງ / ທັງໝົດ */
function PriorityOpen({ data, link }: { data: DashboardSummary; link: (p: Record<string, string>) => string }) {
  const order = [...PRIORITIES].reverse();
  const max = Math.max(...order.map((p) => data.by_priority[p] ?? 0), 1);
  const open = data.by_priority_open;
  return (
    <>
      <ul className="workload-list">
        {order.map((p) => {
          const total = data.by_priority[p] ?? 0;
          const o = open?.[p] ?? 0;
          return (
            <li key={p}>
              <div className="d-flex align-items-center gap-2 small">
                <Link to={link({ priority: p })} className="text-body">{PRIORITY_LABEL[p]}</Link>
                <span className="ms-auto text-secondary tabular">{open ? <><strong className="text-body">{formatNumber(o)}</strong> / </> : null}{formatNumber(total)}</span>
              </div>
              <div className="workload-track">
                <span className="priority-total" style={{ width: `${(total / max) * 100}%` }}>
                  {open && o > 0 && <span className="priority-open" style={{ width: `${(o / Math.max(total, 1)) * 100}%` }} />}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {open && (
        <div className="chart-legend mt-3">
          <span><span className="legend-swatch" style={{ background: VIZ.series }} />{t('ຍັງຄ້າງ')}</span>
          <span><span className="legend-swatch" style={{ background: '#c7d2fe' }} />{t('ທັງໝົດ')}</span>
        </div>
      )}
    </>
  );
}

function RecentActivity({ rows }: { rows: CaseHistoryRow[] | null }) {
  if (!rows) return <LoadingState />;
  if (!rows.length) return <div className="text-secondary small py-4 text-center">{t('ຍັງບໍ່ມີປະຫວັດ')}</div>;
  return (
    <ul className="activity-list">
      {rows.map((h) => (
        <li key={h.id}>
          <Avatar name={h.actor?.full_name ?? '?'} />
          <div className="min-w-0 flex-grow-1">
            <div className="small">
              <strong className="fw-medium">{h.actor?.full_name ?? t('ລະບົບ')}</strong> <span className="text-secondary">{ACTION_LABEL[h.action]}</span>{' '}
              {h.case_id ? <Link to={`/cases/${h.case_id}`} className="case-no">{h.case_number}</Link> : <span className="text-secondary">{h.case_number}</span>}
            </div>
            {h.note && <div className="small text-secondary text-truncate">{h.note}</div>}
          </div>
          <span className="small text-secondary text-nowrap">{dayKey(h.created_at) === todayBangkok() ? formatTime(h.created_at) : formatDate(h.created_at)}</span>
        </li>
      ))}
    </ul>
  );
}

export function DashboardPage() {
  const [range, setRange] = useState<Range>('90d');
  const { from, bucket } = rangeParams(range);
  const { data, error, loading, reload } = useAsync(() => getDashboard(from, null, bucket), [from, bucket]);
  const urgentQ = useAsync(() => listAttentionCases(6), []);
  const activityQ = useAsync(() => listHistory({}, 1, 6).then((r) => r.rows), []);
  const rt = useRealtime([{ table: 'cases' }, { table: 'case_history' }], () => {
    void reload(true); void urgentQ.reload(true); void activityQ.reload(true);
  });
  /** ລິ້ງໄປໜ້າລາຍການເຄສ ໂດຍຮັກສາຊ່ວງເວລາທີ່ເລືອກໄວ້ */
  const casesLink = (params: Record<string, string>) => {
    const qs = new URLSearchParams({ ...params, ...(from ? { from } : {}) });
    return `/cases?${qs.toString()}`;
  };

  const companies = data?.by_company ?? [];
  const modulesData = data?.by_module ?? [];
  const departmentsData = data?.by_department ?? [];

  const tiles = useMemo((): Tile[] => {
    if (!data) return [];
    const s = data.by_status;
    const open = (s.new ?? 0) + (s.pending ?? 0) + (s.in_progress ?? 0);
    const prev = data.previous_total;
    const delta = prev === undefined || prev === null ? null : data.total - prev;
    const res = data.resolution;
    const list: Tile[] = [
      {
        key: 'total', label: t('ເຄສທັງໝົດ'), value: formatNumber(data.total), to: casesLink({}), tone: 'brand',
        sub: delta === null ? undefined : delta === 0 ? t('ເທົ່າກັບຊ່ວງກ່ອນ') : <span className={delta > 0 ? 'delta-up' : 'delta-down'}>{delta > 0 ? '▲' : '▼'} {t('{0} ຈາກຊ່ວງກ່ອນ', formatNumber(Math.abs(delta)))}</span>,
      },
      {
        key: 'open', label: t('ຍັງຄ້າງ'), value: formatNumber(open),
        sub: t('ໃໝ່ {0} · ລໍຖ້າ {1} · ກຳລັງເຮັດ {2}', s.new ?? 0, s.pending ?? 0, s.in_progress ?? 0),
      },
      { key: 'overdue', label: t('ກາຍກຳນົດ'), value: formatNumber(data.overdue), to: '/cases?overdue=1', tone: data.overdue > 0 ? 'danger' : undefined, sub: data.overdue > 0 ? t('ຕ້ອງຕິດຕາມດ່ວນ') : t('ບໍ່ມີ') },
    ];
    if (data.attention) {
      list.push({ key: 'soon', label: t('ໃກ້ຄົບກຳນົດ'), value: formatNumber(data.attention.due_soon), to: '/cases?sort=due_asc', tone: data.attention.due_soon > 0 ? 'warn' : undefined, sub: t('ພາຍໃນ 3 ວັນ') });
    }
    list.push({ key: 'done', label: t('ແກ້ໄຂແລ້ວ'), value: formatNumber(res?.resolved ?? (s.resolved ?? 0) + (s.closed ?? 0)), sub: t('ໃນຊ່ວງເວລານີ້') });
    if (res) {
      list.push(
        { key: 'avg', label: t('ເວລາແກ້ໄຂສະເລ່ຍ'), value: res.avg_days === null ? '-' : t('{0} ວັນ', Number(res.avg_days).toFixed(1)), sub: t('ນັບແຕ່ຮັບເລື່ອງ') },
        { key: 'ontime', label: t('ສຳເລັດຕາມກຳນົດ'), value: res.with_due ? `${PCT(res.on_time, res.with_due)}%` : '-', sub: t('{0} ຈາກ {1} ເຄສ', res.on_time, res.with_due) },
      );
    }
    return list;
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={data ? t('ພາບລວມດຽວກັນສຳລັບສະມາຊິກທຸກຄົນ · ຂໍ້ມູນ ນະ {0}', formatDateTime(data.generated_at)) : t('ພາບລວມດຽວກັນສຳລັບສະມາຊິກທຸກຄົນ')}
        actions={(
          <>
            <RealtimeIndicator status={rt} onRefresh={() => { void reload(); void urgentQ.reload(); void activityQ.reload(); }} refreshing={loading} />
            <Link to="/cases/new" className="btn btn-primary btn-sm"><FilePlus2 size={14} className="me-1" />{t('ເພີ່ມເຄສ')}</Link>
          </>
        )}
      />
      <div className="segmented mb-3" role="group" aria-label={t('ຊ່ວງເວລາ (ຕາມວັນທີຮັບເລື່ອງ)')}>
        {RANGES.map((r) => (
          <button key={r.key} type="button" className={range === r.key ? 'active' : ''} onClick={() => setRange(r.key)} aria-pressed={range === r.key}>
            {r.label}
          </button>
        ))}
      </div>

      {error && !data ? <ErrorState error={error} onRetry={() => void reload()} /> : !data ? <LoadingState /> : (
        <>
          {data.attention && <AttentionBar a={data.attention} />}

          <div className="stat-grid kpi-grid mb-3">
            {tiles.map((tile) => <KpiTile key={tile.key} tile={tile} />)}
          </div>

          <div className="row g-3">
            <div className="col-lg-8">
              <section className="card panel h-100">
                <div className="panel-header">
                  <div>
                    <h2 className="h6 mb-0">{t('ຕ້ອງຈັດການດ່ວນ')}</h2>
                    <div className="small text-secondary">{t('ກາຍກຳນົດ · ຄົບກຳນົດພາຍໃນ 3 ວັນ · ຍັງບໍ່ມອບໝາຍ')}</div>
                  </div>
                  <Link to="/cases?sort=due_asc" className="btn btn-sm btn-light">{t('ເບິ່ງທັງໝົດ')}</Link>
                </div>
                <div className="panel-body py-2">
                  {urgentQ.error && !urgentQ.data ? <ErrorState error={urgentQ.error} onRetry={() => void urgentQ.reload()} /> : <AttentionList rows={urgentQ.data ?? null} />}
                </div>
              </section>
            </div>
            <div className="col-lg-4 d-flex flex-column gap-3">
              <div>
              <ChartCard
                title={t('ຕາມສະຖານະ')}
                subtitle={t('{0} ເຄສ', formatNumber(data.total))}
                table={{ headers: [t('ສະຖານະ'), t('ຈຳນວນເຄສ'), '%'], rows: STATUSES.map((s) => [STATUS_LABEL[s], data.by_status[s] ?? 0, `${PCT(data.by_status[s] ?? 0, data.total)}%`]) }}
              >
                <StatusBreakdown data={data} link={casesLink} />
              </ChartCard>
              </div>
              <div>
                <ChartCard
                  title={t('ຕາມລະດັບຄວາມສຳຄັນ')}
                  subtitle={data.by_priority_open ? t('ຍັງຄ້າງ / ທັງໝົດ') : undefined}
                  table={{ headers: [t('ລະດັບ'), t('ທັງໝົດ'), t('ຍັງຄ້າງ')], rows: [...PRIORITIES].reverse().map((p) => [PRIORITY_LABEL[p], data.by_priority[p] ?? 0, data.by_priority_open?.[p] ?? '-']) }}
                >
                  <PriorityOpen data={data} link={casesLink} />
                </ChartCard>
              </div>
            </div>

            <div className="col-lg-6 col-xl-7">
              <ChartCard
                title={data.timeline.some((p) => p.resolved !== undefined) ? t('ຮັບເຂົ້າ ທຽບກັບ ແກ້ໄຂແລ້ວ') : t('ຈຳນວນເຄສທີ່ຮັບເລື່ອງ')}
                subtitle={t('ລາຍ{0}', bucket === 'day' ? t('ວັນ') : bucket === 'week' ? t('ອາທິດ (ເລີ່ມວັນຈັນ)') : t('ເດືອນ'))}
                table={{
                  headers: [t('ຊ່ວງເວລາ'), t('ຮັບເຂົ້າ'), t('ແກ້ໄຂແລ້ວ')],
                  rows: data.timeline.map((p) => [formatPeriod(p.period, bucket), p.created, p.resolved ?? '-']),
                }}
              >
                {data.timeline.length === 0
                  ? <div className="text-secondary small py-5 text-center">{t('ບໍ່ມີເຄສໃນຊ່ວງເວລານີ້')}</div>
                  : <TimelineChart data={data.timeline.map((p) => ({ label: formatPeriod(p.period, bucket), value: p.created, resolved: p.resolved }))} />}
              </ChartCard>
            </div>
            <div className="col-lg-6 col-xl-5">
              <ChartCard
                title={t('ພາລະງານຕໍ່ຜູ້ຮັບຜິດຊອບ')}
                subtitle={t('ແຖບ = ເຄສທີ່ຍັງຄ້າງ ແຍກຕາມສະຖານະ')}
                table={{ headers: [t('ຜູ້ຮັບຜິດຊອບ'), t('ທັງໝົດ'), t('ຍັງຄ້າງ')], rows: data.by_assignee.map((a) => [a.id ? a.name : t('ຍັງບໍ່ມອບໝາຍ'), a.count, a.open]) }}
              >
                <Workload data={data} link={casesLink} />
              </ChartCard>
            </div>

            <div className="col-lg-6 col-xl-4">
              <ChartCard title={t('ຕາມ BU & ບໍລິສັດ')} subtitle={t('ຕົວເລກທ້າຍແຖບ = ເຄສທັງໝົດ · ກົດຊື່ເພື່ອເບິ່ງລາຍການເຄສ')}
                table={groupTable(t('BU & ບໍລິສັດ'), companies)}>
                <RankedBars items={toBars(companies, (g) => (g.id ? casesLink({ companyId: g.id }) : undefined))} />
              </ChartCard>
            </div>
            <div className="col-lg-6 col-xl-4">
              <ChartCard title={t('ຕາມ Module')} subtitle={t('ຕົວເລກທ້າຍແຖບ = ເຄສທັງໝົດ · ກົດຊື່ເພື່ອເບິ່ງລາຍການເຄສ')}
                table={groupTable('Module', modulesData)}>
                <RankedBars items={toBars(modulesData, (g) => (g.id ? casesLink({ moduleId: g.id }) : undefined))} />
              </ChartCard>
            </div>
            <div className="col-lg-6 col-xl-4">
              <ChartCard title={t('ຕາມໜ່ວຍງານ')} subtitle={t('ຕົວເລກທ້າຍແຖບ = ເຄສທັງໝົດ')}
                table={groupTable(t('ໜ່ວຍງານ'), departmentsData)}>
                <RankedBars items={toBars(departmentsData, (g) => (g.name ? casesLink({ q: g.name }) : undefined))} />
              </ChartCard>
            </div>

            <div className="col-lg-6 col-xl-4">
              <ChartCard
                title={t('ຕາມປະເພດເຄສ')}
                table={{ headers: [t('ປະເພດ'), t('ຈຳນວນເຄສ')], rows: data.by_category.map((c) => [c.name, c.count]) }}
              >
                <RankedBars items={data.by_category.map((c) => ({ key: c.id, label: c.name, value: c.count, to: casesLink({ categoryId: c.id }) }))} />
              </ChartCard>
            </div>
            <div className="col-xl-8">
              <section className="card panel h-100">
                <div className="panel-header">
                  <h2 className="h6 mb-0">{t('ກິດຈະກຳລ່າສຸດ')}</h2>
                  <Link to="/history" className="btn btn-sm btn-light">{t('ປະຫວັດທັງໝົດ')}</Link>
                </div>
                <div className="panel-body py-2">
                  {activityQ.error && !activityQ.data ? <ErrorState error={activityQ.error} onRetry={() => void activityQ.reload()} /> : <RecentActivity rows={activityQ.data ?? null} />}
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
