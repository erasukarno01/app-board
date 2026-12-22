import React from 'react';
import { StatusBadge } from './StatusBadge';
import { MetricTile } from './MetricTile';
import { ProgressBar } from './ProgressBar';
import { ModelTrendChart } from './ModelTrendChart';

export function DeliveryCard({ data, loading }) {
  if (loading || !data || !data.data) {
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

  return (
    <div className="h-full card p-2 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between mb-1.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded bg-accent-blue/20 flex items-center justify-center">
            <svg className="w-3 h-3 text-accent-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <span className="text-xs font-semibold">Delivery</span>
        </div>
        <StatusBadge online={data.online} />
      </div>

      {/* Metrics Row - TOP */}
      <div className="flex items-center gap-1 mb-1.5 shrink-0">
        <MetricTile value={data.data.todayDeliveries} label="Today" color="blue" />
        <MetricTile value={data.data.completionRate} suffix="%" label="Done" color={data.data.completionRate >= 80 ? 'green' : data.data.completionRate >= 50 ? 'yellow' : 'red'} />
        <MetricTile value={data.data.pendingOrders} label="Pending" color="yellow" />
        <MetricTile value={data.data.totalOrders} label="Total" color="blue" />
      </div>

      {/* Progress */}
      <div className="mb-1.5 shrink-0">
        <ProgressBar
          value={data.data.completedOrders}
          max={data.data.totalOrders || 1}
          label={`${data.data.completedOrders}/${data.data.totalOrders}`}
          showLabel={true}
          color={data.data.completionRate >= 80 ? 'green' : data.data.completionRate >= 50 ? 'yellow' : 'red'}
        />
      </div>

      {/* Detail hari ini: per SO + model + destination (tampil penuh, tanpa scroll) */}
      <div className="flex-none mt-1.5 pt-1.5 border-t border-white/5">
        <div className="text-xs text-gray-300 mb-1">Today's Deliveries</div>
        {(data.data.scheduleDetail || []).length > 0 ? (
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="text-gray-400 text-left">
                <th className="py-0.5 pr-2 font-medium">Date</th>
                <th className="py-0.5 pr-2 font-medium">SO</th>
                <th className="py-0.5 pr-2 font-medium">Model</th>
                <th className="py-0.5 pr-2 font-medium">Destination</th>
                <th className="py-0.5 pr-2 font-medium text-right">Plan</th>
                <th className="py-0.5 pr-2 font-medium text-right">Actual</th>
                <th className="py-0.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {(data.data.scheduleDetail || []).map((r, i) => (
                <tr key={i} className="border-t border-white/5">
                  <td className="py-0.5 pr-2 text-gray-300 whitespace-nowrap">{fmtDetailDate(r.date)}</td>
                  <td className="py-0.5 pr-2 text-white font-bold whitespace-nowrap">{r.so_number}</td>
                  <td className="py-0.5 pr-2 text-gray-300 whitespace-nowrap">{r.model || '-'}</td>
                  <td className="py-0.5 pr-2 text-gray-300 truncate max-w-[110px]">{r.destination || '-'}</td>
                  <td className="py-0.5 pr-2 text-right text-gray-300">{(r.plan ?? 0).toLocaleString()}</td>
                  <td className="py-0.5 pr-2 text-right text-white font-bold">{(r.actual ?? 0).toLocaleString()}</td>
                  <td className={`py-0.5 text-right font-bold ${r.status === 'COMPLETED' ? 'text-green-400' : r.status === 'PARTIAL' ? 'text-yellow-400' : 'text-gray-400'}`}>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="text-gray-400 text-xs text-center py-2">No detail data</div>
        )}
      </div>

      {/* Chart tabs: Schedule | Trend - satu tampil agar rapi, tak bertumpuk */}
      <div className="flex-1 min-h-0 pt-1.5 mt-1.5 border-t border-white/5 flex flex-col">
        <ChartTabs
          tabs={[
            { id: 'schedule', label: 'Schedule' },
            { id: 'trend', label: 'Trend -3d/all' },
          ]}
          render={(active) => active === 'trend' ? (
            <ModelTrendChart
              title="Trend -3d to all per Model (Actual solid, Plan dashed)"
              rows={(data.data.modelDaily || []).map((r) => ({ date: r.date, model: r.model, a: r.actual, b: r.plan }))}
              labelA="Actual"
              labelB="Plan"
              fluid
            />
          ) : (
            <DeliveryScheduleCompact data={data.data.scheduleChart} />
          )}
        />
      </div>
    </div>
  );
}

export function ChartTabs({ tabs, render }) {
  const [active, setActive] = React.useState(tabs[0]?.id);
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex gap-1 mb-1 shrink-0">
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

function DeliveryScheduleCompact({ data }) {
  if (!data || data.length === 0) {
    return <div className="h-full min-h-[140px] flex items-center justify-center text-gray-400 text-xs">No schedule</div>;
  }

  const maxValue = Math.max(...data.map(d => Math.max(d.plan || 0, d.actual || 0)), 1);

  return (
    <div className="h-full min-h-[140px] xl:min-h-0 flex-1 flex flex-col">
      <div className="text-xs text-gray-300 mb-1 shrink-0">Schedule (-3d to all, numbers = actual / plan)</div>
      {/* Values above bars - vertical */}
      <div className="flex gap-0.5 shrink-0">
        {data.map((day, idx) => (
          <div key={`a-${idx}`} className={`flex-1 min-w-[16px] flex items-center justify-center py-1 rounded ${day.isToday ? 'bg-accent-green/20 text-white' : 'text-white'}`} style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}><span className="text-[8px] font-bold leading-none">{day.actual || 0}</span></div>
        ))}
      </div>
      <div className="flex gap-0.5 mb-1 shrink-0">
        {data.map((day, idx) => (
          <div key={`p-${idx}`} className={`flex-1 min-w-[16px] flex items-center justify-center py-1 rounded ${day.isToday ? 'bg-accent-green/10 text-gray-300' : 'text-gray-400'}`} style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}><span className="text-[8px] leading-none">{day.plan || 0}</span></div>
        ))}
      </div>
      <div className="flex-1 flex items-end gap-0.5 min-h-[110px] xl:min-h-0">
        {data.map((day, idx) => {
          const planHeight = ((day.plan || 0) / maxValue) * 100;
          const actualHeight = ((day.actual || 0) / maxValue) * 100;
          const label = `${(day.date || '').slice(8, 10)} ${SCH_MONTHS[parseInt((day.date || '').slice(5, 7), 10) - 1] || ''}`;

          return (
            <div key={idx} className={`flex-1 self-stretch flex flex-col items-center gap-0.5 min-w-[16px] min-h-0 ${day.isToday ? 'bg-accent-green/10 rounded' : ''}`}>
              <div className="w-full flex-1 min-h-[40px] flex items-end justify-center gap-0.5">
                {/* Actual bar */}
                <div
                  className={`w-2 rounded-t-sm ${day.isToday ? 'bg-accent-green' : day.isPast ? 'bg-gray-500' : 'bg-accent-blue'}`}
                  style={{ height: `${actualHeight}%`, minHeight: day.actual > 0 ? '4px' : '0' }}
                  title={`${day.date} actual: ${day.actual}`}
                />
                {/* Plan bar */}
                <div
                  className="w-2 rounded-t-sm bg-accent-blue/30"
                  style={{ height: `${planHeight}%`, minHeight: day.plan > 0 ? '4px' : '0' }}
                  title={`${day.date} plan: ${day.plan}`}
                />
              </div>
              <span className={`shrink-0 text-[8px] whitespace-nowrap ${day.isToday ? 'text-accent-green font-bold' : 'text-gray-400'}`} style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                {label}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex gap-3 text-[11px] text-gray-400 mt-1 shrink-0">
        <span><span className="inline-block w-2 h-2 rounded-sm bg-accent-blue mr-1" />Actual</span>
        <span><span className="inline-block w-2 h-2 rounded-sm bg-accent-blue/30 mr-1" />Plan</span>
      </div>
    </div>
  );
}
