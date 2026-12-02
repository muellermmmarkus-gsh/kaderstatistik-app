"use client";

import { formatAverageAttendance, formatPct, type Attendance } from "./statsShared";
import { useStatsExclusions } from "./useStatsExclusions";

function formatMonthLabel(month: string) {
  return new Date(month).toLocaleDateString("de-DE", { month: "short", year: "2-digit" });
}

/**
 * Anwesenheit pro Monat (Spieler oder Trainer, Training oder Spiel) mit
 * Team-Mittelwert je Monat oben; Auswahl "einbeziehen" wie in der Saisonansicht.
 */
export default function StatsMonthTable({
  caption,
  season,
  personType,
  months,
  rows,
  excludedIds,
  canWrite,
}: {
  caption: string;
  season: string;
  personType: "player" | "trainer";
  months: string[];
  rows: { id: string; name: string; cells: (Attendance | undefined)[] }[];
  excludedIds: string[];
  canWrite: boolean;
}) {
  const { isIncluded, toggle, error } = useStatsExclusions(season, personType, excludedIds);
  const included = rows.filter((r) => isIncluded(r.id));
  const personLabel = personType === "player" ? "Spieler" : "Trainer";

  return (
    <div className="overflow-x-auto">
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-zinc-200 dark:border-zinc-800">
            <th className="py-2 pr-4 align-bottom">Name</th>
            {months.map((month) => (
              <th key={month} className="whitespace-nowrap px-2 py-2 align-bottom">
                {formatMonthLabel(month)}
              </th>
            ))}
            <th className="max-w-28 py-2 pl-4 text-center align-bottom text-xs font-medium leading-tight">
              {personLabel} in Statistik einbeziehen
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length > 0 && (
            <tr className="border-b-2 border-zinc-300 bg-zinc-50 font-medium dark:border-zinc-700 dark:bg-zinc-900">
              <td className="whitespace-nowrap py-2 pr-4">
                Ø Team
                <span className="block text-xs font-normal text-zinc-500">
                  {included.length} von {rows.length} {personLabel}n
                </span>
              </td>
              {months.map((month, i) => (
                <td key={month} className="whitespace-nowrap px-2 py-2">
                  {formatAverageAttendance(included.map((r) => r.cells[i]))}
                </td>
              ))}
              <td />
            </tr>
          )}
          {rows.map((row) => {
            const inc = isIncluded(row.id);
            return (
              <tr
                key={row.id}
                className={`border-b border-zinc-100 dark:border-zinc-900 ${inc ? "" : "text-zinc-400 dark:text-zinc-600"}`}
              >
                <td className="whitespace-nowrap py-2 pr-4">{row.name}</td>
                {row.cells.map((cell, i) => (
                  <td key={months[i]} className="whitespace-nowrap px-2 py-2">
                    {formatPct(cell)}
                  </td>
                ))}
                <td className="py-2 pl-4 text-center">
                  <input
                    type="checkbox"
                    checked={inc}
                    disabled={!canWrite}
                    onChange={(e) => toggle(row.id, e.target.checked)}
                    aria-label={`${row.name} in Statistik einbeziehen`}
                    className="h-4 w-4"
                  />
                </td>
              </tr>
            );
          })}
          {!rows.length && (
            <tr>
              <td colSpan={months.length + 2} className="py-4 text-zinc-500">
                Keine Daten fuer diese Saison.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
