import React from 'react';
import { SERIES } from '../theme';

export function OEEGauge({ value, size = 'small' }) {
  const percentage = Math.min(Math.max(value, 0), 100);
  const circumference = 2 * Math.PI * 28;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const getColor = (val) => {
    if (val >= 85) return SERIES.green;
    if (val >= 70) return SERIES.yellow;
    return SERIES.red;
  };

  const stroke = getColor(percentage);

  const sizes = {
    small: { w: 40, r: 28, sw: 3, fs: '10px' },
    medium: { w: 48, r: 32, sw: 4, fs: '12px' },
    large: { w: 56, r: 36, sw: 4, fs: '14px' },
  };

  const { w, r, sw, fs } = sizes[size] || sizes.small;

  return (
    <div className="relative" style={{ width: w, height: w }}>
      <svg className="w-full h-full transform -rotate-90" viewBox={`0 0 ${w} ${w}`}>
        <circle cx={w / 2} cy={w / 2} r={r} fill="none" stroke="currentColor" strokeWidth={sw} className="text-gray-700" />
        <circle
          cx={w / 2}
          cy={w / 2}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.3s ease-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-bold metric-value leading-none" style={{ fontSize: fs }}>{Math.round(percentage)}%</span>
      </div>
    </div>
  );
}
