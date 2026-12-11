import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { VIZ } from './theme';
import { formatNumber } from '../../utils/format';
import { t } from '../../i18n';

export interface TimelinePoint { label: string; value: number }

function TooltipBox({ active, payload }: { active?: boolean; payload?: { payload: TimelinePoint }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="viz-tooltip">
      <div className="text-secondary">{p.label}</div>
      <div><strong>{formatNumber(p.value)}</strong> {t('ເຄສ')}</div>
    </div>
  );
}

/** คอลัมน์จำนวนเคสต่อช่วงเวลา (ซีรีส์เดียว จึงไม่มีกล่อง legend: ชื่อกราฟบอกแล้ว) */
export function TimelineChart({ data }: { data: TimelinePoint[] }) {
  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 16, right: 8, left: -12, bottom: 0 }} barCategoryGap={4}>
          <CartesianGrid vertical={false} stroke={VIZ.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: VIZ.axis }} tick={{ fill: VIZ.textSecondary, fontSize: 12 }} interval="preserveStartEnd" minTickGap={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: VIZ.textSecondary, fontSize: 12 }} width={44} tickFormatter={(v: number) => formatNumber(v)} />
          <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(37,125,224,0.08)' }} />
          <Bar dataKey="value" fill={VIZ.series} maxBarSize={24} radius={[4, 4, 0, 0]} activeBar={{ fill: VIZ.seriesHover }} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
