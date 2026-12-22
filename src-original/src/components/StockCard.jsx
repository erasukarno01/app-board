import React from 'react';
import { StatusBadge } from './StatusBadge';
import { MetricTile } from './MetricTile';
import { ProgressBar } from './ProgressBar';
import { ModelTrendChart } from './ModelTrendChart';
import { ChartTabs } from './DeliveryCard';
import { calcCoverage, fmtDDMMM, statusOf, COVER_MIN_DATES, COVER_WARN_DATES } from './CoverageCard';

// Chart In/Out 7 hari dari recentIn/recentOut source (angka tampil).
function WeeklyFlowChart({ recentIn, recentOut }) {
  const rows = mergeWeek(recentIn, recentOut).slice(-7);
  if (rows.length === 0) {
    return <div className="text-xs text-gray-400 text-center py-1">No weekly data</div>;
  }
  const max = Math.max(...rows.map((r) => Math.max(r.inQty, r.outQty)), 1);
  return (
    <div className="w-full flex-1 min-h-0 flex flex-col">
      <div className="text-xs text-gray-300 mb-1 shrink-0">In / Out 7 days (numbers = pcs)</div>
      <div className="flex-1 min-h-[60px] flex items-end gap-1.5 w-full">
        {rows.map((r, i) => (
          <div key={i} className="flex-1 self-stretch flex flex-col items-center gap-0.5 min-w-0 min-h-0">
            <div className="w-full flex-1 min-h-0 flex items-end justify-center gap-[3px]">
              <div className="w-3 rounded-t-sm bg-green-500/80" style={{ height: `${(r.inQty / max) * 100}%`, minHeight: r.inQty > 0 ? '3px' : '0' }} title={`${r.date} IN: ${r.inQty}`} />
              <div className="w-3 rounded-t-sm bg-yellow-500/80" style={{ height: `${(r.outQty / max) * 100}%`, minHeight: r.outQty > 0 ? '3px' : '0' }} title={`${r.date} OUT: ${r.outQty}`} />
            </div>
            <span className="text-[10px] text-gray-400 whitespace-nowrap shrink-0">{fmtDDMMM(r.date)}</span>
          </div>
        ))}
      </div>
      {/* Data table aligned per date */}
      <div className="flex gap-1.5 mt-1 shrink-0">
        {rows.map((r, i) => (
          <div key={`in-${i}`} className="flex-1 text-center text-[7px] font-bold leading-none py-0.5 rounded bg-green-500/15 text-green-400">{r.inQty > 0 ? r.inQty.toLocaleString() : '·'}</div>
        ))}
      </div>
      <div className="flex gap-1.5 shrink-0">
        {rows.map((r, i) => (
          <div key={`out-${i}`} className="flex-1 text-center text-[7px] font-bold leading-none py-0.5 rounded bg-yellow-500/15 text-yellow-400">{r.outQty > 0 ? r.outQty.toLocaleString() : '·'}</div>
        ))}
      </div>
    </div>
  );
}

