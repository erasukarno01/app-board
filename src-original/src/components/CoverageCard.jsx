import React from 'react';
import { StatusBadge } from './StatusBadge';
import { ChartTabs } from './DeliveryCard';
import { useTheme } from '../hooks/useTheme';
import { chartColors } from '../theme';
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

function daysFromToday(dateStr) {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const d = new Date(dateStr + 'T00:00:00');
  return Math.round((d - t) / 86400000);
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

// Chart deplesi: demand per tanggal (bar) + akumulasi (garis)
// + garis stok (merah dashed). Titik potong = tanggal stok habis.
function CoverageChart({ model, stock, demandRows, stockOutDate, coveredUntil }) {
  const cc = chartColors(useTheme());
  const todayStr = todayLocal();
  const todayLabel = fmtDDMMM(todayStr);
  const sorted = [...(demandRows || [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!sorted.some((r) => r.date === todayStr)) {
    sorted.push({ date: todayStr, remaining: 0 });
    sorted.sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  const rows = sorted;
  if (rows.length === 0) {
    return <div className="text-xs text-gray-400 text-center py-2">No demand data</div>;
  }
  let cum = 0;
  const data = rows.map((r) => {
    cum += r.remaining || 0;
    return { date: r.date, label: fmtDDMMM(r.date), need: r.remaining || 0, cum };
  });

  return (
    <div className="w-full flex-1 min-h-0 h-full flex flex-col">
      <div className="text-xs text-gray-300 mb-1 shrink-0">
        Depletion {model} — stock <b className="text-white">{stock.toLocaleString()}</b>
        {stockOutDate && <> · out <b className="text-red-400">{fmtDDMMM(stockOutDate)}</b></>}
      </div>
      {stock === 0 && (
        <div className="text-[11px] font-bold text-red-400 mb-1 shrink-0">Stock 0 — stock line sits on the baseline, no demand covered</div>
      )}
      <div className="flex-1 min-h-[220px] md:min-h-0 basis-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 14, right: 8, bottom: 8, left: -14 }}>
          <CartesianGrid stroke={cc.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: cc.label, fontSize: 8, angle: -90, textAnchor: 'end', dy: 6 }} axisLine={false} tickLine={false} interval={0} height={40} />
          <YAxis yAxisId="need" tick={false} axisLine={false} tickLine={false} width={8} domain={[0, (dataMax) => Math.max(dataMax * 1.2, 10)]} />
          <YAxis yAxisId="cum" orientation="right" tick={false} axisLine={false} tickLine={false} width={8} domain={[0, (dataMax) => Math.max(dataMax * 1.2, stock * 1.1, 10)]} />
          <Tooltip
            contentStyle={{ backgroundColor: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 11 }}
            labelStyle={{ color: cc.tooltipText }}
            itemStyle={{ color: cc.tooltipText }}
            formatter={(value, name) => [Number(value).toLocaleString(), name]}
          />
          <Bar yAxisId="need" dataKey="need" name="Need" fill={cc.yellow} radius={[3, 3, 0, 0]} maxBarSize={22}>
            <LabelList dataKey="need" position="bottom" style={{ fill: '#0f1728', fontSize: 8, fontWeight: 'bold' }} formatter={(v) => (v ? Number(v).toLocaleString() : '')} />
            {data.map((entry, idx) => {
              const isCovered = coveredUntil && entry.date <= coveredUntil;
              const isToday = entry.date === todayLocal();
              const fill = isCovered ? cc.green : cc.yellow;
              return <Cell key={idx} fill={fill} stroke={isToday ? cc.label : undefined} strokeWidth={isToday ? 1.5 : 0} />;
            })}
          </Bar>
          <Line yAxisId="cum" type="monotone" dataKey="cum" name="Cumulative" stroke={cc.blue} strokeWidth={2.5} dot={{ r: 2, fill: cc.blue }}>
            <LabelList dataKey="cum" position="top" style={{ fill: cc.label, fontSize: 8, fontWeight: 'bold' }} formatter={(v) => Number(v).toLocaleString()} />
          </Line>
          <ReferenceLine yAxisId="cum" y={Math.max(stock, 0.5)} stroke={cc.red} strokeDasharray="6 3" strokeWidth={2.5} label={{ value: `stock ${stock.toLocaleString()}`, fill: cc.redText, fontSize: 11, fontWeight: 'bold', position: 'insideTopRight' }} />
        </ComposedChart>
      </ResponsiveContainer>
      </div>
      <div className="flex gap-3 text-[11px] text-gray-400 mt-0.5 shrink-0 flex-wrap">
        <span><span className="inline-block w-2 h-2 rounded-sm bg-green-500 mr-1" />Covered</span>
        <span><span className="inline-block w-2 h-2 rounded-sm bg-yellow-500 mr-1" />Uncovered</span>
        <span><span className="inline-block w-2 h-2 rounded-sm bg-yellow-500 border border-white mr-1" />Today</span>
        <span><span className="inline-block w-4 h-[3px] rounded bg-blue-500 mr-1" />Cumulative</span>
        <span><span className="inline-block w-4 border-t-2 border-dashed border-red-500 mr-1" />Stock</span>
      </div>
    </div>
  );
}

// Kartu Coverage: stok saat ini bisa cover delivery s/d tanggal berapa.
// Demand = sisa plan (plan - actual), hanya SO belum COMPLETED, dari hari ini.
export function CoverageCard({ stockData, deliveryData, loading, meta }) {
  if (loading || !stockData?.data || !deliveryData?.data) {
    return (
      <div className="h-full card p-2 animate-pulse">
        <div className="h-4 w-24 bg-tertiary rounded mb-2" />
        <div className="flex-1 bg-tertiary rounded" />
      </div>
    );
  }

  const overview = stockData.data.stockOverview || [];
  const demand = deliveryData.data.upcomingDemand || [];
  const demandByModel = new Map();
  for (const r of demand) {
    if (!demandByModel.has(r.model)) demandByModel.set(r.model, []);
    demandByModel.get(r.model).push(r);
  }

  const okDays = meta?.coverage?.okDays ?? COVER_MIN_DATES;
  const warnDays = meta?.coverage?.warnDays ?? COVER_WARN_DATES;
  const perModel = overview.map((item) => {
    const cov = calcCoverage(item.current_pcs || 0, demandByModel.get(item.model) || []);
    return { model: item.model, color: item.color, stock: item.current_pcs || 0, ...cov, status: statusOf(cov, okDays, warnDays) };
  });

  // Bottleneck = tanggal habis tercepat di antara model yang ada demand-nya.
  const withOut = perModel.filter((m) => m.stockOutDate);
  withOut.sort((a, b) => (a.stockOutDate < b.stockOutDate ? -1 : 1));
  const bottleneck = withOut[0] || null;
  const online = stockData.online && deliveryData.online;

  return (
    <div className="h-full min-h-0 card p-2 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between mb-1.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded bg-accent-yellow/20 flex items-center justify-center">
            <svg className="w-3 h-3 text-accent-yellow" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <span className="text-sm font-semibold">Coverage</span>
        </div>
        <StatusBadge online={online} />
      </div>

      {/* Tabel per model - compact mengikuti isi */}
      <div className="flex-none">
        <table className="w-full text-xs border-collapse">
          <thead className="sticky top-0 bg-tertiary">
            <tr className="text-gray-400 text-left">
              <th className="py-1 pr-2 font-medium">Model</th>
              <th className="py-1 pr-2 font-medium text-right">Stock</th>
              <th className="py-1 pr-2 font-medium text-right">Remaining Demand</th>
              <th className="py-1 pr-2 font-medium text-right">Covered thru</th>
              <th className="py-1 font-medium text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {perModel.map((m, i) => (
              <tr key={i} className="border-t border-white/5">
                <td className="py-1 pr-2">
                  <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: m.color || '#3b82f6' }} />
                  <b className="text-white text-sm">{m.model}</b>
                </td>
                <td className="py-1 pr-2 text-right text-gray-300">{m.stock.toLocaleString()}</td>
                <td className="py-1 pr-2 text-right text-gray-300">{m.totalDemand.toLocaleString()}</td>
                <td className="py-1 pr-2 text-right text-white font-bold">{m.coveredUntil ? fmtDDMMM(m.coveredUntil) : (m.totalDemand === 0 ? '-' : 'today')}</td>
                <td className={`py-1 text-right font-bold text-[11px] ${m.status.color === 'green' ? 'text-green-400' : m.status.color === 'yellow' ? 'text-yellow-400' : 'text-red-400'}`}>{m.status.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {perModel.length === 0 && <div className="text-gray-400 text-xs text-center py-2">No data</div>}
      </div>

      {/* Chart deplesi di bawah tabel - default demand terbesar + tab per model */}
      <div className="flex-1 min-h-0 pt-1.5 mt-1.5 border-t border-white/5 flex flex-col">
        {(() => {
          const withDemand = perModel
            .filter((m) => m.totalDemand > 0)
            .sort((a, b) => b.totalDemand - a.totalDemand);
          if (withDemand.length === 0) {
            return <div className="text-xs text-gray-400 text-center py-2">No demand data</div>;
          }
          const defaultModel = withDemand[0];
          const tabs = withDemand.map((m) => ({ id: m.model, label: m.model }));
          const byName = new Map(withDemand.map((m) => [m.model, m]));
          return (
            <div className="flex-1 min-h-0 flex flex-col">
              {bottleneck && bottleneck.model !== defaultModel.model && (
                <div className="text-[11px] text-gray-400 mb-1 shrink-0">
                  Bottleneck <b className="text-red-400">{bottleneck.model}</b> out {bottleneck.stockOutDate ? fmtDDMMM(bottleneck.stockOutDate) : '-'} · chart default {defaultModel.model} (demand terbesar)
                </div>
              )}
              <ChartTabs
                key={defaultModel.model}
                tabs={tabs}
                render={(active) => {
                  const chartModel = byName.get(active) || defaultModel;
                  return (
                    <CoverageChart
                      model={chartModel.model}
                      stock={chartModel.stock}
                      demandRows={(demandByModel.get(chartModel.model) || [])}
                      stockOutDate={chartModel.stockOutDate}
                      coveredUntil={chartModel.coveredUntil}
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
