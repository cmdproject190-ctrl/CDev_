import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Clock, FilePlus2, UserX } from 'lucide-react';
import { getDashboard, listAttentionCases, type AttentionRow } from '../services/dashboard';
import type { DashboardSummary } from '../types/database';
import { Avatar } from '../components/ui/Badges';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../components/ui/States';
import { RealtimeIndicator } from '../components/ui/RealtimeIndicator';
import { ChartCard } from '../components/charts/ChartCard';
import { TimelineChart } from '../components/charts/TimelineChart';
import { StatusDonut } from '../components/charts/StatusDonut';
import { STATUSES, STATUS_LABEL } from '../utils/labels';
import { addDays, daysBetween, dueInfo, formatDateTime, formatNumber, formatPeriod, todayBangkok } from '../utils/format';
import { fillTimeline } from '../utils/timeline';
import { t } from '../i18n';

type Range = '30d' | '90d' | 'year' | 'all' | 'custom';
const RANGES: { key: Range; label: string }[] = [
  { key: '30d', label: t('30 ວັນ') },
  { key: '90d', label: t('90 ວັນ') },
  { key: 'year', label: t('ປີນີ້') },
  { key: 'all', label: t('ທັງໝົດ') },
  { key: 'custom', label: t('ກຳນົດເອງ') },
];

type Bucket = 'day' | 'week' | 'month';

/** ຊ່ວງທີ່ກຳນົດເອງ: ສັ້ນສະແດງລາຍວັນ, ກາງສະແດງລາຍອາທິດ, ຍາວສະແດງລາຍເດືອນ */
function customBucket(from: string, to: string): Bucket {
  const days = daysBetween(from, to) + 1;
  return days <= 31 ? 'day' : days <= 180 ? 'week' : 'month';
}

function rangeParams(r: Range, custom: { from: string; to: string }): { from: string | null; to: string | null; bucket: Bucket } {
  const today = todayBangkok();
  if (r === 'custom') {
    const [from, to] = [custom.from, custom.to].sort();
    return { from, to, bucket: customBucket(from, to) };
  }
  return { ...presetParams(r, today), to: null };
}

function presetParams(r: Exclude<Range, 'custom'>, today: string): { from: string | null; bucket: Bucket } {
  if (r === '30d') return { from: addDays(today, -29), bucket: 'week' };
  if (r === '90d') return { from: addDays(today, -89), bucket: 'week' };
  if (r === 'year') return { from: `${today.slice(0, 4)}-01-01`, bucket: 'month' };
  return { from: null, bucket: 'month' };
}

const NONE = t('ບໍ່ລະບຸ');
const TOP = 10;
const PCT = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
type Link_ = (p: Record<string, string>) => string;

interface Tile { key: string; label: string; value: string; sub?: ReactNode; to?: string; tone?: 'danger' | 'brand' }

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

function Panel({ title, subtitle, action, wrap, children }: { title: string; subtitle?: string; action?: ReactNode; wrap?: boolean; children: ReactNode }) {
  return (
    <section className="card panel h-100">
      <div className={`panel-header${wrap ? ' panel-header-wrap' : ''}`}>
        <div>
          <h2 className="h6 mb-0">{title}</h2>
          {subtitle && <div className="small text-secondary">{subtitle}</div>}
        </div>
        {action}
      </div>
      <div className="panel-body panel-body-flush">{children}</div>
    </section>
  );
}

const Empty = ({ text }: { text: string }) => <div className="text-secondary small py-4 text-center">{text}</div>;
const Zero = ({ n }: { n: number }) => (n > 0 ? <>{formatNumber(n)}</> : <span className="dash-zero">0</span>);