function mergeWeek(recentIn, recentOut) {
  const map = new Map();
  (recentIn || []).forEach((r) => {
    if (!r) return;
    map.set(r.date, { date: r.date, inQty: r.total || 0, outQty: 0 });
  });
  (recentOut || []).forEach((r) => {
    if (!r) return;
    const cur = map.get(r.date) || { date: r.date, inQty: 0, outQty: 0 };
    cur.outQty = r.total || 0;
    map.set(r.date, cur);
  });
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function StockCard({ data, loading, deliveryData, meta }) {
  const demandByModel = new Map();
  for (const r of deliveryData?.data?.upcomingDemand || []) {
    if (!demandByModel.has(r.model)) demandByModel.set(r.model, []);
    demandByModel.get(r.model).push(r);
  }
  if (loading || !data || !data.data) {
    return (
      <div className="h-full card p-2 animate-pulse">
        <div className="h-4 w-16 bg-tertiary rounded mb-2" />
        <div className="flex gap-2 mb-2">
          <div className="flex-1 bg-tertiary rounded h-8" />
          <div className="flex-1 bg-tertiary rounded h-8" />
        </div>
        <div className="flex-1 bg-tertiary rounded" />
      </div>
    );
  }

  const s = data.data;
  const overview = s.stockOverview || [];
  const maxStock = overview.reduce((sum, item) => sum + (item.max_stock || 0), 0) || 20000;
  const lowCount = overview.filter((item) => (item.current_pcs ?? 0) <= (item.min_stock ?? 0)).length;
  const wipProd = (s.wip || []).filter((w) => w.area === 'WIP_PROD').reduce((sum, w) => sum + (w.pcs || 0), 0);
  const wipIbi = (s.wip || []).filter((w) => w.area === 'IBI').reduce((sum, w) => sum + (w.pcs || 0), 0);

  return (
    <div className="h-full card p-2 flex flex-col overflow-hidden">
      {/* Header - persis dashboard source: total pcs/box, today in/out */}
      <div className="flex items-center justify-between mb-1.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded bg-accent-green/20 flex items-center justify-center">
            <svg className="w-3 h-3 text-accent-green" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          </div>
          <span className="text-xs font-semibold">Stock FG</span>
          <span className="text-[11px] text-gray-400">{s.totalModels ?? overview.length} models</span>
          {lowCount > 0 && <span className="text-[11px] font-bold text-red-400">· {lowCount} Low</span>}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-400">WIn <b className="text-accent-green">+{(s.weekInPcs || 0).toLocaleString()}</b></span>
          <span className="text-[11px] text-gray-400">WOut <b className="text-accent-yellow">-{(s.weekOutPcs || 0).toLocaleString()}</b></span>
          <span className="text-[11px] text-gray-400"><span className="inline-block w-2 h-2 rounded-sm bg-green-500/80 mr-0.5" />IN <span className="inline-block w-2 h-2 rounded-sm bg-yellow-500/80 mr-0.5 ml-1" />OUT</span>
          <StatusBadge online={data.online} />
        </div>
      </div>

      {/* Metrics Row - sama dengan stat cards source */}
      <div className="flex items-center gap-1 mb-1.5 shrink-0">
        <MetricTile value={s.totalPcs} label="Total Pcs" color="green" />
        <MetricTile value={s.totalBox} label="Boxes" color="blue" />
        <MetricTile value={s.todayInPcs} label="In Today" color="green" />
        <MetricTile value={s.todayOutPcs} label="Out Today" color="yellow" />
      </div>

      {/* Saldo semua area: FG + WIP Produksi + IBI */}
      {(wipProd > 0 || wipIbi > 0) && (
        <div className="flex items-center gap-1 mb-1.5 shrink-0">
          <MetricTile value={wipProd} label="WIP Prod" color="yellow" />
          <MetricTile value={wipIbi} label="IBI Area" color="blue" />
        </div>
      )}

      {/* Progress */}
      <div className="mb-1.5 shrink-0">
        <ProgressBar
          value={s.totalPcs}
          max={maxStock}
          label={`${(s.totalPcs || 0).toLocaleString()} / ${maxStock.toLocaleString()} pcs`}
          showLabel={true}
          color={s.totalPcs > maxStock * 0.5 ? 'green' : s.totalPcs > maxStock * 0.25 ? 'yellow' : 'red'}
        />
      </div>

      {/* Stock per Model - tabel statis, tampil semua */}
      <div className="flex-none flex flex-col">
        <div className="text-xs text-gray-300 mb-1 shrink-0">Stock per Model</div>
        <div className="flex-none">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-tertiary">
                <tr className="text-gray-400 text-left">
                  <th className="py-1 pr-2 font-medium">Model</th>
                  <th className="py-1 pr-2 font-medium">Part Name</th>
                  <th className="py-1 pr-2 font-medium text-right">Box</th>
                  <th className="py-1 pr-2 font-medium text-right">Pcs</th>
                  <th className="py-1 pr-2 font-medium text-right">Cover</th>
                  <th className="py-1 font-medium text-right">Status</th>
                </tr>
            </thead>
            <tbody>
              {overview.slice(0, 8).map((item, idx) => {
                const low = (item.current_pcs ?? 0) <= (item.min_stock ?? 0);
                const okDays = meta?.coverage?.okDays ?? COVER_MIN_DATES;
                const warnDays = meta?.coverage?.warnDays ?? COVER_WARN_DATES;
                const cov = calcCoverage(item.current_pcs || 0, demandByModel.get(item.model) || []);
                const st = statusOf(cov, okDays, warnDays);
                const coverLabel = cov.totalDemand === 0 ? '-' : `${cov.coveredDates}/${cov.totalDates} days`;
                const coverTitle = cov.totalDemand === 0 ? 'No remaining demand' : `Covered thru ${fmtDDMMM(cov.coveredUntil)}${cov.stockOutDate ? ` · out ${fmtDDMMM(cov.stockOutDate)}` : ' (all covered)'}`;
                const coverColor = st.color === 'green' ? 'text-green-400' : st.color === 'yellow' ? 'text-yellow-400' : 'text-red-400';
                return (
                  <tr key={idx} className="border-t border-white/5">
                    <td className="py-1 pr-2">
                      <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: item.color || '#3b82f6' }} />
                      <b className="text-white text-xs">{item.model}</b>
                    </td>
                    <td className="py-0.5 pr-2 text-gray-400 truncate max-w-[140px] text-[11px]">{item.part_name || ''}</td>
                    <td className="py-0.5 pr-2 text-right text-gray-300 text-[11px]">{(item.current_box ?? 0).toLocaleString()}</td>
                    <td className="py-0.5 pr-2 text-right text-white font-bold text-xs">
                      {(item.current_pcs ?? 0).toLocaleString()}
                      {low && <span className="ml-1 text-[8px] font-bold px-1 py-0.5 rounded bg-red-500/20 text-red-400 align-middle">Low</span>}
                    </td>
                    <td className={`py-0.5 pr-2 text-right font-bold text-xs ${cov.totalDemand === 0 ? 'text-gray-400' : coverColor}`} title={coverTitle}>{coverLabel}</td>
                    <td className={`py-1 text-right text-[11px] font-bold ${coverColor}`}>{st.text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {overview.length === 0 && (
            <div className="text-gray-400 text-xs text-center py-2">No data</div>
          )}
        </div>
      </div>

      {/* Chart tabs: Flow | Trend - satu tampil agar rapi, tak bertumpuk */}
      <div className="flex-1 min-h-0 pt-1 mt-1 border-t border-white/5 flex flex-col">
        <ChartTabs
          tabs={[
            { id: 'flow', label: '7-day Flow' },
            { id: 'trend', label: 'Trend -3d/+3d' },
          ]}
          render={(active) => active === 'trend' ? (
            <ModelTrendChart
              title="IN/OUT Trend -3d to +3d per Model"
              rows={(s.modelDaily || []).map((r) => ({ date: r.date, model: r.model, a: r.inQty, b: r.outQty }))}
              labelA="IN"
              labelB="OUT"
              fluid
            />
          ) : (
            <WeeklyFlowChart recentIn={s.recentIn} recentOut={s.recentOut} />
          )}
        />
      </div>

    </div>
  );
}
