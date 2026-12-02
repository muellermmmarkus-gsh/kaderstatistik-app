"use client";

import { useEffect, useState } from "react";

type Attendance = { attended: number; total: number; attendance_pct: number };
type Counts = Record<string, number>;

export type PlayerStatsRow = {
  id: string;
  name: string;
  training?: Attendance;
  game?: Attendance;
};

const PERFORMANCE_ORDER = ["stark", "mittel", "schwach"];
const MOTIVATION_ORDER = ["hoch", "mittel", "niedrig"];
const DISCIPLINE_ORDER = ["sehr gut", "mittel", "gering"];

const round1 = (v: number) => Math.round(v * 10) / 10;

function formatPct(row: Attendance | undefined) {
  if (!row) return "–";
  return `${row.attended}/${row.total} (${row.attendance_pct}%)`;
}

function formatCounts(counts: Counts | undefined, order: string[]) {
  return order.map((key) => counts?.[key] ?? 0).join("/");
}

/** Mittelwert der Quote (Prozent) und der Einheiten ueber alle Spieler mit Daten. */
function averageAttendance(rows: (Attendance | undefined)[]) {
  const present = rows.filter((r): r is Attendance => !!r);
  if (!present.length) return "–";
  const avg = (f: (r: Attendance) => number) => round1(present.reduce((s, r) => s + f(r), 0) / present.length);
  return `Ø ${avg((r) => r.attended)}/${avg((r) => r.total)} (${avg((r) => Number(r.attendance_pct))}%)`;
}

/** Durchschnittliche Anzahl je Bewertung pro Spieler. */
function averageCounts(rows: (Counts | undefined)[], order: string[]) {
  if (!rows.length) return "–";
  return order.map((key) => round1(rows.reduce((s, c) => s + (c?.[key] ?? 0), 0) / rows.length)).join("/");
}

const storageKey = (season: string) => `stats-excluded-players:${season}`;

/**
 * Spieler-Anwesenheit der Saison mit Team-Mittelwert oben. Spieler ohne Haken
 * bei "Spieler in Statistik einbeziehen" zaehlen nicht zum Mittelwert; die
 * Auswahl wird je Saison in diesem Browser gemerkt.
 */
export default function PlayerAttendanceTable({
  season,
  rows,
  performance,
  motivation,
  discipline,
}: {
  season: string;
  rows: PlayerStatsRow[];
  /** Nur fuer Trainer (Bewertungen). */
  performance?: Record<string, Counts>;
  motivation?: Record<string, Counts>;
  discipline?: Record<string, Counts>;
}) {
  const showAssessment = !!performance;
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  // Gemerkte Auswahl erst nach dem ersten Rendern laden (sonst weicht das
  // Server-Rendering ab); Standard: alle Spieler einbezogen.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey(season)) ?? "[]");
        setExcluded(new Set(Array.isArray(saved) ? saved.map(String) : []));
      } catch {
        setExcluded(new Set());
      }
    });
  }, [season]);

  function toggle(id: string, include: boolean) {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (include) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(storageKey(season), JSON.stringify([...next]));
      } catch {
        // Speichern im Browser nicht moeglich - Auswahl gilt dann nur bis zum Neuladen.
      }
      return next;
    });
  }

  const included = rows.filter((r) => !excluded.has(r.id));
  const cols = 3 + (showAssessment ? 3 : 0) + 1;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Spieler-Anwesenheit gesamte Saison</caption>
        <thead>
          <tr className={showAssessment ? "" : "border-b border-zinc-200 dark:border-zinc-800"}>
            <th rowSpan={showAssessment ? 2 : 1} className="py-2 pr-10 align-bottom">
              Name
            </th>
            <th rowSpan={showAssessment ? 2 : 1} className="py-2 pr-10 align-bottom">
              Training
            </th>
            <th rowSpan={showAssessment ? 2 : 1} className="py-2 pr-10 align-bottom">
              Spiel
            </th>
            {showAssessment && (
              <>
                <th className="px-6 pt-2 text-center">Leistung</th>
                <th className="px-6 pt-2 text-center">Motivation</th>
                <th className="px-6 pt-2 text-center">Disziplin</th>
              </>
            )}
            <th
              rowSpan={showAssessment ? 2 : 1}
              className="max-w-28 py-2 pl-4 text-center align-bottom text-xs font-medium leading-tight"
            >
              Spieler in Statistik einbeziehen
            </th>
          </tr>
          {showAssessment && (
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th
                colSpan={3}
                className="whitespace-nowrap px-6 pb-2 text-center text-xs font-normal text-zinc-500"
              >
                (stark/mittel/schwach)
              </th>
            </tr>
          )}
        </thead>
        <tbody>
          {rows.length > 0 && (
            <tr className="border-b-2 border-zinc-300 bg-zinc-50 font-medium dark:border-zinc-700 dark:bg-zinc-900">
              <td className="whitespace-nowrap py-2">
                Ø Team
                <span className="block text-xs font-normal text-zinc-500">
                  {included.length} von {rows.length} Spielern
                </span>
              </td>
              <td className="whitespace-nowrap py-2 pr-4">{averageAttendance(included.map((r) => r.training))}</td>
              <td className="whitespace-nowrap py-2 pr-4">{averageAttendance(included.map((r) => r.game))}</td>
              {showAssessment && (
                <>
                  <td className="whitespace-nowrap px-6 py-2 text-center">
                    Ø {averageCounts(included.map((r) => performance?.[r.id]), PERFORMANCE_ORDER)}
                  </td>
                  <td className="whitespace-nowrap px-6 py-2 text-center">
                    Ø {averageCounts(included.map((r) => motivation?.[r.id]), MOTIVATION_ORDER)}
                  </td>
                  <td className="whitespace-nowrap px-6 py-2 text-center">
                    Ø {averageCounts(included.map((r) => discipline?.[r.id]), DISCIPLINE_ORDER)}
                  </td>
                </>
              )}
              <td />
            </tr>
          )}
          {rows.map((entry) => {
            const isIncluded = !excluded.has(entry.id);
            return (
              <tr
                key={entry.id}
                className={`border-b border-zinc-100 dark:border-zinc-900 ${isIncluded ? "" : "text-zinc-400 dark:text-zinc-600"}`}
              >
                <td className="whitespace-nowrap py-2">{entry.name}</td>
                <td className="py-2">{formatPct(entry.training)}</td>
                <td className="py-2">{formatPct(entry.game)}</td>
                {showAssessment && (
                  <>
                    <td className="px-6 py-2 text-center">
                      {formatCounts(performance?.[entry.id], PERFORMANCE_ORDER)}
                    </td>
                    <td className="px-6 py-2 text-center">
                      {formatCounts(motivation?.[entry.id], MOTIVATION_ORDER)}
                    </td>
                    <td className="px-6 py-2 text-center">
                      {formatCounts(discipline?.[entry.id], DISCIPLINE_ORDER)}
                    </td>
                  </>
                )}
                <td className="py-2 pl-4 text-center">
                  <input
                    type="checkbox"
                    checked={isIncluded}
                    onChange={(e) => toggle(entry.id, e.target.checked)}
                    aria-label={`${entry.name} in Statistik einbeziehen`}
                    className="h-4 w-4"
                  />
                </td>
              </tr>
            );
          })}
          {!rows.length && (
            <tr>
              <td colSpan={cols} className="py-4 text-zinc-500">
                Keine Daten fuer diese Saison.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
