import React from 'react';
import { StatusBadge, Pill } from './StatusBadge';
import { MetricTile } from './MetricTile';
import { ProgressBar } from './ProgressBar';
import { ModelStackChart, modelColorMap, lastNDates, todayLocalDate } from './ModelStackChart';
import { useBoardRowSlideshow, SlideDots } from '../hooks/useRowSlideshow.jsx';

export function DeliveryCard({ data, loading, stockData }) {
  // Tabel Today's Deliveries hanya untuk SO yang modelnya punya stok > 0.
  // Bila data stok belum tersedia, jangan menyaring (hindari tabel kosong).
  const stockOverview = stockData?.data?.stockOverview;
  const hasStock = Array.isArray(stockOverview);
  const stockByModel = new Map((stockOverview || []).map((o) => [o.model, Number(o.current_pcs) || 0]));
  const detailRows = (data?.data?.scheduleDetail || []).filter(
    (r) => !hasStock || (stockByModel.get(r.model) || 0) > 0
  );
  const slide = useBoardRowSlideshow(detailRows.length);
  if (loading) {
    return (
      <div className="h-full card p-2 animate-pulse">
        <div className="h-4 w-16 bg-tertiary rounded mb-2" />
        <div className="flex gap-2 mb-2">
          <div className="flex-1 bg-tertiary rounded h-8" />
          <div className="flex-1 bg-tertiary rounded h-8" />
          <div className="flex-1 bg-tertiary rounded h-8" />
        </div>
        <div className="flex-1 bg-tertiary rounded" />
      </div>
    );
  }
  // Delivery bersumber hanya dari app-incl: bila tidak tersedia, tampilkan
  // status offline yang jujur (bukan skeleton selamanya).
  if (!data || !data.data) {
    return (
      <div className="h-full min-h-0 card p-2 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-1 mb-1 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded bg-accent-blue/20 flex items-center justify-center shrink-0">
              <svg className="w-3 h-3 text-accent-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <span className="text-xs font-semibold whitespace-nowrap">Delivery</span>
          </div>
          <StatusBadge online={false} />
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-1">
          <p className="text-sm font-bold text-white">Delivery data unavailable</p>
          <p className="text-[11px] text-gray-400">{data?.error || 'app-incl offline'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 card p-2 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-1 mb-1 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded bg-accent-blue/20 flex items-center justify-center shrink-0">
            <svg className="w-3 h-3 text-accent-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <span className="text-xs font-semibold whitespace-nowrap">Delivery</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge online={data.online} />
        </div>
      </div>

      {/* Metrics Row - TOP */}
      <div className="flex items-center gap-1 mb-1 shrink-0">
        <MetricTile value={data.data.todayDeliveries} label="Today" color="blue" />
        <MetricTile value={data.data.completionRate} suffix="%" label="Done" color={data.data.completionRate >= 80 ? 'green' : data.data.completionRate >= 50 ? 'yellow' : 'red'} />
        <MetricTile value={data.data.pendingOrders} label="Pending" color="yellow" />
        <MetricTile value={data.data.totalOrders} label="Total" color="blue" />
      </div>

      {/* Progress */}
      <div className="mb-1 shrink-0">
        <ProgressBar
          value={data.data.completedOrders}
          max={data.data.totalOrders || 1}
          label={`${data.data.completedOrders}/${data.data.totalOrders}`}
          showLabel={true}
          color={data.data.completionRate >= 80 ? 'green' : data.data.completionRate >= 50 ? 'yellow' : 'red'}
        />
      </div>

      {/* Detail hari ini: per SO + model + destination (dibatasi agar chart di bawah tetap terbaca) */}
      <div className="flex-none flex flex-col min-w-0">
        {(() => {
          const detail = detailRows;
          const shown = detail.slice(slide.start, slide.start + slide.rowsPerSlide);
          return (
            <>
              <div className="text-[11px] text-gray-300 mb-1 flex items-center justify-between gap-2 min-w-0">
                <span className="truncate">Today's Deliveries</span>
                <span className="flex items-center gap-1.5 shrink-0 text-[10px] text-gray-400">
                  <span className="whitespace-nowrap">{detail.length} SO</span>
                  <SlideDots slide={slide} />
                </span>
              </div>
              {detail.length > 0 ? (
                <div {...slide.pauseProps}>
                <table className="w-full text-[11px] border-collapse leading-tight delivery-detail-table">
                  <thead>
                    <tr className="text-gray-300 text-left">
                      <th className="py-0.5 pr-2 font-medium">Date</th>
                      <th className="py-0.5 pr-2 font-medium">SO</th>
                      <th className="py-0.5 pr-2 font-medium">Model</th>
                      <th className="py-0.5 pr-2 font-medium delivery-dest">Destination</th>
                      <th className="py-0.5 pr-2 font-medium text-right">Plan</th>
                      <th className="py-0.5 pr-2 font-medium text-right">Actual</th>
                      <th className="py-0.5 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r, i) => (
                      <tr key={i} className="border-t border-white/5">
                        <td className="py-0.5 pr-2 text-gray-300 whitespace-nowrap">{fmtDetailDate(r.date)}</td>
                        <td className="py-0.5 pr-2 text-white font-bold whitespace-nowrap">{r.so_number}</td>
                        <td className="py-0.5 pr-2 text-gray-300 whitespace-nowrap">{r.model || '-'}</td>
                        <td className="py-0.5 pr-2 text-gray-300 truncate max-w-[110px] delivery-dest">{r.destination || '-'}</td>
                        <td className="py-0.5 pr-2 text-right text-gray-300">{(r.plan ?? 0).toLocaleString()}</td>
                        <td className="py-0.5 pr-2 text-right text-white font-bold">{(r.actual ?? 0).toLocaleString()}</td>
                        <td className="py-0.5 text-right"><Pill tone={r.status === 'COMPLETED' ? 'green' : r.status === 'PARTIAL' ? 'yellow' : 'gray'}>{r.status}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              ) : (
                <div className="text-gray-400 text-[11px] text-center py-2">No detail data</div>
              )}
            </>
          );
        })()}
      </div>

      {/* Chart: Schedule stacked per Model (Actual solid, Plan light) */}
      <div className="flex-1 min-h-0 pt-1 mt-0.5 border-t border-white/5 flex flex-col">
        {(() => {
          const overview = stockData?.data?.stockOverview || [];
          const modelDaily = data.data.modelDaily || [];
          const minDate = lastNDates(4, todayLocalDate())[0]; // hari ini - 3 hari
          const models = [...new Set(modelDaily.map((r) => r.model))].sort();
          const modelDates = new Set(modelDaily.map((r) => r.date));
          // Tanggal di scheduleChart yang belum punya rincian model -> bar fallback.
          const fallback = [];
          for (const d of data.data.scheduleChart || []) {
            if ((d.date || '') < minDate) continue;
            if ((d.plan || 0) > 0 || (d.actual || 0) > 0) {
              if (!modelDates.has(d.date)) fallback.push({ date: d.date, model: '—', solid: d.actual || 0, light: d.plan || 0 });
            }
          }
          const allModels = fallback.length ? [...models, '—'] : models;
          const colors = modelColorMap(allModels, overview);
          if (fallback.length) colors['—'] = '#64748b';
          const rows = [
            ...modelDaily.map((r) => ({ date: r.date, model: r.model, solid: r.actual || 0, light: r.plan || 0 })),
            ...fallback,
          ].filter((r) => (r.date || '') >= minDate);
          return (
            <ModelStackChart
              title="Schedule per Model (pcs) — Actual solid · Plan garis"
              rows={rows}
              models={allModels}
              colors={colors}
              solidLabel="Actual"
              lightLabel="Plan"
              totalLabel="Total"
            />
          );
        })()}
      </div>
    </div>
  );
}

export function ChartTabs({ tabs, render, renderTitle }) {
  const [active, setActive] = React.useState(tabs[0]?.id);
  const title = renderTitle ? renderTitle(active) : null;
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Tab + judul chart dalam SATU baris agar tinggi chart maksimal. */}
      <div className="flex items-center gap-2 mb-1 shrink-0 min-w-0">
        <div className="flex gap-1 shrink-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActive(t.id)}
              className={`text-[11px] font-bold px-2 py-0.5 rounded ${active === t.id ? 'bg-accent-blue/20 text-blue-400' : 'bg-tertiary text-gray-400 hover:text-gray-300'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {title && <span className="ml-auto text-[11px] text-gray-300 truncate text-right min-w-0" title={title}>{title}</span>}
      </div>
      <div className="flex-1 min-h-0 flex flex-col">
        {render(active)}
      </div>
    </div>
  );
}

const SCH_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDetailDate(dateStr) {
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  const dd = dateStr.slice(8, 10);
  const m = parseInt(dateStr.slice(5, 7), 10);
  return `${dd} ${SCH_MONTHS[m - 1] || ''}`.trim();
}

