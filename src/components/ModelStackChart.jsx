import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useTheme } from '../hooks/useTheme';
import { chartColors, modelColorMapFor } from '../theme';
import { fmtK } from '../format';
import { ModelValueTable } from './ModelValueTable';
import { AxisDateTick } from './AxisDateTick';

// Palet cadangan bila warna produk (products.color) tidak tersedia.
const FALLBACK = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtStackDay(dateStr) {
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  const dd = dateStr.slice(8, 10);
  const m = parseInt(dateStr.slice(5, 7), 10);
  return `${dd} ${MONTHS[m - 1] || ''}`.trim();
}

function localDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayLocalDate() {
  return localDate(new Date());
}

// Daftar n tanggal terakhir (termasuk hari ini) relatif kalender lokal.
export function lastNDates(n, todayStr) {
  const base = todayStr ? new Date(`${todayStr}T00:00:00`) : new Date();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(localDate(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i)));
  }
  return out;
}

// Warna per model: palet standar (model master app-incl didahulukan) agar
// model yang sama berwarna sama di Stock, Delivery, dan Coverage.
export function modelColorMap(models, stockOverview) {
  const standard = modelColorMapFor((stockOverview || []).map((o) => o.model), models || []);
  const map = {};
  (models || []).forEach((m, i) => {
    map[m] = standard.get(m) || FALLBACK[i % FALLBACK.length];
  });
  return map;
}

function StackLegend({ models, colors, solidLabel, lightLabel, cc }) {
  const sample = colors[models[0]] || '#3b82f6';
  if (models.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] leading-tight mt-0.5 shrink-0" style={{ color: cc.label }}>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block w-2 h-2 rounded-sm" style={{ background: sample }} />
        {solidLabel} · solid
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block w-2 h-2 rounded-sm" style={{ background: `repeating-linear-gradient(45deg, ${sample} 0 1px, transparent 1px 3px)`, border: `1px solid ${sample}` }} />
        {lightLabel} · garis
      </span>
    </div>
  );
}

function StackTooltip({ active, payload, models, colors, solidLabel, lightLabel, cc }) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0].payload;
  const line = (m, prefix, tag) => {
    const v = Number(row[`${prefix}__${m}`]) || 0;
    if (v <= 0) return null;
    return (
      <div key={`${prefix}-${m}`} className="flex items-center gap-1">
        <span
          className="inline-block w-2 h-2 rounded-sm shrink-0"
          style={prefix === 'l'
            ? { background: `repeating-linear-gradient(45deg, ${colors[m] || '#3b82f6'} 0 1px, transparent 1px 3px)`, border: `1px solid ${colors[m] || '#3b82f6'}` }
            : { background: colors[m] }}
        />
        <span>{m} {tag}</span>
        <b className="ml-auto pl-2">{v.toLocaleString()}</b>
      </div>
    );
  };
  return (
    <div style={{ background: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 11, padding: '4px 6px', color: cc.tooltipText, minWidth: 140 }}>
      <div style={{ color: cc.label, fontWeight: 700, marginBottom: 2 }}>{row.date}</div>
      {models.map((m) => line(m, 's', solidLabel))}
      {models.map((m) => line(m, 'l', lightLabel))}
    </div>
  );
}

// Chart batang bertumpuk (stacked) per Model.
// Dua grup berdampingan: seri "solid" (opacity 1) dan seri "light" (opacity .3),
// masing-masing ditumpuk per model sehingga total per tanggal tetap terbaca.
// rows: [{ date, model, solid, light }]
export function ModelStackChart({
  title,
  rows,
  models,
  colors,
  solidLabel = 'In',
  lightLabel = 'Out',
  dates,
  tickInterval,
  totalLabel = null,
}) {
  const theme = useTheme();
  const cc = chartColors(theme);
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const list = Array.isArray(rows) ? rows : [];
  const modelList = models && models.length ? models : [...new Set(list.map((r) => r.model))].sort();

  if (list.length === 0) {
    return (
      <div className="w-full flex-1 min-h-0 flex flex-col">
        {title && <div className="text-[11px] text-gray-300 mb-1 shrink-0">{title}</div>}
        <div className="flex-1 min-h-[80px] flex items-center justify-center text-[11px] text-gray-400">No data</div>
        <StackLegend models={modelList} colors={colors || {}} solidLabel={solidLabel} lightLabel={lightLabel} cc={cc} />
      </div>
    );
  }

  const allDates = dates && dates.length
    ? [...dates].sort()
    : [...new Set(list.map((r) => r.date))].sort();
  const byDate = new Map(allDates.map((d) => [d, { date: d, label: fmtStackDay(d) }]));
  for (const r of list) {
    const row = byDate.get(r.date);
    if (!row) continue;
    const s = Number(r.solid) || 0;
    const l = Number(r.light) || 0;
    row[`s__${r.model}`] = (row[`s__${r.model}`] || 0) + s;
    row[`l__${r.model}`] = (row[`l__${r.model}`] || 0) + l;
  }
  const data = allDates.map((d) => byDate.get(d));

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col">
      {title && <div className="text-[11px] text-gray-300 mb-1 shrink-0">{title}</div>}
      <div className="flex-1 min-h-[60px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 2, bottom: 0, left: -4 }} barCategoryGap="20%">
            {/* Pola garis untuk seri "light" (OUT/Plan): tetap jelas tanpa
                mengandalkan perbedaan warna/opasitas (aksesibilitas). */}
            <defs>
              {modelList.map((m, i) => {
                const col = (colors || {})[m] || '#3b82f6';
                return (
                  <pattern key={`pat-${m}`} id={`${uid}-hatch-${i}`} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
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
              interval={tickInterval ?? 0}
              height={18}
            />
            <YAxis tick={{ fill: cc.tick, fontSize: 9 }} tickFormatter={fmtK} axisLine={false} tickLine={false} width={48} />
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.08)' }}
              content={<StackTooltip models={modelList} colors={colors || {}} solidLabel={solidLabel} lightLabel={lightLabel} cc={cc} />}
            />
            {modelList.map((m) => (
              <Bar
                key={`s-${m}`}
                stackId="solid"
                dataKey={`s__${m}`}
                name={`${m} ${solidLabel}`}
                fill={(colors || {})[m] || '#3b82f6'}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
            {modelList.map((m, i) => (
              <Bar
                key={`l-${m}`}
                stackId="light"
                dataKey={`l__${m}`}
                name={`${m} ${lightLabel}`}
                fill={`url(#${uid}-hatch-${i})`}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ModelValueTable
        rows={modelList.map((m) => ({
          key: m,
          label: m,
          color: (colors || {})[m],
          values: data.map((row) => ({ solid: row[`s__${m}`], light: row[`l__${m}`] })),
        }))}
        mode="pair"
        compact={data.length > 8}
        lead={44}
        trail={2}
        totalLabel={totalLabel}
      />
      <StackLegend models={modelList} colors={colors || {}} solidLabel={solidLabel} lightLabel={lightLabel} cc={cc} />
    </div>
  );
}
