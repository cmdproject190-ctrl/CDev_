import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { VIZ } from './theme';
import { formatNumber } from '../../utils/format';
import { t } from '../../i18n';

export interface TimelinePoint { label: string; value: number; resolved?: number }

function TooltipBox({ active, payload, twoSeries }: { active?: boolean; payload?: { payload: TimelinePoint }[]; twoSeries: boolean }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="viz-tooltip">
      <div className="text-secondary">{p.label}</div>
      {twoSeries ? (
        <>
          <div><span className="legend-swatch" style={{ background: VIZ.series }} />{t('ຮັບເຂົ້າ')} <strong>{formatNumber(p.value)}</strong></div>
          <div><span className="legend-swatch" style={{ background: VIZ.resolved }} />{t('ແກ້ໄຂແລ້ວ')} <strong>{formatNumber(p.resolved ?? 0)}</strong></div>
        </>
      ) : <div><strong>{formatNumber(p.value)}</strong> {t('ເຄສ')}</div>}
    </div>
  );
}

/**
 * ຈຳນວນເຄສຕໍ່ຊ່ວງເວລາ. ຖ້າມີ resolved: ສອງແທ່ງ (ຮັບເຂົ້າ / ແກ້ໄຂແລ້ວ) ພ້ອມ legend
 * ຖ້າບໍ່ມີ: ຊຸດດຽວ (ບໍ່ມີ legend ເພາະຊື່ກຣາຟບອກແລ້ວ)
 * ສະແດງຕົວເລກເທິງແທ່ງເມື່ອມີບໍ່ເກີນ 16 ຊ່ວງເວລາ
 */
export function TimelineChart({ data }: { data: TimelinePoint[] }) {
  const twoSeries = data.some((p) => p.resolved !== undefined);
  const labels = data.length <= 16;
  const label = (dataKey: string) => (
    <LabelList dataKey={dataKey} position="top" offset={6} fill={VIZ.textPrimary} fontSize={12} fontWeight={600} formatter={(v: unknown) => (Number(v) > 0 ? formatNumber(Number(v)) : '')} />
  );
  return (
    <>
      {twoSeries && (
        <div className="chart-legend" aria-hidden="true">
          <span><span className="legend-swatch" style={{ background: VIZ.series }} />{t('ຮັບເຂົ້າ')}</span>
          <span><span className="legend-swatch" style={{ background: VIZ.resolved }} />{t('ແກ້ໄຂແລ້ວ')}</span>
        </div>
      )}
      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: labels ? 22 : 16, right: 8, left: -12, bottom: 0 }} barCategoryGap={twoSeries ? 8 : 4} barGap={2}>
            <CartesianGrid vertical={false} stroke={VIZ.grid} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: VIZ.axis }} tick={{ fill: VIZ.textSecondary, fontSize: 12 }} interval="preserveStartEnd" minTickGap={12} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: VIZ.textSecondary, fontSize: 12 }} width={44} tickFormatter={(v: number) => formatNumber(v)} />
            <Tooltip content={<TooltipBox twoSeries={twoSeries} />} cursor={{ fill: 'rgba(16,57,140,0.06)' }} />
            <Bar dataKey="value" name={t('ຮັບເຂົ້າ')} fill={VIZ.series} maxBarSize={twoSeries ? 16 : 24} radius={[4, 4, 0, 0]} activeBar={{ fill: VIZ.seriesHover }} isAnimationActive={false}>
              {labels && label('value')}
            </Bar>
            {twoSeries && (
              <Bar dataKey="resolved" name={t('ແກ້ໄຂແລ້ວ')} fill={VIZ.resolved} maxBarSize={16} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {labels && label('resolved')}
              </Bar>
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
