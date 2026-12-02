// Gemeinsame Berechnungen fuer die Statistik (Tabellen und CSV-Export).

export type Attendance = { attended: number; total: number; attendance_pct: number };
export type Counts = Record<string, number>;

export const PERFORMANCE_ORDER = ["stark", "mittel", "schwach"];
export const MOTIVATION_ORDER = ["hoch", "mittel", "niedrig"];
export const DISCIPLINE_ORDER = ["sehr gut", "mittel", "gering"];

export const round1 = (v: number) => Math.round(v * 10) / 10;

export function formatPct(row: Attendance | undefined) {
  if (!row) return "–";
  return `${row.attended}/${row.total} (${row.attendance_pct}%)`;
}

export function formatCounts(counts: Counts | undefined, order: string[]) {
  return order.map((key) => counts?.[key] ?? 0).join("/");
}

/** Mittelwert von Teilnahmen, Einheiten und Quote ueber alle mit Daten (ohne "–"). */
export function averageAttendance(rows: (Attendance | undefined)[]) {
  const present = rows.filter((r): r is Attendance => !!r);
  if (!present.length) return null;
  const avg = (f: (r: Attendance) => number) => round1(present.reduce((s, r) => s + f(r), 0) / present.length);
  return { attended: avg((r) => r.attended), total: avg((r) => r.total), pct: avg((r) => Number(r.attendance_pct)) };
}

export function formatAverageAttendance(rows: (Attendance | undefined)[]) {
  const a = averageAttendance(rows);
  return a ? `Ø ${a.attended}/${a.total} (${a.pct}%)` : "–";
}

/** Durchschnittliche Anzahl je Bewertung pro Person. */
export function averageCounts(rows: (Counts | undefined)[], order: string[]) {
  if (!rows.length) return "–";
  return order.map((key) => round1(rows.reduce((s, c) => s + (c?.[key] ?? 0), 0) / rows.length)).join("/");
}