/** ເຄສທີ່ຕ້ອງຈັດການດ່ວນ: ກາຍກຳນົດ / ໃກ້ຄົບກຳນົດ / ຍັງບໍ່ມອບໝາຍ */
/** ເຫດຜົນທີ່ເຄສຢູ່ໃນລາຍການດ່ວນ (ອາດມີຫຼາຍຂໍ້) */
function UrgentReasons({ r }: { r: AttentionRow }) {
  const due = dueInfo(r.due_date, r.status);
  const days = r.due_date ? daysBetween(todayBangkok(), r.due_date.slice(0, 10)) : null;
  return (
    <div className="urgent-reasons">
      {due?.tone === 'over' && days !== null && <span className="badge-overdue"><AlertCircle size={12} aria-hidden="true" />{t('ກາຍກຳນົດ {0} ວັນ', -days)}</span>}
      {due?.tone === 'soon' && days === 0 && <span className="due-hint due-soon"><Clock size={12} aria-hidden="true" />{t('ຄົບກຳນົດມື້ນີ້')}</span>}
      {due?.tone === 'soon' && days !== null && days > 0 && <span className="due-hint due-soon"><Clock size={12} aria-hidden="true" />{t('ໃກ້ຄົບກຳນົດ (ອີກ {0} ວັນ)', days)}</span>}
      {!r.assigned_to && <span className="reason-unassigned"><UserX size={12} aria-hidden="true" />{t('ຍັງບໍ່ມອບໝາຍ')}</span>}
    </div>
  );
}

