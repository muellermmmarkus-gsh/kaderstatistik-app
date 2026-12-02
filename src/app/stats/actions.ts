"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/**
 * Spieler oder Trainer in den Team-Mittelwert der Statistik einbeziehen bzw.
 * ausnehmen (je Team und Saison, gilt fuer alle Trainer des Teams).
 */
export async function setStatsInclusion(
  season: string,
  personType: "player" | "trainer",
  personId: string,
  include: boolean,
): Promise<{ error?: string }> {
  if (!season || (personType !== "player" && personType !== "trainer")) return { error: "Ungültige Angaben." };
  const supabase = await createClient();
  const { error } = include
    ? await supabase
        .from("stats_exclusions")
        .delete()
        .eq("season", season)
        .eq("person_type", personType)
        .eq("person_id", personId)
    : await supabase
        .from("stats_exclusions")
        .upsert(
          { season, person_type: personType, person_id: personId },
          { onConflict: "team_id,season,person_type,person_id", ignoreDuplicates: true },
        );
  if (error) return { error: `Auswahl konnte nicht gespeichert werden: ${error.message}` };
  revalidatePath("/stats");
  return {};
}
