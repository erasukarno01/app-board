// Koneksi BACA-SAJa ke PostgreSQL app-fg (wfg_db) untuk card board.
//
// app-board tidak punya dependency pg sendiri; modulnya dipinjam dari
// instalasi app-fg (FG_ROOT) lewat createRequire, pola yang sama dengan
// fg-direct.js. Adapter ini hanya menerjemahkan dialek SQLite yang dipakai
// query board (DATE('now',...), date(x), CAST AS FLOAT) dan nama tabel
// sales yang di app-fg hidup sebagai mirror do_* di PostgreSQL.
import { createRequire } from 'node:module';

const FG_ROOT = process.env.FG_ROOT || 'C:\\app-fg';
const fgRequire = createRequire(FG_ROOT + '\\src\\core.js');
const { Pool, types } = fgRequire('pg');
// bigint & numeric sebagai number agar bentuk data sama dengan SQLite.
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
// DATE tetap string 'YYYY-MM-DD' seperti SQLite (bukan objek Date JS).
types.setTypeParser(1082, (v) => v);

const IST_TODAY = "to_char((now() AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD')";
const TABLE_MAP = [
  [/\bsales_orders\b/g, 'do_sales_orders'],
  [/\bso_items\b/g, 'do_so_items'],
  [/\bdelivery_batches\b/g, 'do_delivery_batches'],
  [/\bdelivery_boxes\b/g, 'do_delivery_boxes'],
  [/\bscanned_units\b/g, 'do_scanned_units'],
  [/\bproduct_master\b/g, 'do_product_master'],
];

function translateBoardSql(sql) {
  let s = String(sql);
  // DATE('now','+5 hours','+30 minutes','-30 days') -> tanggal IST +/- offset hari.
  s = s.replace(/DATE\('now'((?:\s*,\s*'[^']*')+)\)/gi, (m, rest) => {
    let off = 0;
    for (const t of rest.match(/'[^']*'/g) || []) {
      const mm = t.match(/([+-]\d+)\s*days?/i);
      if (mm) off += parseInt(mm[1], 10);
    }
    return off ? `to_char((now() AT TIME ZONE 'Asia/Kolkata')::date ${off > 0 ? '+' : '-'} ${Math.abs(off)}, 'YYYY-MM-DD')` : IST_TODAY;
  });
  // date(<ekspresi>, '-6 days') -> tanggal teks 'YYYY-MM-DD' dikurangi 6 hari
  s = s.replace(/\bdate\(\s*([^,()]*?)\s*,\s*'([+-]\d+)\s*days?'\s*\)/gi, (m, x, d) => `to_char((${x})::date ${d}, 'YYYY-MM-DD')`);
  // DATE(kolom) -> tanggal teks 'YYYY-MM-DD' (kolom tanggal di DB bertipe text)
  s = s.replace(/\bdate\(([^()]*?)\)/gi, "to_char(($1)::date, 'YYYY-MM-DD')");
  // CAST(x AS FLOAT) -> numeric (round(double,int) tidak ada di PostgreSQL).
  s = s.replace(/\bCAST\(([\s\S]*?)\s+AS\s+FLOAT\)/gi, 'CAST($1 AS numeric)');
  for (const [re, rep] of TABLE_MAP) s = s.replace(re, rep);
  return s;
}

function toParams(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => '$' + (++n));
}

export function openFgPg() {
  const pool = new Pool({
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || undefined,
    database: process.env.PGDATABASE || 'wfg_db',
    options: '-c search_path=public',
    max: 2,
  });
  const run = async (sql, params) => (await pool.query(toParams(translateBoardSql(sql)), params)).rows;
  return {
    prepare(sql) {
      return {
        get: async (...p) => (await run(sql, p))[0],
        all: async (...p) => await run(sql, p),
      };
    },
    // Pool dipakai bersama antar poll; ditutup saat proses berhenti.
    close() {},
  };
}

export { translateBoardSql };