function DueTable({ rows }: { rows: AttentionRow[] | null }) {
  if (!rows) return <LoadingState />;
  if (!rows.length) return <Empty text={t('ບໍ່ມີເຄສທີ່ຕ້ອງຈັດການດ່ວນ')} />;
  const unassigned = <span className="text-unassigned">{t('ຍັງບໍ່ມອບໝາຍ')}</span>;
  return (
    <table className="dash-table">
      <thead><tr><th>{t('ເຄສ')}</th><th className="d-none d-md-table-cell">{t('ຜູ້ຮັບຜິດຊອບ')}</th><th>{t('ເຫດຜົນ')}</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="dash-fill">
              <Link to={`/cases/${r.id}`} className="dash-case-title">{r.title}</Link>
              {r.description?.trim() && <div className="dash-case-desc" title={r.description.trim().slice(0, 500)}>{r.description.replace(/\s+/g, ' ').trim()}</div>}
              <div className="dash-case-meta"><span className="case-no">{r.case_number}</span><span className="d-md-none"> · {r.assignee_name ?? unassigned}</span></div>
            </td>
            <td className="d-none d-md-table-cell text-nowrap">{r.assignee_name ?? unassigned}</td>
            <td className="text-nowrap"><UrgentReasons r={r} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** ແຕ່ລະຄົນຖືເຄສ: ຍັງຄ້າງ / ກາຍກຳນົດ (ຫຼັງ migration 1600) / ປິດແລ້ວ */
function TeamTable({ data, link }: { data: DashboardSummary; link: Link_ }) {
  const rows = [...data.by_assignee].sort((a, b) => (a.id === null ? 1 : b.id === null ? -1 : b.open - a.open));
  if (!rows.length) return <Empty text={t('ບໍ່ມີຂໍ້ມູນ')} />;
  const hasOver = rows.some((a) => a.overdue !== undefined);
  return (
    <table className="dash-table">
      <thead><tr><th>{t('ຜູ້ຮັບຜິດຊອບ')}</th><th className="num">{t('ຍັງຄ້າງ')}</th>{hasOver && <th className="num">{t('ກາຍກຳນົດ')}</th>}<th className="num">{t('ປິດແລ້ວ')}</th></tr></thead>
      <tbody>
        {rows.map((a) => (
          <tr key={a.id ?? 'none'}>
            <td className="dash-fill">
              {a.id
                ? <span className="assignee"><Avatar name={a.name} /><Link to={link({ assignedTo: a.id })} className="text-truncate">{a.name}</Link></span>
                : <Link to={link({ assignedTo: 'none' })} className="text-unassigned">{t('ຍັງບໍ່ມອບໝາຍ')}</Link>}
            </td>
            <td className={`num fw-semibold${a.id ? '' : ' text-unassigned'}`}><Zero n={a.open} /></td>
            {hasOver && <td className="num">{(a.overdue ?? 0) > 0 ? <span className="text-unassigned fw-semibold">{formatNumber(a.overdue ?? 0)}</span> : <span className="dash-zero">0</span>}</td>}
            <td className="num"><Zero n={a.count - a.open} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Source = 'company' | 'module' | 'department' | 'category';
const SOURCES: { key: Source; label: string }[] = [
  { key: 'company', label: t('BU & ບໍລິສັດ') },
  { key: 'module', label: 'Module' },
  { key: 'department', label: t('ໜ່ວຍງານ/ພະແນກ') },
  { key: 'category', label: t('ປະເພດເຄສ') },
];
interface Group { key: string; name: string; count: number; open?: number; to?: string; muted?: boolean }

function sourceGroups(data: DashboardSummary, src: Source, link: Link_): Group[] {
  const raw: { id?: string | null; name: string | null; count: number; open?: number }[] =
    src === 'company' ? data.by_company ?? []
      : src === 'module' ? data.by_module ?? []
        : src === 'department' ? data.by_department ?? []
          : data.by_category;
  const to = (g: { id?: string | null; name: string | null }) => {
    if (src === 'department') return g.name ? link({ department: g.name }) : undefined;
    if (!g.id) return undefined;
    return link(src === 'company' ? { companyId: g.id } : src === 'module' ? { moduleId: g.id } : { categoryId: g.id });
  };
  const named = raw.filter((g) => g.name !== null);
  const none = raw.find((g) => g.name === null);
  const sum = (list: typeof raw, k: 'count' | 'open') => list.reduce((s, g) => s + (g[k] ?? 0), 0);
  const items: Group[] = named.slice(0, named.length > TOP ? TOP - 1 : TOP)
    .map((g) => ({ key: g.id ?? g.name ?? '', name: g.name ?? NONE, count: g.count, open: g.open, to: to(g) }));
  if (named.length > TOP) {
    const rest = named.slice(TOP - 1);
    items.push({ key: '__other', name: t('ອື່ນໆ ({0} ລາຍການ)', rest.length), count: sum(rest, 'count'), open: rest[0].open === undefined ? undefined : sum(rest, 'open'), muted: true });
  }
  if (none) items.push({ key: '__none', name: NONE, count: none.count, open: none.open, muted: true });
  return items;
}

/** ເຄສມາຈາກໃສ: ຕາຕະລາງພ້ອມແຖບສັດສ່ວນ ສະຫຼັບ BU / Module / ໜ່ວຍງານ / ປະເພດ */
function SourceTable({ data, link }: { data: DashboardSummary; link: Link_ }) {
  const [src, setSrc] = useState<Source>('company');
  const items = sourceGroups(data, src, link);
  const max = Math.max(...items.map((g) => g.count), 1);
  const label = SOURCES.find((s) => s.key === src)!.label;
  return (
    <Panel
      title={t('ເຄສມາຈາກໃສ')}
      subtitle={t('ກົດຊື່ເພື່ອເບິ່ງລາຍການເຄສ')}
      wrap
      action={(
        <div className="segmented segmented-sm dash-seg" role="group" aria-label={t('ແຍກຕາມ')}>
          {SOURCES.map((s) => (
            <button key={s.key} type="button" className={src === s.key ? 'active' : ''} aria-pressed={src === s.key} onClick={() => setSrc(s.key)}>{s.label}</button>
          ))}
        </div>
      )}
    >
      {!items.length ? <Empty text={t('ບໍ່ມີຂໍ້ມູນ')} /> : (
        <table className="dash-table">
          <thead>
            <tr>
              <th>{label}</th>
              <th className="d-none d-sm-table-cell"><span className="visually-hidden">{t('ສັດສ່ວນ')}</span></th>
              <th className="num">{t('ທັງໝົດ')}</th><th className="num">{t('ຍັງຄ້າງ')}</th><th className="num">{t('ປິດແລ້ວ')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((g) => (
              <tr key={g.key}>
                <td className="dash-name">{g.to ? <Link to={g.to}>{g.name}</Link> : <span className={g.muted ? 'text-secondary' : ''}>{g.name}</span>}</td>
                <td className="dash-bar-cell d-none d-sm-table-cell" aria-hidden="true">
                  <div className="dash-bar"><span className={g.muted ? 'muted' : ''} style={{ width: `${Math.max(2, (g.count / max) * 100)}%` }} /></div>
                </td>
                <td className="num fw-semibold">{formatNumber(g.count)}</td>
                <td className="num">{g.open === undefined ? <span className="dash-zero">-</span> : <Zero n={g.open} />}</td>
                <td className="num">{g.open === undefined ? <span className="dash-zero">-</span> : <Zero n={g.count - g.open} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export function DashboardPage() {
  const [range, setRange] = useState<Range>('90d');
  const [custom, setCustom] = useState(() => ({ from: addDays(todayBangkok(), -29), to: todayBangkok() }));
  const { from, to, bucket } = rangeParams(range, custom);
  const { data, error, loading, reload } = useAsync(() => getDashboard(from, to, bucket), [from, to, bucket]);
  const urgentQ = useAsync(() => listAttentionCases(6), []);
  const timeline = useMemo(() => (data ? fillTimeline(data.timeline, bucket, from, to ?? todayBangkok()) : []), [data, bucket, from, to]);
  const rt = useRealtime([{ table: 'cases' }, { table: 'case_history' }], () => {
    void reload(true); void urgentQ.reload(true);
  });
  /** ລິ້ງໄປໜ້າລາຍການເຄສ ໂດຍຮັກສາຊ່ວງເວລາທີ່ເລືອກໄວ້ */
  const casesLink = (params: Record<string, string>) => {
    const qs = new URLSearchParams({ ...params, ...(from ? { from } : {}), ...(to ? { to } : {}) });
    return `/cases?${qs.toString()}`;
  };

  const tiles = useMemo((): Tile[] => {
    if (!data) return [];
    const s = data.by_status;
    const open = (s.new ?? 0) + (s.pending ?? 0) + (s.in_progress ?? 0);
    const prev = data.previous_total;
    const delta = prev === undefined || prev === null ? null : data.total - prev;
    const res = data.resolution;
    const overdue = data.attention?.overdue ?? data.overdue;
    return [
      {
        key: 'total', label: t('ເຄສທັງໝົດ'), value: formatNumber(data.total), to: casesLink({}), tone: 'brand',
        sub: delta === null ? undefined : delta === 0 ? t('ເທົ່າກັບຊ່ວງກ່ອນ') : <span className={delta > 0 ? 'delta-up' : 'delta-down'}>{delta > 0 ? '▲' : '▼'} {t('{0} ຈາກຊ່ວງກ່ອນ', formatNumber(Math.abs(delta)))}</span>,
      },
      {
        key: 'open', label: t('ຍັງຄ້າງ'), value: formatNumber(open), to: casesLink({ status: 'open' }),
        sub: t('ໃໝ່ {0} · ລໍຖ້າ {1} · ກຳລັງເຮັດ {2}', s.new ?? 0, s.pending ?? 0, s.in_progress ?? 0),
      },
      {
        key: 'overdue', label: t('ກາຍກຳນົດ'), value: formatNumber(overdue), to: '/cases?overdue=1', tone: overdue > 0 ? 'danger' : undefined,
        sub: data.attention ? t('ໃກ້ຄົບກຳນົດອີກ {0} ເຄສ', formatNumber(data.attention.due_soon)) : overdue > 0 ? t('ຕ້ອງຕິດຕາມດ່ວນ') : t('ບໍ່ມີ'),
      },
      {
        key: 'closed', label: t('ປິດແລ້ວ'), value: formatNumber(data.total - open),
        sub: res?.with_due ? t('ສຳເລັດຕາມກຳນົດ {0}%', PCT(res.on_time, res.with_due)) : t('ໃນຊ່ວງເວລານີ້'),
      },
    ];
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={data ? t('ພາບລວມດຽວກັນສຳລັບສະມາຊິກທຸກຄົນ · ຂໍ້ມູນ ນະ {0}', formatDateTime(data.generated_at)) : t('ພາບລວມດຽວກັນສຳລັບສະມາຊິກທຸກຄົນ')}
        actions={(
          <>
            <RealtimeIndicator status={rt} onRefresh={() => { void reload(); void urgentQ.reload(); }} refreshing={loading} />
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
      {range === 'custom' && (
        <div className="date-range mb-3">
          <label>
            <span>{t('ຈາກວັນທີ')}</span>
            <input type="date" className="form-control form-control-sm" value={custom.from} max={todayBangkok()}
              onChange={(e) => { if (e.target.value) setCustom((c) => ({ ...c, from: e.target.value })); }} />
          </label>
          <label>
            <span>{t('ຫາວັນທີ')}</span>
            <input type="date" className="form-control form-control-sm" value={custom.to} max={todayBangkok()}
              onChange={(e) => { if (e.target.value) setCustom((c) => ({ ...c, to: e.target.value })); }} />
          </label>
          {from && to && <span className="small text-secondary">{t('{0} ວັນ', daysBetween(from, to) + 1)}</span>}
        </div>
      )}

      {error && !data ? <ErrorState error={error} onRetry={() => void reload()} /> : !data ? <LoadingState /> : (
        <>
          <div className="stat-grid kpi-grid mb-3">
            {tiles.map((tile) => <KpiTile key={tile.key} tile={tile} />)}
          </div>

          <div className="row g-3">
            <div className="col-lg-5">
              <ChartCard
                title={t('ເຄສຕາມສະຖານະ')}
                table={{ headers: [t('ສະຖານະ'), t('ຈຳນວນເຄສ'), '%'], rows: STATUSES.map((s) => [STATUS_LABEL[s], data.by_status[s] ?? 0, `${PCT(data.by_status[s] ?? 0, data.total)}%`]) }}
              >
                {data.total === 0
                  ? <Empty text={t('ບໍ່ມີເຄສໃນຊ່ວງເວລານີ້')} />
                  : <StatusDonut counts={data.by_status} total={data.total} link={(s) => casesLink({ status: s })} />}
              </ChartCard>
            </div>
            <div className="col-lg-7">
              <ChartCard
                title={data.timeline.some((p) => p.resolved !== undefined) ? t('ຮັບເຂົ້າ ທຽບກັບ ແກ້ໄຂແລ້ວ') : t('ຈຳນວນເຄສທີ່ຮັບເລື່ອງ')}
                subtitle={t('ລາຍ{0}', bucket === 'day' ? t('ວັນ') : bucket === 'week' ? t('ອາທິດ (ເລີ່ມວັນຈັນ)') : t('ເດືອນ'))}
                table={{ headers: [t('ຊ່ວງເວລາ'), t('ຮັບເຂົ້າ'), t('ແກ້ໄຂແລ້ວ')], rows: timeline.map((p) => [formatPeriod(p.period, bucket), p.created, p.resolved ?? '-']) }}
              >
                {timeline.length === 0
                  ? <Empty text={t('ບໍ່ມີເຄສໃນຊ່ວງເວລານີ້')} />
                  : <TimelineChart data={timeline.map((p) => ({ label: formatPeriod(p.period, bucket), value: p.created, resolved: p.resolved }))} />}
              </ChartCard>
            </div>

            <div className="col-xl-7">
              <Panel
                title={t('ຕ້ອງຈັດການດ່ວນ')}
                subtitle={t('ກາຍກຳນົດ · ຄົບກຳນົດພາຍໃນ 3 ວັນ · ຍັງບໍ່ມອບໝາຍ')}
                action={<Link to="/cases?sort=due_asc" className="btn btn-sm btn-light">{t('ເບິ່ງທັງໝົດ')}</Link>}
              >
                {urgentQ.error && !urgentQ.data ? <ErrorState error={urgentQ.error} onRetry={() => void urgentQ.reload()} /> : <DueTable rows={urgentQ.data ?? null} />}
              </Panel>
            </div>
            <div className="col-xl-5">
              <Panel title={t('ແຕ່ລະຄົນຖືເຄສ')} subtitle={t('ເຄສໃນຊ່ວງເວລາທີ່ເລືອກ')}>
                <TeamTable data={data} link={casesLink} />
              </Panel>
            </div>

            <div className="col-12">
              <SourceTable data={data} link={casesLink} />
            </div>
          </div>
        </>
      )}
    </>
  );
}
