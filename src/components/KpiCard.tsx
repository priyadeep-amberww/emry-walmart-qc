import React from 'react';

interface KpiCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  accentColor?: 'brand' | 'green' | 'red' | 'amber' | 'purple';
  icon?: React.ComponentType<{ className?: string }>;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subValue,
  accentColor = 'brand',
  icon: Icon,
}) => {
  const borderClasses = {
    brand: 'border-l-4 border-l-brand-400 border-surface-800',
    green: 'border-l-4 border-l-emerald-500 border-surface-800',
    red: 'border-l-4 border-l-rose-500 border-surface-800',
    amber: 'border-l-4 border-l-amber-500 border-surface-800',
    purple: 'border-l-4 border-l-purple-500 border-surface-800',
  }[accentColor];

  const textClasses = {
    brand: 'text-brand-400',
    green: 'text-emerald-400',
    red: 'text-rose-400',
    amber: 'text-amber-400',
    purple: 'text-purple-400',
  }[accentColor];

  return (
    <div
      className={`bg-surface-900/90 rounded-xl p-4 border shadow-md flex flex-col justify-between transition-all hover:bg-surface-800/80 ${borderClasses}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
          {label}
        </span>
        {Icon && <Icon className={`w-4 h-4 ${textClasses} opacity-80`} />}
      </div>

      <div className="mt-2 flex items-baseline justify-between">
        <span className={`text-2xl font-extrabold tracking-tight font-mono ${textClasses}`}>
          {value}
        </span>
        {subValue && (
          <span className="text-xs font-semibold text-slate-400 font-mono">
            {subValue}
          </span>
        )}
      </div>
    </div>
  );
};
