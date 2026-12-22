import React from 'react';
import { useTheme } from '../hooks/useTheme';
import { readableColor } from '../theme';

const fmt = (v) => Number(v || 0).toLocaleString();

// Matriks nilai per model di bawah chart (baris = model, kolom = tanggal),
// mengikuti format board: label model berwarna + sel nilai berlatar gelap.
// rows: [{ key, label, color, values: [{ solid, light }] }]
// mode: 'pair' (solid/light, mis. IN/OUT) atau 'single' (satu angka).
// lead/trail: lebar kolom kiri & kanan (px) agar kolom tanggal sejajar dengan
// bar chart di atasnya (lead = lebar area Y axis + margin chart).
export function ModelValueTable({ rows, mode = 'pair', compact = false, lead, trail = 0, totalLabel = null }) {
  const theme = useTheme();
  if (!rows || rows.length === 0) return null;
  const leadStyle = lead ? { width: lead, maxWidth: lead } : undefined;
  const colCount = rows[0]?.values?.length || 0;
  return (
    <div className="w-full shrink-0 mt-0.5 model-value-wrap" style={trail ? { paddingRight: trail } : undefined}>
      <table className="w-full table-fixed border-collapse model-value-table">
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td
                className="model-value-name pr-1 truncate align-middle"
                style={{ color: readableColor(r.color || '#3b82f6', theme, theme === 'dark' ? 7 : 4.5), ...leadStyle }}
              >
                <span className="inline-block w-1 h-1 rounded-full mr-1 align-middle" style={{ backgroundColor: r.color || '#3b82f6' }} />
                <b>{r.label}</b>
              </td>
              {r.values.map((v, i) => {
                const s = Number(v.solid) || 0;
                const l = Number(v.light) || 0;
                return (
                  <td key={i} className="model-value-cell align-middle">
                    <div className="model-value-pill bg-white/5">
                      {s === 0 && l === 0 ? (
                        <span className="text-gray-400">-</span>
                      ) : mode === 'pair' ? (
                        <>
                          <b className="text-white">{compact ? Math.round(s) : fmt(s)}</b>
                          {l > 0 && <span className="mv-light text-gray-400">/{compact ? Math.round(l) : fmt(l)}</span>}
                        </>
                      ) : (
                        <b className="text-white">{compact ? Math.round(s) : fmt(s)}</b>
                      )}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
          {totalLabel && (
            <tr className="border-t border-white/10">
              <td className="model-value-name pr-1 truncate align-middle text-gray-300" style={leadStyle}><b>{totalLabel}</b></td>
              {Array.from({ length: colCount }, (_, i) => {
                const s = rows.reduce((a, r) => a + (Number(r.values?.[i]?.solid) || 0), 0);
                const l = rows.reduce((a, r) => a + (Number(r.values?.[i]?.light) || 0), 0);
                return (
                  <td key={i} className="model-value-cell align-middle">
                    <div className="model-value-pill bg-white/5">
                      <b className="text-white">{compact ? Math.round(s) : fmt(s)}</b>
                      {mode === 'pair' && l > 0 && <span className="mv-light text-gray-400">/{compact ? Math.round(l) : fmt(l)}</span>}
                    </div>
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
