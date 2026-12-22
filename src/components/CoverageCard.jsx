import React from 'react';
import { StatusBadge, Pill } from './StatusBadge';
import { MetricTile } from './MetricTile';
import { ProgressBar } from './ProgressBar';
import { ChartTabs } from './DeliveryCard';
import { useBoardRowSlideshow, SlideDots } from '../hooks/useRowSlideshow.jsx';
import { useTheme } from '../hooks/useTheme';
import { chartColors, modelColorMapFor } from '../theme';
import { fmtK } from '../format';
import { ModelValueTable } from './ModelValueTable';
import { AxisDateTick } from './AxisDateTick';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer, LabelList, Cell,
} from 'recharts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function todayLocal(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fmtDDMMM(dateStr) {
  if (!dateStr || dateStr.length < 10) return dateStr || '-';
  const dd = dateStr.slice(8, 10);
  const m = parseInt(dateStr.slice(5, 7), 10);
  return `${dd} ${MONTHS[m - 1] || ''}`.trim();
}

// Standar: stok minimal harus cover 5 tanggal delivery (tunable via meta.coverage).
export const COVER_MIN_DATES = 5;
export const COVER_WARN_DATES = 3;

// Hitung coverage per model: stok vs akumulasi sisa demand (belum completed).
export function calcCoverage(stockPcs, demandRows) {
  const rows = [...(demandRows || [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  const todayStr = todayLocal();
  let cum = 0;
  let coveredUntil = null;
  let stockOutDate = null;
  let totalDemand = 0;
  let coveredDates = 0;
  for (const r of rows) {
    const need = r.remaining || 0;
    totalDemand += need;
    cum += need;
    if (cum <= stockPcs) {
      coveredUntil = r.date;
      // Standar: hanya tanggal hari ini ke depan yang dihitung.
      if (r.date >= todayStr) coveredDates += 1;
    } else if (!stockOutDate) {
      stockOutDate = r.date;
    }
  }
  return { coveredUntil, stockOutDate, totalDemand, totalDates: rows.filter((r) => r.date >= todayStr).length, coveredDates, rows };
}

export function statusOf(cov, okDays = COVER_MIN_DATES, warnDays = COVER_WARN_DATES) {
  if (cov.totalDemand === 0) return { color: 'green', text: 'Safe' };
  if (!cov.stockOutDate) return { color: 'green', text: `Cover ${cov.coveredDates} days` };
  if (cov.coveredDates >= okDays) return { color: 'green', text: `Cover ${cov.coveredDates} days` };
  if (cov.coveredDates >= warnDays) return { color: 'yellow', text: `Cover ${cov.coveredDates} days` };
  return { color: 'red', text: `Cover ${cov.coveredDates} days` };
}

// Chart deplesi total: batang kebutuhan per tanggal DITUMPUK per model
// (solid = tertutup stok, light = belum tertutup), garis kumulatif
// total, dan garis stok total model yang punya demand.
function TotalTooltip({ active, payload, models, colors, cc }) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0].payload;
  return (
    <div style={{ background: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 11, padding: '4px 6px', color: cc.tooltipText, minWidth: 140 }}>
      <div style={{ color: cc.label, fontWeight: 700, marginBottom: 2 }}>{row.date}</div>
      {models.map((m) => {
        const v = Number(row[`need__${m.model}`]) || 0;
        if (v <= 0) return null;
        const covered = m.coveredUntil && row.date <= m.coveredUntil;
        return (
          <div key={m.model} className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-sm shrink-0" style={{ background: colors[m.model] || '#3b82f6', opacity: covered ? 1 : 0.3 }} />
            <span>{m.model}</span>
            <b className="ml-auto pl-2">{v.toLocaleString()}</b>
          </div>
        );
      })}
    </div>
  );
}

function CoverageTotalChart({ perModel, demand, demandByModel, colors }) {
  const theme = useTheme();
  const cc = chartColors(theme);
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const todayStr = todayLocal();
  const withDemand = perModel.filter((m) => m.totalDemand > 0);
  if (withDemand.length === 0) {
    return <div className="text-[11px] text-gray-400 text-center py-2">No demand data</div>;
  }
  const dates = [...new Set([...demand.map((r) => r.date), todayStr])].filter(Boolean).sort();
  const modelMaps = new Map(withDemand.map((m) => {
    const dm = new Map();
    for (const r of demandByModel.get(m.model) || []) {
      dm.set(r.date, (dm.get(r.date) || 0) + (Number(r.remaining) || 0));
    }
    return [m.model, dm];
  }));
  let cum = 0;
  const data = dates.map((date) => {
    const row = { date, label: fmtDDMMM(date) };
    let needToday = 0;
    for (const m of withDemand) {
      const v = modelMaps.get(m.model).get(date) || 0;
      row[`need__${m.model}`] = v;
      needToday += v;
    }
    cum += needToday;
    row.cum = cum;
    row.totalNeed = needToday;
    return row;
  });

  return (
    <div className="w-full flex-1 min-h-0 h-full flex flex-col">
      <div className="flex-1 min-h-[220px] md:min-h-0 basis-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 8, bottom: 4, left: 0 }}>
            {/* Pola garis untuk kebutuhan yang belum tertutup stok (bukan hanya warna). */}
            <defs>
              {withDemand.map((m, i) => {
                const col = colors[m.model] || '#3b82f6';
                return (
                  <pattern key={`cp-${m.model}`} id={`${uid}-cov-${i}`} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
                    <rect width="5" height="5" fill={col} fillOpacity={0.2} />
                    <line x1="0" y1="0" x2="0" y2="5" stroke={col} strokeWidth="1.6" />
                  </pattern>
                );
              })}
            </defs>
            <CartesianGrid stroke={cc.grid} vertical={false} />
            <XAxis
              dataKey="label"
              tick={(props) => <AxisDateTick {...props} count={data.length} fill={cc.tick} />}
              axisLine={false}
              tickLine={false}
              interval={0}
              height={18}
            />
            <YAxis yAxisId="need" tick={{ fill: cc.tick, fontSize: 8 }} tickFormatter={fmtK} axisLine={false} tickLine={false} width={48} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.08)' }}
              content={<TotalTooltip models={withDemand} colors={colors} cc={cc} />}
            />
            {withDemand.map((m, idx) => (
              <Bar key={m.model} yAxisId="need" stackId="need" dataKey={`need__${m.model}`} name={m.model} fill={colors[m.model] || '#3b82f6'} maxBarSize={26} isAnimationActive={false}>
                {data.map((entry, idx2) => {
                  const covered = m.coveredUntil && entry.date <= m.coveredUntil;
                  return <Cell key={idx2} fill={covered ? (colors[m.model] || '#3b82f6') : `url(#${uid}-cov-${idx})`} />;
                })}
                {idx === withDemand.length - 1 && (
                  <LabelList dataKey="totalNeed" position="top" style={{ fill: cc.greenText, fontSize: 9, fontWeight: 'bold' }} formatter={(v) => (Number(v) > 0 ? fmtK(v) : '')} />
                )}
              </Bar>
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ModelValueTable
        rows={[
          ...withDemand.map((m) => ({
            key: m.model,
            label: m.model,
            color: colors[m.model],
            values: data.map((row) => ({ solid: row[`need__${m.model}`] })),
          })),
          { key: '__cum__', label: 'Total', color: cc.blue, values: data.map((row) => ({ solid: row.cum })) },
        ]}
        mode="single"
        lead={48}
        trail={16}
      />
      <div className="flex gap-3 text-[10px] text-gray-400 mt-0.5 shrink-0 flex-wrap">
        <span><span className="inline-block w-2 h-2 rounded-sm bg-gray-400 mr-1" />solid = covered</span>
        <span><span className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: 'repeating-linear-gradient(45deg, #9ca3af 0 1px, transparent 1px 3px)', border: '1px solid #9ca3af' }} />garis = uncovered</span>
      </div>
    </div>
  );
}

// Chart deplesi: demand per tanggal (bar) + akumulasi (garis)
// + garis stok (merah dashed). Titik potong = tanggal stok habis.
function CoverageChart({ model, stock, demandRows, stockOutDate, coveredUntil, color }) {
  const cc = chartColors(useTheme());
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const todayStr = todayLocal();
  const todayLabel = fmtDDMMM(todayStr);
  const sorted = [...(demandRows || [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!sorted.some((r) => r.date === todayStr)) {
    sorted.push({ date: todayStr, remaining: 0 });
    sorted.sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  const rows = sorted;
  if (rows.length === 0) {
    return <div className="text-[11px] text-gray-400 text-center py-2">No demand data</div>;
  }
  let cum = 0;
  const data = rows.map((r) => {
    cum += r.remaining || 0;
    return { date: r.date, label: fmtDDMMM(r.date), need: r.remaining || 0, cum };
  });

  return (
    <div className="w-full flex-1 min-h-0 h-full flex flex-col">
      {stock === 0 && (
        <div className="text-[11px] font-bold text-red-400 mb-1 shrink-0">Stock 0 — stock line sits on the baseline, no demand covered</div>
      )}
      <div className="flex-1 min-h-[220px] md:min-h-0 basis-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 14, right: 8, bottom: 4, left: 0 }}>
          <defs>
            <pattern id={`${uid}-uncov`} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
              <rect width="5" height="5" fill={cc.yellow} fillOpacity={0.2} />
              <line x1="0" y1="0" x2="0" y2="5" stroke={cc.yellow} strokeWidth="1.6" />
            </pattern>
          </defs>
          <CartesianGrid stroke={cc.grid} vertical={false} />
          <XAxis
            dataKey="label"
            tick={(props) => <AxisDateTick {...props} count={data.length} fill={cc.tick} />}
            axisLine={false}
            tickLine={false}
            interval={0}
            height={18}
          />
          <YAxis yAxisId="need" tick={{ fill: cc.tick, fontSize: 8 }} tickFormatter={fmtK} axisLine={false} tickLine={false} width={48} allowDecimals={false} />
          <YAxis yAxisId="cum" orientation="right" tick={false} axisLine={false} tickLine={false} width={8} domain={[0, (dataMax) => Math.max(dataMax * 1.2, stock * 1.1, 10)]} />
          <Tooltip
            contentStyle={{ backgroundColor: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 11 }}
            labelStyle={{ color: cc.tooltipText }}
            itemStyle={{ color: cc.tooltipText }}
            formatter={(value, name) => [Number(value).toLocaleString(), name]}
          />
          <Bar yAxisId="need" dataKey="need" name="Need" fill={cc.yellow} radius={[3, 3, 0, 0]} maxBarSize={22}>
            {data.map((entry, idx) => {
              const isCovered = coveredUntil && entry.date <= coveredUntil;
              const isToday = entry.date === todayLocal();
              const fill = isCovered ? cc.green : `url(#${uid}-uncov)`;
              return <Cell key={idx} fill={fill} stroke={isToday ? cc.label : undefined} strokeWidth={isToday ? 1.5 : 0} />;
            })}
            <LabelList dataKey="need" position="top" style={{ fill: cc.label, fontSize: 9, fontWeight: 'bold' }} formatter={(v) => (Number(v) > 0 ? Number(v).toLocaleString() : '')} />
          </Bar>
          <Line yAxisId="cum" type="monotone" dataKey="cum" name="Cumulative" stroke={cc.blue} strokeWidth={2.5} dot={{ r: 2, fill: cc.blue }} />
          <ReferenceLine yAxisId="cum" y={Math.max(stock, 0.5)} stroke={cc.red} strokeDasharray="6 3" strokeWidth={2.5} label={{ value: `stock ${stock.toLocaleString()}`, fill: cc.redText, fontSize: 11, fontWeight: 'bold', position: 'insideTopRight' }} />
        </ComposedChart>
      </ResponsiveContainer>
      </div>
      <ModelValueTable
        rows={[
          { key: model, label: model, color: color || cc.yellow, values: data.map((row) => ({ solid: row.need })) },
          { key: '__cum__', label: 'Cum', color: cc.blue, values: data.map((row) => ({ solid: row.cum })) },
        ]}
        mode="single"
        lead={48}
        trail={16}
      />
      <div className="flex gap-3 text-[10px] text-gray-400 mt-0.5 shrink-0 flex-wrap">
        <span><span className="inline-block w-2 h-2 rounded-sm bg-green-500 mr-1" />Covered (solid)</span>
        <span><span className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: 'repeating-linear-gradient(45deg, #eab308 0 1px, transparent 1px 3px)', border: '1px solid #eab308' }} />Uncovered (garis)</span>
        <span><span className="inline-block w-2 h-2 rounded-sm bg-yellow-500 border border-white mr-1" />Today</span>
        <span><span className="inline-block w-4 border-t-2 border-dashed border-red-500 mr-1" />Stock</span>
      </div>
    </div>
  );
}

// Kartu Coverage: stok saat ini bisa cover delivery s/d tanggal berapa.
// Demand = sisa plan (plan - actual), hanya SO belum COMPLETED, dari hari ini.
export function CoverageCard({ stockData, deliveryData, loading, meta }) {
  const okDays = meta?.coverage?.okDays ?? COVER_MIN_DATES;
  const warnDays = meta?.coverage?.warnDays ?? COVER_WARN_DATES;
  const overview = stockData?.data?.stockOverview || [];
  const demand = deliveryData?.data?.upcomingDemand || [];
  const demandByModel = new Map();
  for (const r of demand) {
    if (!demandByModel.has(r.model)) demandByModel.set(r.model, []);
    demandByModel.get(r.model).push(r);
  }
  // Baris tabel = model dengan stok > 0 ATAU masih punya demand (model stok 0
  // ber-demand justru paling kritis). Jumlahnya dipakai slide show.
  const demandPcsByModel = new Map();
  for (const r of demand) demandPcsByModel.set(r.model, (demandPcsByModel.get(r.model) || 0) + (Number(r.remaining) || 0));
  const tableRowCount = overview.filter((o) => (Number(o.current_pcs) || 0) > 0 || (demandPcsByModel.get(o.model) || 0) > 0).length
    + [...demandPcsByModel.keys()].filter((k) => !overview.some((o) => o.model === k)).length;
  const slide = useBoardRowSlideshow(tableRowCount);

  if (loading) {
    return (
      <div className="h-full card p-2 animate-pulse">
        <div className="h-4 w-24 bg-tertiary rounded mb-2" />
        <div className="flex-1 bg-tertiary rounded" />
      </div>
    );
  }
  if (!stockData?.data || !deliveryData?.data) {
    const missing = [!stockData?.data ? 'Stock FG' : null, !deliveryData?.data ? 'Delivery' : null].filter(Boolean).join(' · ');
    return (
      <div className="h-full min-h-0 card p-2 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-1 mb-1 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded bg-accent-yellow/20 flex items-center justify-center shrink-0">
              <svg className="w-3 h-3 text-accent-yellow" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <span className="text-xs font-semibold whitespace-nowrap">Coverage</span>
          </div>
          <StatusBadge online={false} />
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-1">
          <p className="text-sm font-bold text-white">Coverage data unavailable</p>
          <p className="text-[11px] text-gray-400">{missing} offline</p>
        </div>
      </div>
    );
  }

  // Sertakan model yang ada demand-nya walau belum ada di master stok.
  const overviewByModel = new Map(overview.map((o) => [o.model, o]));
  for (const model of demandByModel.keys()) {
    if (!overviewByModel.has(model)) overviewByModel.set(model, { model, current_pcs: 0, color: '#64748b' });
  }
  // Warna standar per model (konsisten dengan Stock & Delivery): master
  // app-incl didahulukan, model demand-only ditambahkan setelahnya.
  const colorOf = modelColorMapFor(overview.map((o) => o.model), [...demandByModel.keys()]);
  const perModel = [...overviewByModel.values()].map((item) => {
    const cov = calcCoverage(item.current_pcs || 0, demandByModel.get(item.model) || []);
    return { model: item.model, color: colorOf.get(item.model) || item.color, stock: item.current_pcs || 0, ...cov, status: statusOf(cov, okDays, warnDays) };
  });
  const tableRows = perModel.filter((m) => m.stock > 0 || m.totalDemand > 0);
  const shownModels = tableRows.slice(slide.start, slide.start + slide.rowsPerSlide);

  // Metrik ringkas untuk baris kedua (sama seperti kartu Stock/Delivery).
  const totalStockAll = perModel.reduce((sum, m) => sum + m.stock, 0);
  const totalDemandAll = perModel.reduce((sum, m) => sum + m.totalDemand, 0);
  const coveredPcs = perModel.reduce((sum, m) => sum + Math.min(m.stock, m.totalDemand), 0);
  const shortPcs = Math.max(0, totalDemandAll - coveredPcs);
  const demandModels = perModel.filter((m) => m.totalDemand > 0);
  // Tanpa demand: standar minimum dianggap terpenuhi (jangan merah padahal Safe).
  const minCoverDays = demandModels.length ? Math.min(...demandModels.map((m) => m.coveredDates)) : okDays;
  const coverTone = minCoverDays >= okDays ? 'green' : minCoverDays >= warnDays ? 'yellow' : 'red';

  // Bottleneck = tanggal habis tercepat di antara model yang ada demand-nya.
  const withOut = perModel.filter((m) => m.stockOutDate);
  withOut.sort((a, b) => (a.stockOutDate < b.stockOutDate ? -1 : 1));
  const bottleneck = withOut[0] || null;
  const online = stockData.online && deliveryData.online;

  return (
    <div className="h-full min-h-0 card p-2 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-1 mb-1 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded bg-accent-yellow/20 flex items-center justify-center shrink-0">
            <svg className="w-3 h-3 text-accent-yellow" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <span className="text-xs font-semibold whitespace-nowrap">Coverage</span>
          <span className="text-[11px] text-gray-400 truncate">
            {perModel.length} models{bottleneck ? ` · ${bottleneck.model} out ${fmtDDMMM(bottleneck.stockOutDate)}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge online={online} />
        </div>
      </div>

      {/* Metrics Row - sama seperti kartu Stock/Delivery */}
      <div className="flex items-center gap-1 mb-1 shrink-0">
        <MetricTile value={totalStockAll} label="Stock" color="green" />
        <MetricTile value={totalDemandAll} label="Demand" color="yellow" />
        <MetricTile value={minCoverDays} suffix="d" label="Min Cover" color={coverTone} />
        <MetricTile value={shortPcs} label="Short" color="red" />
      </div>

      {/* Progress */}
      <div className="mb-1 shrink-0">
        <ProgressBar
          value={coveredPcs}
          max={totalDemandAll || 1}
          label={`${coveredPcs.toLocaleString()} / ${totalDemandAll.toLocaleString()} pcs covered`}
          showLabel={true}
          color={totalDemandAll === 0 || coveredPcs >= totalDemandAll ? 'green' : coveredPcs >= totalDemandAll * 0.5 ? 'yellow' : 'red'}
        />
      </div>

      {/* Tabel per model - compact mengikuti isi */}
      <div className="flex-none flex flex-col min-w-0">
        <div className="flex items-center justify-between gap-2 mb-0.5 shrink-0">
          <span className="text-[11px] text-gray-300 truncate">Coverage per Model</span>
          <SlideDots slide={slide} />
        </div>
        <div {...slide.pauseProps}>
        <table className="w-full text-xs border-collapse coverage-model-table">
          <thead className="sticky top-0 bg-tertiary">
            <tr className="text-gray-300 text-left">
              <th className="py-0.5 pr-2 font-medium">Model</th>
              <th className="py-0.5 pr-2 font-medium text-right">Stock</th>
              <th className="py-0.5 pr-2 font-medium text-right">Remaining Demand</th>
              <th className="py-0.5 pr-2 font-medium text-right">Covered thru</th>
              <th className="py-0.5 font-medium text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {shownModels.map((m, i) => (
              <tr key={i} className="border-t border-white/5">
                <td className="py-0.5 pr-2">
                  <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: m.color || '#3b82f6' }} />
                  <b className="text-white">{m.model}</b>
                </td>
                <td className="py-0.5 pr-2 text-right text-gray-300">{m.stock.toLocaleString()}</td>
                <td className="py-0.5 pr-2 text-right text-gray-300">{m.totalDemand.toLocaleString()}</td>
                {(() => {
                  // Tanggal covered thru yang sudah lewat jangan terbaca seolah masih cover.
                  const past = m.coveredUntil && m.coveredUntil < todayLocal();
                  return (
                    <td className={`py-0.5 pr-2 text-right font-bold ${past ? 'text-red-400' : 'text-white'}`} title={past ? 'Covered thru is in the past — stock does not cover the next delivery' : undefined}>
                      {m.coveredUntil ? fmtDDMMM(m.coveredUntil) : (m.totalDemand === 0 ? '-' : 'today')}{past ? ' ⚠' : ''}
                    </td>
                  );
                })()}
                <td className="py-0.5 text-right"><Pill tone={m.status.color === 'green' ? 'green' : m.status.color === 'yellow' ? 'yellow' : 'red'}>{m.status.text}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {shownModels.length === 0 && <div className="text-gray-400 text-[11px] text-center py-2">No data</div>}
      </div>

      {/* Chart deplesi di bawah tabel - default Total (stacked per model) + tab per model */}
      <div className="flex-1 min-h-0 pt-1 mt-0.5 border-t border-white/5 flex flex-col">
        {(() => {
          const withDemand = perModel
            .filter((m) => m.totalDemand > 0)
            .sort((a, b) => b.totalDemand - a.totalDemand);
          if (withDemand.length === 0) {
            return <div className="text-[11px] text-gray-400 text-center py-2">No demand data</div>;
          }
          const defaultModel = withDemand[0];
          const tabs = [{ id: '__total__', label: 'Total (model)' }, ...withDemand.map((m) => ({ id: m.model, label: m.model }))];
          const byName = new Map(withDemand.map((m) => [m.model, m]));
          const colors = {};
          for (const m of perModel) colors[m.model] = m.color || '#3b82f6';
          return (
            <div className="flex-1 min-h-0 flex flex-col">
              <ChartTabs
                tabs={tabs}
                renderTitle={(active) => {
                  if (active === '__total__') {
                    return `${withDemand.length} models · stock ${perModel.reduce((s, m) => s + m.stock, 0).toLocaleString()}`;
                  }
                  const m = byName.get(active) || defaultModel;
                  return `stock ${m.stock.toLocaleString()}${m.stockOutDate ? ` · out ${fmtDDMMM(m.stockOutDate)}` : ''}`;
                }}
                render={(active) => {
                  if (active === '__total__') {
                    return (
                      <CoverageTotalChart
                        perModel={perModel}
                        demand={demand}
                        demandByModel={demandByModel}
                        colors={colors}
                      />
                    );
                  }
                  const chartModel = byName.get(active) || defaultModel;
                  return (
                    <CoverageChart
                      model={chartModel.model}
                      stock={chartModel.stock}
                      demandRows={(demandByModel.get(chartModel.model) || [])}
                      stockOutDate={chartModel.stockOutDate}
                      coveredUntil={chartModel.coveredUntil}
                      color={chartModel.color}
                    />
                  );
                }}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
}
