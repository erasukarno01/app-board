import React from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { StatusBadge } from './StatusBadge';
import { useTheme } from '../hooks/useTheme';
import { chartColors } from '../theme';

const TOOLTIP_BASE = {
  border: '1px solid rgba(255,255,255,.1)',
  borderRadius: 8,
  fontSize: 12,
};
const AXIS_FONT_SIZE = 8;
const LABEL_FONT = { fontSize: 8, fontWeight: 600 };
const num = (v) => Number(v || 0).toLocaleString();
// Label batang: hanya nilai > 0 (nol disembunyikan agar tidak berisik).
const nz = (v) => (Number(v) > 0 ? num(v) : '');

// Label nilai hanya di titik TERAKHIR garis (menghindari 11–21 label bertumpuk).
const lastLabel = (color, lastIdx) => (p) => {
  if (!p || p.index !== lastIdx || p.value === null || p.value === undefined) return null;
  return (
    <text x={p.x} y={p.y} dy={-5} fill={color} fontSize={8} fontWeight="bold" textAnchor="middle">
      {num(p.value)}
    </text>
  );
};

// Legend recharts: teks mengikuti tema (swatch garis tetap warna seri).
const legendText = (cc) => (value) => <span style={{ color: cc.label, fontSize: 9 }}>{value}</span>;

