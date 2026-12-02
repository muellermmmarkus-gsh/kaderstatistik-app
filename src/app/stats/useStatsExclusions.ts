"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setStatsInclusion } from "./actions";

/**
 * Wer nicht in den Team-Mittelwert einfliesst (aus der Datenbank, gilt fuer
 * alle Trainer). Aenderungen werden sofort angezeigt und gespeichert; danach
 * laedt die Seite neu, damit alle Tabellen derselben Person mitziehen.
 */
export function useStatsExclusions(
  season: string,
  personType: "player" | "trainer",
  excludedIds: string[],
) {
  const router = useRouter();
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const isIncluded = (id: string) => overrides[id] ?? !excludedIds.includes(id);

  function toggle(id: string, include: boolean) {
    setOverrides((prev) => ({ ...prev, [id]: include }));
    setError(null);
    startTransition(async () => {
      const result = await setStatsInclusion(season, personType, id, include);
      if (result.error) {
        setOverrides((prev) => ({ ...prev, [id]: !include }));
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  }

  return { isIncluded, toggle, error };
}
