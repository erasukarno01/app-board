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
