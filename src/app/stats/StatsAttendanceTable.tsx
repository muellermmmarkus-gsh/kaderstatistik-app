"use client";

import {
  DISCIPLINE_ORDER,
  MOTIVATION_ORDER,
  PERFORMANCE_ORDER,
  averageCounts,
  formatAverageAttendance,
  formatCounts,
  formatPct,
  type Attendance,
  type Counts,
} from "./statsShared";
import { useStatsExclusions } from "./useStatsExclusions";

export type StatsRow = {
  id: string;
  name: string;
  training?: Attendance;
  game?: Attendance;
  tournament?: Attendance;
};

/**
 * Anwesenheit der Saison (Spieler oder Trainer) mit Team-Mittelwert oben.
 * Wer bei "... in Statistik einbeziehen" keinen Haken hat, zaehlt nicht zum
 * Mittelwert; die Auswahl gilt fuer alle Trainer des Teams (stats_exclusions).
 */
export default function StatsAttendanceTable({
  season,
  personType,
  rows,
  excludedIds,
  canWrite,
  performance,
  motivation,
  discipline,
}: {
  season: string;
  personType: "player" | "trainer";
  rows: StatsRow[];
  excludedIds: string[];
  canWrite: boolean;
  /** Nur fuer Trainer sichtbar (Bewertungen der Spieler). */
  performance?: Record<string, Counts>;
  motivation?: Record<string, Counts>;
  discipline?: Record<string, Counts>;
}) {
  const showAssessment = !!performance;
  const { isIncluded, toggle, error } = useStatsExclusions(season, personType, excludedIds);
  const included = rows.filter((r) => isIncluded(r.id));
  const cols = 4 + (showAssessment ? 3 : 0) + 1;
  const personLabel = personType === "player" ? "Spieler" : "Trainer";

  return (
    <div className="overflow-x-auto">
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{personLabel}-Anwesenheit gesamte Saison</caption>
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
            <th rowSpan={showAssessment ? 2 : 1} className="py-2 pr-10 align-bottom">
              Turnier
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
              {personLabel} in Statistik einbeziehen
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
                  {included.length} von {rows.length} {personLabel}n
                </span>
              </td>
              <td className="whitespace-nowrap py-2 pr-4">
                {formatAverageAttendance(included.map((r) => r.training))}
              </td>
              <td className="whitespace-nowrap py-2 pr-4">
                {formatAverageAttendance(included.map((r) => r.game))}
              </td>
              <td className="whitespace-nowrap py-2 pr-4">
                {formatAverageAttendance(included.map((r) => r.tournament))}
              </td>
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
            const inc = isIncluded(entry.id);
            return (
              <tr
                key={entry.id}
                className={`border-b border-zinc-100 dark:border-zinc-900 ${inc ? "" : "text-zinc-400 dark:text-zinc-600"}`}
              >
                <td className="whitespace-nowrap py-2">{entry.name}</td>
                <td className="py-2">{formatPct(entry.training)}</td>
                <td className="py-2">{formatPct(entry.game)}</td>
                <td className="py-2">{formatPct(entry.tournament)}</td>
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
                    checked={inc}
                    disabled={!canWrite}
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
