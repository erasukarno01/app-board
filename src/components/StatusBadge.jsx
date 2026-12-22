import React from 'react';

export function StatusBadge({ online }) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={`w-2 h-2 rounded-full ${
          online
            ? 'bg-accent-green status-dot'
            : 'bg-accent-red'
        }`}
        style={online ? { boxShadow: '0 0 6px rgba(34,197,94,0.6)' } : {}}
      />
      <span className={`text-[10px] font-medium ${online ? 'text-accent-green' : 'text-accent-red'}`}>
        {online ? 'Online' : 'Offline'}
      </span>
    </div>
  );
}

// Pil status/badge dengan pasangan warna latar + teks yang kontras di kedua tema.
// Tone: green | yellow | red | gray | blue.
const PILL_TONES = {
  green: 'bg-green-500/20 text-green-400 border-green-500/40',
  yellow: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  red: 'bg-red-500/25 text-red-300 border-red-500/40',
  gray: 'bg-gray-500/25 text-gray-300 border-gray-500/40',
  blue: 'bg-accent-blue/20 text-blue-300 border-accent-blue/40',
};

export function Pill({ tone = 'gray', size = 'text-[9px]', className = '', title, children }) {
  return (
    <span
      title={title}
      className={`inline-block px-1.5 py-0.5 rounded-full border font-bold leading-none whitespace-nowrap ${size} ${PILL_TONES[tone] || PILL_TONES.gray} ${className}`}
    >
      {children}
    </span>
  );
}
