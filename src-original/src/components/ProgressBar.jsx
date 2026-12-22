import React from 'react';

export function ProgressBar({ value, max = 100, label, showLabel = true, color = 'blue' }) {
  const percentage = max > 0 ? Math.min((value / max) * 100, 100) : 0;

  const colorClasses = {
    blue: 'bg-accent-blue',
    green: 'bg-accent-green',
    yellow: 'bg-accent-yellow',
    red: 'bg-accent-red',
  };

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex justify-between items-center mb-0.5">
          <span className="text-[9px] text-gray-400 truncate">{label}</span>
          <span className="text-[9px] font-medium text-white ml-1 shrink-0">{Math.round(percentage)}%</span>
        </div>
      )}
      <div className="h-1 bg-tertiary rounded-full overflow-hidden">
        <div
          className={`h-full ${colorClasses[color]} rounded-full transition-all duration-300`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
