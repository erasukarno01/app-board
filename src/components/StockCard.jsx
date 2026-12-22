import React from 'react';
import { StatusBadge, Pill } from './StatusBadge';
import { MetricTile } from './MetricTile';
import { ProgressBar } from './ProgressBar';
import { calcCoverage, fmtDDMMM, statusOf, COVER_MIN_DATES, COVER_WARN_DATES } from './CoverageCard';
import { ModelStackChart, modelColorMap, lastNDates, todayLocalDate } from './ModelStackChart';
import { useBoardRowSlideshow, SlideDots } from '../hooks/useRowSlideshow.jsx';
import { modelColorMapFor } from '../theme';

// Chart Flow 7 hari: batang bertumpuk per Model (IN solid, OUT light).
function WeeklyFlowChart({ modelDaily, models, colors }) {
  const dates = lastNDates(7, todayLocalDate());
  const rows = (modelDaily || []).map((r) => ({
    date: r.date, model: r.model, solid: r.inQty || 0, light: r.outQty || 0,
  }));
  return (
    <ModelStackChart
      title="7-day Flow per Model (pcs) — IN solid · OUT garis"
      rows={rows}
      models={models}
      colors={colors}
      solidLabel="IN"
      lightLabel="OUT"
      dates={dates}
      tickInterval={0}
      totalLabel="Total"
    />
  );
}

