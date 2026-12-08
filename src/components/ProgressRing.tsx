import { motion } from 'motion/react';

interface ProgressRingProps {
  label: string;
  current: number;
  target: number;
  accentColor: string;
}

export function ProgressRing({
  label,
  current,
  target,
  accentColor,
}: ProgressRingProps) {
  const safeTarget = Math.max(target, 1);
  const ratio = Math.min(current / safeTarget, 1);
  const radius = 35;
  const strokeWidth = 7.5;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="flex flex-col items-center justify-center text-center space-y-2.5">
      <div className="relative w-[86px] h-[86px] flex items-center justify-center">
        <svg className="w-[86px] h-[86px] -rotate-90" viewBox="0 0 86 86" aria-hidden="true">
          <circle
            cx="43"
            cy="43"
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-[#E8F1F0] dark:text-slate-800"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx="43"
            cy="43"
            r={radius}
            fill="none"
            stroke={accentColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
      </div>

      <div className="space-y-0.5">
        <p className="text-[20px] font-bold text-[#0D2626] dark:text-slate-100 tabular-nums leading-tight">
          {current} / {target}
        </p>
        <p className="text-[13px] font-medium text-[#5F706F] dark:text-slate-400">
          {label}
        </p>
      </div>
    </div>
  );
}
