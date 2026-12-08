import {
  Bar,
  BarChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import type { MonthlySalesGaugeMetrics, WeeklyPulseMetrics } from '../utils/domainRules';

function formatLakhs(amount: number): string {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)}L`;
  }
  if (amount >= 1000) {
    return `₹${Math.round(amount / 1000)}K`;
  }
  return `₹${Math.round(amount)}`;
}

interface MonthlySalesGaugeCardProps {
  metrics: MonthlySalesGaugeMetrics;
  monthLabel: string;
  onOpenTargets: () => void;
}

export function MonthlySalesGaugeCard({
  metrics,
  monthLabel,
  onOpenTargets,
}: MonthlySalesGaugeCardProps) {
  const gaugeColor = metrics.achievementPct >= 100 ? '#2E7D32' : '#0B5D5E';
  const chartData = [
    {
      name: 'Sales',
      value: metrics.clampedPct,
      fill: gaugeColor,
    },
  ];

  const statusText = !metrics.hasTarget
    ? 'No target'
    : metrics.achievementPct >= 100
      ? 'Target achieved'
      : metrics.achievementPct >= 75
        ? 'On track'
        : 'Building pace';

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Monthly sales achievement gauge"
      className="figma-card p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[17px] font-bold text-[#0D2626] dark:text-slate-100 leading-tight">
            Monthly sales
          </h3>
          <p className="text-[12px] text-[#5F706F] dark:text-slate-400 truncate">
            {monthLabel} · {metrics.scopeLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenTargets}
          aria-label="Open monthly targets and incentives"
          className="px-3 py-1 rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[12px] font-bold inline-flex items-center gap-1 hover:bg-[#dce9e7] transition-colors shrink-0"
        >
          <span>{statusText}</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-[152px_1fr] items-center gap-3">
        <div className="relative h-[142px] w-[152px] min-w-0 mx-auto">
          <ResponsiveContainer
            width="100%"
            height={142}
            initialDimension={{ width: 152, height: 142 }}
          >
            <RadialBarChart
              cx="50%"
              cy="54%"
              innerRadius="74%"
              outerRadius="96%"
              barSize={13}
              data={chartData}
              startAngle={215}
              endAngle={-35}
            >
              <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
              <RadialBar
                background={{ fill: '#E8F1F0' }}
                dataKey="value"
                cornerRadius={12}
                isAnimationActive={true}
              />
            </RadialBarChart>
          </ResponsiveContainer>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-2">
            <span className="text-[26px] font-bold tracking-tight text-[#0D2626] dark:text-white tabular-nums leading-none">
              {metrics.achievementPct}%
            </span>
            <span className="text-[11px] font-medium text-[#5F706F] dark:text-slate-400 mt-1 tabular-nums">
              achieved
            </span>
          </div>
        </div>

        <div className="min-w-0 space-y-2.5">
          <div className="rounded-2xl bg-[#F6F9F8] dark:bg-slate-800/60 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
              Cumulative sales
            </p>
            <p className="text-[17px] font-bold text-[#0D2626] dark:text-white tabular-nums">
              {formatLakhs(metrics.salesAchieved)}
              <span className="text-[13px] font-medium text-[#5F706F] dark:text-slate-400">
                {' '}
                / {formatLakhs(metrics.salesTarget)}
              </span>
            </p>
          </div>

          <div className="flex items-center justify-between px-1 text-[12px]">
            <span className="text-[#5F706F] dark:text-slate-400 font-medium">
              {metrics.remainingSales > 0 ? 'To target' : 'Surplus'}
            </span>
            <span
              className={`font-bold tabular-nums ${
                metrics.remainingSales > 0
                  ? 'text-[#0D2626] dark:text-slate-200'
                  : 'text-[#2E7D32] dark:text-emerald-400'
              }`}
            >
              {metrics.remainingSales > 0
                ? formatLakhs(metrics.remainingSales)
                : `+${formatLakhs(metrics.salesAchieved - metrics.salesTarget)}`}
            </span>
          </div>
        </div>
      </div>
    </motion.section>
  );
}

interface WeeklyPulseCardProps {
  pulse: WeeklyPulseMetrics;
  onOpenTargets: () => void;
}

export function WeeklyPulseCard({ pulse, onOpenTargets }: WeeklyPulseCardProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Weekly Pulse 7-day call volume"
      className="figma-card p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[17px] font-bold text-[#0D2626] dark:text-slate-100 leading-tight">
            Weekly Pulse
          </h3>
          <p className="text-[12px] text-[#5F706F] dark:text-slate-400 tabular-nums">
            {pulse.weeklyTotalCalls} calls (7d) · {pulse.weeklyAvgCalls}/day avg
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenTargets}
          aria-label="View daily goal breakdown"
          className="px-3 py-1 rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[12px] font-bold tabular-nums shrink-0 hover:bg-[#dce9e7] transition-colors"
        >
          Goal {pulse.dailyAverageGoal}/day
        </button>
      </div>

      <div className="w-full h-[168px] min-w-0">
        <ResponsiveContainer
          width="100%"
          height={168}
          initialDimension={{ width: 320, height: 168 }}
        >
          <BarChart
            data={pulse.days}
            margin={{ top: 14, right: 6, left: -24, bottom: 0 }}
            barCategoryGap="26%"
          >
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#5F706F', fontSize: 11, fontWeight: 600 }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#5F706F', fontSize: 10 }}
              domain={[
                0,
                (dataMax: number) => Math.max(dataMax, pulse.dailyAverageGoal) + 2,
              ]}
            />
            <Tooltip
              cursor={{ fill: 'rgba(11, 93, 94, 0.06)' }}
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E5ECEA',
                borderRadius: '14px',
                fontSize: '12px',
                color: '#0D2626',
                boxShadow: '0 8px 20px rgba(13, 38, 38, 0.08)',
              }}
              labelFormatter={(_label, payload) => {
                const row = payload?.[0]?.payload as
                  | { label?: string; totalCalls?: number }
                  | undefined;
                return row ? `${row.label} · ${row.totalCalls ?? 0} calls` : '';
              }}
            />
            <ReferenceLine
              y={pulse.dailyAverageGoal}
              stroke="#2E7D32"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: `Goal ${pulse.dailyAverageGoal}`,
                position: 'insideTopRight',
                fill: '#2E7D32',
                fontSize: 10,
                fontWeight: 700,
              }}
            />
            <Bar
              dataKey="doctorCalls"
              name="Doctors"
              stackId="calls"
              fill="#0B5D5E"
              radius={[0, 0, 3, 3]}
            />
            <Bar
              dataKey="chemistCalls"
              name="Chemists"
              stackId="calls"
              fill="#E5A03B"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center justify-between pt-1 text-[11px] font-semibold text-[#5F706F] dark:text-slate-400">
        <div className="flex items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D5E]" aria-hidden="true" />
            Doctors
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E5A03B]" aria-hidden="true" />
            Chemists
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[#2E7D32] dark:text-emerald-400">
          <span className="w-3 border-t-2 border-dashed border-[#2E7D32]" aria-hidden="true" />
          Daily goal
        </span>
      </div>
    </motion.section>
  );
}