export function StockCard({ data, loading, deliveryData, meta }) {
  // Tabel hanya untuk model dengan stok > 0 (dipakai juga oleh slide show).
  const stockRows = (data?.data?.stockOverview || []).filter((item) => (Number(item.current_pcs) || 0) > 0);
  const slide = useBoardRowSlideshow(stockRows.length);
  const demandByModel = new Map();
  for (const r of deliveryData?.data?.upcomingDemand || []) {
    if (!demandByModel.has(r.model)) demandByModel.set(r.model, []);
    demandByModel.get(r.model).push(r);
  }
  if (loading) {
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
  // Stock bersumber hanya dari app-incl: tampilkan offline yang jujur.
  if (!data || !data.data) {
    return (
      <div className="h-full min-h-0 card p-2 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-1 mb-1 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded bg-accent-green/20 flex items-center justify-center shrink-0">
              <svg className="w-3 h-3 text-accent-green" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <span className="text-xs font-semibold whitespace-nowrap">Stock FG</span>
          </div>
          <StatusBadge online={false} />
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-1">
          <p className="text-sm font-bold text-white">Stock data unavailable</p>
          <p className="text-[11px] text-gray-400">{data?.error || 'app-incl offline'}</p>
        </div>
      </div>
    );
  }

  const s = data.data;
  const overview = s.stockOverview || [];
  // Warna standar per model (konsisten dengan Delivery & Coverage).
  const colorOf = modelColorMapFor(overview.map((o) => o.model));
  // Tabel per model hanya menampilkan model dengan stok > 0.
  const modelRows = stockRows;
  const maxStock = overview.reduce((sum, item) => sum + (item.max_stock || 0), 0) || 20000;
  const lowCount = modelRows.filter((item) => (item.current_pcs ?? 0) <= (item.min_stock ?? 0)).length;
  // Slide 1..n hanya berisi model stok > 0.
  const shownModels = stockRows.slice(slide.start, slide.start + slide.rowsPerSlide);
  const wipProd = (s.wip || []).filter((w) => w.area === 'WIP_PROD').reduce((sum, w) => sum + (w.pcs || 0), 0);
  const wipIbi = (s.wip || []).filter((w) => w.area === 'IBI').reduce((sum, w) => sum + (w.pcs || 0), 0);

  return (
    <div className="h-full min-h-0 card p-2 flex flex-col overflow-hidden">
      {/* Header - persis dashboard source: total pcs/box, today in/out */}
      <div className="flex items-center justify-between gap-1 mb-1 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded bg-accent-green/20 flex items-center justify-center shrink-0">
            <svg className="w-3 h-3 text-accent-green" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          </div>
          <span className="text-xs font-semibold whitespace-nowrap">Stock FG</span>
          <span className="text-[11px] text-gray-400 truncate">{modelRows.length} models</span>
          {lowCount > 0 && <span className="text-[11px] font-bold text-red-400 whitespace-nowrap">· {lowCount} Low</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-gray-400 whitespace-nowrap">WIn <b className="text-accent-green">+{(s.weekInPcs || 0).toLocaleString()}</b></span>
          <span className="text-[11px] text-gray-400 whitespace-nowrap">WOut <b className="text-accent-yellow">-{(s.weekOutPcs || 0).toLocaleString()}</b></span>
          <StatusBadge online={data.online} />
        </div>
      </div>

      {/* Metrics Row - sama dengan stat cards source */}
      <div className="flex items-center gap-1 mb-1 shrink-0">
        <MetricTile value={s.totalPcs} label="Total Pcs" color="green" />
        <MetricTile value={s.totalBox} label="Boxes" color="blue" />
        <MetricTile value={s.todayInPcs} label="In Today" color="green" />
        <MetricTile value={s.todayOutPcs} label="Out Today" color="yellow" />
      </div>

      {/* Saldo semua area: FG + WIP Produksi + IBI */}
      {(wipProd > 0 || wipIbi > 0) && (
        <div className="flex items-center gap-1 mb-1 shrink-0">
          <MetricTile value={wipProd} label="WIP Prod" color="yellow" />
          <MetricTile value={wipIbi} label="IBI Area" color="blue" />
        </div>
      )}

      {/* Progress */}
      <div className="mb-1 shrink-0">
        <ProgressBar
          value={s.totalPcs}
          max={maxStock}
          label={`${(s.totalPcs || 0).toLocaleString()} / ${maxStock.toLocaleString()} pcs`}
          showLabel={true}
          color={s.totalPcs > maxStock * 0.5 ? 'green' : s.totalPcs > maxStock * 0.25 ? 'yellow' : 'red'}
        />
      </div>

      {/* Stock per Model - tabel statis, tampil semua */}
      <div className="flex-none flex flex-col min-w-0">
        <div className="flex items-center justify-between gap-2 mb-0.5 shrink-0">
          <div className="text-[11px] text-gray-300 truncate">Stock per Model</div>
          <SlideDots slide={slide} />
        </div>
        <div className="flex-none" {...slide.pauseProps}>
          <table className="w-full text-xs border-collapse stock-model-table">
            <thead className="sticky top-0 bg-tertiary">
                <tr className="text-gray-300 text-left">
                  <th className="py-0.5 pr-2 font-medium">Model</th>
                  <th className="py-0.5 pr-2 font-medium stock-part">Part Name</th>
                  <th className="py-0.5 pr-2 font-medium text-right">Box</th>
                  <th className="py-0.5 pr-2 font-medium text-right">Pcs</th>
                  <th className="py-0.5 pr-2 font-medium text-right">Cover</th>
                  <th className="py-0.5 font-medium text-right">Status</th>
                </tr>
            </thead>
            <tbody>
              {shownModels.map((item, idx) => {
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
                    <td className="py-0.5 pr-2">
                      <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: colorOf.get(item.model) || item.color || '#3b82f6' }} />
                      <b className="text-white text-xs">{item.model}</b>
                    </td>
                    <td className="py-0.5 pr-2 text-gray-400 truncate max-w-[140px] text-[11px] stock-part">{item.part_name || ''}</td>
                    <td className="py-0.5 pr-2 text-right text-gray-300 text-[11px]">{(item.current_box ?? 0).toLocaleString()}</td>
                    <td className="py-0.5 pr-2 text-right text-white font-bold text-xs">
                      {(item.current_pcs ?? 0).toLocaleString()}
                      {low && <Pill tone="red" size="text-[8px]" className="ml-1 align-middle">Low</Pill>}
                    </td>
                    <td className={`py-0.5 pr-2 text-right font-bold text-xs ${cov.totalDemand === 0 ? 'text-gray-400' : coverColor}`} title={coverTitle}>{coverLabel}</td>
                    <td className="py-0.5 text-right"><Pill tone={st.color === 'green' ? 'green' : st.color === 'yellow' ? 'yellow' : 'red'}>{st.text}</Pill></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shownModels.length === 0 && (
            <div className="text-[11px] text-gray-400 text-center py-2">No data</div>
          )}
        </div>
      </div>

      {/* Chart: 7-day Flow stacked per Model (IN solid, OUT light) */}
      <div className="flex-1 min-h-0 pt-1 mt-0.5 border-t border-white/5 flex flex-col">
        {(() => {
          const flowModels = [...new Set((s.modelDaily || []).map((r) => r.model))].sort();
          const flowColors = modelColorMap(flowModels, overview);
          return (
            <WeeklyFlowChart modelDaily={s.modelDaily} models={flowModels} colors={flowColors} />
          );
        })()}
      </div>

    </div>
  );
}
