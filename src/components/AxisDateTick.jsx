import React from 'react';

// Tick tanggal sumbu X yang menyesuaikan lebar kolom: font 9px bila kolom
// lega, 8px bila sempit, agar label tanggal tidak saling menimpa.
export function AxisDateTick({ x, y, payload, width, count, fill, dy = 10 }) {
  const colW = (Number(width) || 400) / Math.max(1, Number(count) || 1);
  const fontSize = colW >= 40 ? 9 : colW >= 30 ? 8 : 7;
  return (
    <text x={x} y={y} dy={dy} textAnchor="middle" fill={fill} fontSize={fontSize}>
      {payload?.value}
    </text>
  );
}
