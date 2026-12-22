import React, { useState, useEffect } from 'react';

export function MetricTile({ value, label, suffix = '', prefix = '', color = 'blue' }) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const numericValue = typeof value === 'number' ? value : parseInt(value) || 0;
    const duration = 200;
    const steps = 8;
    const increment = numericValue / steps;
    let current = 0;

    const timer = setInterval(() => {
      current += increment;
      if (current >= numericValue) {
        setDisplayValue(numericValue);
        clearInterval(timer);
      } else {
        setDisplayValue(Math.floor(current));
      }
    }, duration / steps);

    return () => clearInterval(timer);
  }, [value]);

  const colorClasses = {
    blue: 'from-accent-blue/15 to-accent-blue/5 border-accent-blue/20',
    green: 'from-accent-green/15 to-accent-green/5 border-accent-green/20',
    yellow: 'from-accent-yellow/15 to-accent-yellow/5 border-accent-yellow/20',
    red: 'from-accent-red/15 to-accent-red/5 border-accent-red/20',
  };

  return (
    <div className={`flex-1 min-w-0 rounded-md bg-gradient-to-br ${colorClasses[color]} border p-1.5`}>
      <div className="flex items-baseline gap-0.5">
        {prefix && <span className="text-[9px] text-gray-400">{prefix}</span>}
        <span className="text-sm font-bold metric-value leading-none">
          {typeof displayValue === 'number' ? displayValue.toLocaleString() : displayValue}
        </span>
        {suffix && <span className="text-[9px] text-gray-400">{suffix}</span>}
      </div>
      <p className="text-[9px] text-gray-400 truncate leading-tight">{label}</p>
    </div>
  );
}