// Kartu Material: header 1 baris + chart kebutuhan harian (batang berlabel)
// + garis stok & akumulasi (label di titik akhir).
// Warna batang: hijau bila tanggal masih tercover stok, oranye bila tidak.
function MaterialDailyCard({ m, cc }) {
  const data = (m.daily || []).map((d) => ({ ...d, stock: m.stock }));
  const lastIdx = data.length - 1;
  const tick = { fill: cc.tick, fontSize: AXIS_FONT_SIZE };
  const labelStyle = { ...LABEL_FONT, fill: cc.label };
  const tooltipStyle = { ...TOOLTIP_BASE, backgroundColor: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}` };
  if (!data.length) {
    return (
      <div className="fg-mat-card h-full card p-1.5 flex flex-col overflow-hidden min-h-0">
        <div className="text-[11px] font-semibold truncate">{m.matCode}</div>
        <div className="flex-1 flex items-center justify-center text-[10px] text-gray-400">No demand data</div>
      </div>
    );
  }
  const short = m.shortfall > 0;
  return (
    <div className="fg-mat-card h-full card p-1.5 flex flex-col overflow-hidden min-h-0">
      <div className="flex items-center gap-1.5 mb-0.5 min-w-0 shrink-0">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: short ? '#f59e0b' : '#10b981' }} />
        <span className="text-[11px] font-bold truncate">{m.matCode} <span className="font-normal text-gray-400">— {m.matName}</span></span>
        <span className="ml-auto text-[10px] text-gray-400 whitespace-nowrap shrink-0">
          Need <b className="text-white">{num(m.need)}</b> · Stock <b className="text-white">{num(m.stock)}</b> ·{' '}
          <b style={{ color: m.coverage >= 100 ? cc.greenText : cc.yellowText }}>{m.coverage}%</b>
        </span>
      </div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="rgba(148,163,184,.12)" vertical={false} />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tick={tick} axisLine={false} tickLine={false} width={42} allowDecimals={false} />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v, name) => [`${num(v)} ${m.baseUnit}`, name]}
              labelFormatter={(l) => `Date ${l}`}
            />
            <Legend wrapperStyle={{ fontSize: 8 }} iconSize={7} />
            <Line type="linear" dataKey="stock" name="Current Stock" stroke="#00f2fe" strokeWidth={2} dot={false}>
              <LabelList dataKey="stock" content={lastLabel('#00f2fe', lastIdx)} />
            </Line>
            <Line type="monotone" dataKey="cum" name="Akumulasi Sales" stroke="#a78bfa" strokeWidth={2} strokeDasharray="6 4" dot={false}>
              <LabelList dataKey="cum" content={lastLabel('#a78bfa', lastIdx)} />
            </Line>
            <Bar dataKey="need" name="Sales Qty" radius={[3, 3, 0, 0]} maxBarSize={20}>
              {data.map((d, i) => (
                <Cell key={i} fill={d.covered ? 'rgba(16,185,129,.65)' : 'rgba(245,158,11,.7)'} stroke={d.covered ? '#10b981' : '#f59e0b'} strokeWidth={1} />
              ))}
              <LabelList dataKey="need" position="top" style={labelStyle} formatter={nz} />
            </Bar>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// Kartu Bin Flow & Forecast: 21 hari (10 aktual + 10 dari Open SO).
// Semua batang berlabel nilai (nol disembunyikan); garis berlabel di titik akhir.
function BinForecastCard({ d, cc }) {
  const tick = { fill: cc.tick, fontSize: AXIS_FONT_SIZE };
  const labelStyle = { ...LABEL_FONT, fill: cc.label };
  const tooltipStyle = { ...TOOLTIP_BASE, backgroundColor: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}` };
  if (!d || !(d.labels || []).length) {
    return (
      <div className="fg-bin-card h-full card p-1.5 flex flex-col overflow-hidden min-h-0">
        <div className="text-[11px] font-semibold">Bin Flow &amp; Forecast</div>
        <div className="flex-1 flex items-center justify-center text-[10px] text-gray-400">No bin movement data</div>
      </div>
    );
  }
  const data = d.labels.map((label, i) => ({
    label,
    binOut: d.binOut[i] ?? 0,
    binRet: d.binRet[i] ?? 0,
    binsNeeded: d.binsNeeded[i] ?? 0,
    cumNeed: d.cumNeed?.[i] ?? null,
    availableLine: d.available,
  }));
  const lastIdx = data.length - 1;
  const hasData = data.some((r) => r.binOut > 0 || r.binRet > 0 || r.binsNeeded > 0);
  const needColor = (v) => (d.available !== null && v > d.available ? 'rgba(239,68,68,.8)' : 'rgba(79,172,254,.55)');
  return (
    <div className="fg-bin-card h-full card p-1.5 flex flex-col overflow-hidden min-h-0">
      <div className="flex items-center gap-2 mb-0.5 shrink-0 min-w-0">
        <span className="text-[11px] font-semibold whitespace-nowrap">Bin Flow &amp; Forecast</span>
        <span className="text-[9px] text-gray-400 truncate">10d actual OUT/IN + 10d need from Open SO</span>
        <span className="ml-auto text-[10px] text-gray-400 whitespace-nowrap shrink-0">
          need <b className="text-accent-cyan">{num(d.sumNeed)}</b> · avail <b className="text-accent-green">{num(d.available)}</b>{' '}
          {d.short > 0 ? <b className="text-red-400">SHORT {num(d.short)}</b> : <b className="text-accent-green">Enough</b>}
        </span>
      </div>
      {!d.soAvailable && (
        <div className="text-[10px] text-red-400 mb-0.5 shrink-0">Sales Order DB unreachable — forecast empty.</div>
      )}
      <div className="flex-1 min-h-0">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,.12)" vertical={false} />
              <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis yAxisId="left" tick={tick} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
              <YAxis yAxisId="right" orientation="right" tick={tick} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${num(v)} bin`} />
              <Legend wrapperStyle={{ fontSize: 8 }} iconSize={7} />
              {d.today && <ReferenceLine x={d.today} yAxisId="left" stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'today', fill: '#f59e0b', fontSize: 8, position: 'top' }} />}
              <Bar yAxisId="left" dataKey="binOut" name="Bin OUT" fill="rgba(245,158,11,.75)" radius={[2, 2, 0, 0]} maxBarSize={10}>
                <LabelList dataKey="binOut" position="top" style={labelStyle} formatter={nz} />
              </Bar>
              <Bar yAxisId="left" dataKey="binRet" name="Bin IN" fill="rgba(16,185,129,.75)" radius={[2, 2, 0, 0]} maxBarSize={10}>
                <LabelList dataKey="binRet" position="top" style={labelStyle} formatter={nz} />
              </Bar>
              <Bar yAxisId="left" dataKey="binsNeeded" name="Bins needed" radius={[2, 2, 0, 0]} maxBarSize={10}>
                {data.map((r, i) => (
                  <Cell key={i} fill={needColor(r.binsNeeded)} stroke="#4facfe" strokeWidth={1} strokeDasharray="5 3" />
                ))}
                <LabelList dataKey="binsNeeded" position="top" style={labelStyle} formatter={nz} />
              </Bar>
              <Line yAxisId="left" type="linear" dataKey="availableLine" name={`Available (${num(d.available)})`} stroke="#10b981" strokeWidth={2} dot={false}>
                <LabelList dataKey="availableLine" content={lastLabel('#10b981', lastIdx)} />
              </Line>
              <Line yAxisId="right" type="monotone" dataKey="cumNeed" name="Accum. need" stroke="#f472b6" strokeWidth={2} dot={false} connectNulls>
                <LabelList dataKey="cumNeed" content={lastLabel('#f472b6', lastIdx)} />
              </Line>
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-[10px] text-gray-400">No bin movement data</div>
        )}
      </div>
    </div>
  );
}

// Strip ringkasan bin (sama seperti bin-dash di app-fg).
function BinDashStrip({ b }) {
  const stats = [
    { k: 'total', label: 'TOTAL STOCK BIN', color: 'text-white' },
    { k: 'available', label: 'AVAILABLE', color: 'text-accent-green' },
    { k: 'in_transit', label: 'IN TRANSIT (<7D)', color: 'text-accent-cyan' },
    { k: 'on_customer', label: 'ON CUSTOMER (8–30D)', color: 'text-accent-yellow' },
    { k: 'overdue_30', label: 'OVER 30 DAYS', color: 'text-red-400' },
  ];
  return (
    <div className="fg-bin-strip card px-2 py-1.5 grid grid-cols-5 gap-2 items-center shrink-0">
      {stats.map((s) => (
        <div key={s.k} className="text-center min-w-0">
          <div className={`text-base sm:text-lg font-extrabold leading-none ${s.color}`}>{num(b?.[s.k])}</div>
          <div className="text-[8px] sm:text-[9px] text-gray-400 mt-0.5 truncate" title={s.label}>{s.label}</div>
        </div>
      ))}
    </div>
  );
}

// Tabel Material Projection (kolom sama dengan tab app-fg), baris rapat.
function MaterialProjectionTable({ materials, cc }) {
  const badge = (status) => {
    const cls = status === 'Covered' ? 'bg-green-500/15 text-green-400'
      : status === 'Partial' ? 'bg-yellow-500/15 text-yellow-400'
        : 'bg-red-500/15 text-red-400';
    return <span className={`px-1.5 py-px rounded text-[9px] font-bold ${cls}`}>{status || '—'}</span>;
  };
  return (
    <div className="fg-table-card card px-2 py-1 flex flex-col overflow-hidden min-h-0">
      <div className="flex items-center gap-2 mb-0.5 shrink-0">
        <span className="text-[11px] font-semibold">Material Projection</span>
        <span className="text-[9px] text-gray-400">Need dari pending sales order · stock &amp; coverage real-time{(materials || []).length > 6 ? ` · showing 6 of ${(materials || []).length} materials (need terbesar)` : ''}</span>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        <table className="w-full text-[10px] leading-tight">
          <thead>
            <tr className="text-gray-400 text-left">
              <th className="font-medium py-px">Mat Code</th>
              <th className="font-medium py-px">Material</th>
              <th className="font-medium py-px text-right">Need (base)</th>
              <th className="font-medium py-px text-right">Stock (base)</th>
              <th className="font-medium py-px text-right">Covered</th>
              <th className="font-medium py-px text-right">Shortfall</th>
              <th className="font-medium py-px text-right">Coverage</th>
              <th className="font-medium py-px text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {(materials || []).slice(0, 6).map((m) => (
              <tr key={m.matCode} className="border-t border-white/5">
                <td className="py-px"><code className="text-[10px]">{m.matCode}</code></td>
                <td className="py-px font-semibold truncate max-w-[220px]" title={m.matName}>{m.matName}</td>
                <td className="py-px text-right">{num(m.need)} {m.baseUnit}</td>
                <td className="py-px text-right"><b>{num(m.stock)}</b> {m.baseUnit}</td>
                <td className="py-px text-right text-green-400">{num(m.covered)} {m.baseUnit}</td>
                <td className="py-px text-right" style={{ color: m.shortfall > 0 ? cc.redText : undefined }}><b>{num(m.shortfall)}</b> {m.baseUnit}</td>
                <td className="py-px text-right"><b style={{ color: m.coverage >= 100 ? cc.greenText : cc.yellowText }}>{m.coverage}%</b></td>
                <td className="py-px text-center">{badge(m.status)}</td>
              </tr>
            ))}
            {!(materials || []).length && (
              <tr><td colSpan={8} className="py-2 text-center text-gray-400">No material demand from pending sales orders.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Halaman 2 board: isi Material Monitor app-fg — 4 chart kebutuhan harian
// material + Bin Flow & Forecast + ringkasan bin + tabel Material Projection.
// Semua angka tampil di chart (LabelList batang + label titik akhir garis).
export function FgChartsPage({ data, loading, updatedAt }) {
  const d = data?.data;
  if (loading || !d) {
    return <div className="h-full card p-4 animate-pulse text-xs text-gray-400">Loading charts…</div>;
  }

  const s = d.materialSummary || {};
  const materials = d.materials || [];
  const theme = useTheme();
  const cc = chartColors(theme);

  return (
    <div className="fg-page flex flex-col gap-1.5">
      <div className="flex items-center gap-2 shrink-0 px-1">
        <span className="text-xs font-semibold">Material Monitor</span>
        <span className="text-[10px] text-gray-400">
          SO <b className="text-white">{num(s.pendingSO)}</b> pending · Need <b className="text-white">{num(s.totalUnits)}</b> · Covered{' '}
          <b className="text-accent-green">{num(s.coveredUnits)}</b> · Short <b className={s.shortMaterials > 0 ? 'text-red-400' : 'text-white'}>{s.shortMaterials}</b>/{s.totalMaterials}
          {' '}· min cover <b style={{ color: s.minCoverage >= 100 ? cc.green : cc.yellow }}>{s.minCoverage}%</b>
        </span>
        <span className="text-[10px] text-gray-400">{updatedAt ? `updated ${updatedAt}` : ''}</span>
        <StatusBadge online={data?.online} />
      </div>

      <div className="fg-grid flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[1.55fr_1fr] gap-1">
        {/* 4 kartu chart harian material (2×2) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 grid-rows-2 gap-1 min-h-0">
          {materials.slice(0, 4).map((m) => (
            <MaterialDailyCard key={m.matCode} m={m} cc={cc} />
          ))}
          {materials.length === 0 && (
            <div className="card p-2 sm:col-span-2 flex items-center justify-center text-[10px] text-gray-400">No material demand from pending sales orders.</div>
          )}
        </div>

        {/* Kanan: forecast bin + ringkasan bin */}
        <div className="flex flex-col gap-1 min-h-0">
          <div className="flex-[3] min-h-0">
            <BinForecastCard d={d.binDaily} cc={cc} />
          </div>
          <div className="flex-none">
            <BinDashStrip b={d.bins} />
          </div>
        </div>
      </div>

      {/* Bawah: tabel Material Projection */}
      <div className="flex-none h-[148px]">
        <MaterialProjectionTable materials={materials} cc={cc} />
      </div>
    </div>
  );
}
