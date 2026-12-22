import React from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList,
} from 'recharts';
import { useTheme } from '../hooks/useTheme';
import { chartColors } from '../theme';
import { useTheme } from '../hooks/useTheme';
import { chartColors } from '../theme';

// Palet tetap per model agar warna konsisten antar kartu.
const PALETTE = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDDMMM(dateStr) {
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  const dd = dateStr.slice(8, 10);
  const m = parseInt(dateStr.slice(5, 7), 10);
  return `${dd} ${MONTHS[m - 1] || ''}`.trim();
}

// Legend jelas: per model satu baris berisi swatch garis solid (A)
// + swatch garis dashed (B), bukan dua entri terpisah per garis.
// Nama model memakai warna teks tema (bukan warna seri) agar kontras
// label selalu lolos di kedua tema; identitas seri dijaga swatch warna.
function TrendLegend({ models, colorOf, labelA, labelB, textColor }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 justify-center text-[11px]" style={{ color: textColor }}>
      {models.map((m) => (
        <span key={m} className="inline-flex items-center gap-1.5">
          <b style={{ color: textColor }}>{m}</b>
          <svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke={colorOf(m)} strokeWidth="2.5" /></svg>
          <span>{labelA}</span>
          <svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke={colorOf(m)} strokeWidth="2" strokeDasharray="5 3" /></svg>
          <span>{labelB}</span>
        </span>
      ))}
    </div>
  );
}

// rows: [{ date, model, a, b }] → pivot per tanggal.
// Garis A solid + garis B dashed per model (Plan perlu per user).
// Value label memakai warna teks tema (bukan warna seri) demi kontras.
export function ModelTrendChart({ title, rows, labelA = 'Actual', labelB = 'Plan', height = 120, fluid = false }) {
  const cc = chartColors(useTheme());
  const list = rows || [];
  if (list.length === 0) {
    return (
      <div>
        <div className="text-xs text-gray-300 mb-1">{title}</div>
        <div className="text-xs text-gray-400 text-center py-2">No trend data</div>
      </div>
    );
  }

  const models = [...new Set(list.map((r) => r.model))].sort();
  const colorOf = (model) => PALETTE[models.indexOf(model) % PALETTE.length];

  const byDate = new Map();
  for (const r of list) {
    if (!byDate.has(r.date)) byDate.set(r.date, { date: r.date, label: fmtDDMMM(r.date) });
    const row = byDate.get(r.date);
    row[`${r.model}__a`] = r.a ?? 0;
    row[`${r.model}__b`] = r.b ?? 0;
  }
  const data = [...byDate.values()].sort((x, y) => (x.date < y.date ? -1 : 1));

  const chart = (
      <ResponsiveContainer width="100%" height={fluid ? '100%' : height}>
        <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={cc.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
          <Tooltip
            contentStyle={{ backgroundColor: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: cc.tooltipText }}
            itemStyle={{ color: cc.tooltipText }}
            formatter={(value, name) => [Number(value).toLocaleString(), name]}
          />
          <Legend content={<TrendLegend models={models} colorOf={colorOf} labelA={labelA} labelB={labelB} textColor={cc.label} />} />
          {models.map((m) => (
            <React.Fragment key={m}>
              <Line type="monotone" dataKey={`${m}__a`} name={`${m} ${labelA}`} stroke={colorOf(m)} strokeWidth={2.5} dot={{ r: 2, fill: colorOf(m) }} connectNulls>
                <LabelList dataKey={`${m}__a`} position="top" style={{ fill: cc.label, fontSize: 10, fontWeight: 'bold' }} formatter={(v) => Number(v).toLocaleString()} />
              </Line>
              <Line type="monotone" dataKey={`${m}__b`} name={`${m} ${labelB}`} stroke={colorOf(m)} strokeWidth={2} strokeDasharray="8 4" dot={false} connectNulls opacity={0.9}>
                <LabelList dataKey={`${m}__b`} position="bottom" style={{ fill: cc.tick, fontSize: 9 }} formatter={(v) => Number(v).toLocaleString()} />
              </Line>
            </React.Fragment>
          ))}
        </LineChart>
      </ResponsiveContainer>
  );

  if (fluid) {
    return (
      <div className="w-full flex-1 min-h-0 flex flex-col">
        <div className="text-xs text-gray-300 mb-1 shrink-0">{title}</div>
        <div className="flex-1 min-h-[80px]">{chart}</div>
      </div>
    );
  }
  return (
    <div>
      <div className="text-xs text-gray-300 mb-1">{title}</div>
      {chart}
    </div>
  );
}
