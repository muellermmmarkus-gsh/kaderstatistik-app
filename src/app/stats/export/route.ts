import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { eventTypeLabel, loadEventTypeLabels } from "@/lib/eventTypes";
import { averageAttendance } from "../statsShared";

type AttendanceExportRow = {
  person_id: string;
  first_name: string;
  last_name: string;
  type: string;
  attended: number;
  total: number;
  attendance_pct: number;
};

function csvEscape(value: string | number) {
  const str = String(value);
  return /[",\n;]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function toCsvRows(headers: string[], rows: (string | number)[][]) {
  return [headers, ...rows].map((r) => r.map(csvEscape).join(";")).join("\n");
}

/**
 * Anwesenheit je Person und Art, oben je Art eine Zeile "Ø Team" ueber alle
 * einbezogenen Personen (stats_exclusions, wie in der Statistik).
 */
function attendanceSection(
  personLabel: string,
  rows: AttendanceExportRow[],
  excluded: Set<string>,
  typeLabel: (type: string) => string,
) {
  const types = [...new Set(rows.map((r) => r.type))].sort((a, b) =>
    a === "training" ? -1 : b === "training" ? 1 : a.localeCompare(b),
  );
  const averages = types.flatMap((type) => {
    const included = rows.filter((r) => r.type === type && !excluded.has(r.person_id));
    const avg = averageAttendance(included);
    return avg
      ? [[`Ø Team (${included.length} ${personLabel})`, typeLabel(type), avg.attended, avg.total, avg.pct, ""]]
      : [];
  });
  return toCsvRows(
    [personLabel, "Art", "Anwesend", "Gesamt", "Prozent", "In Statistik einbezogen"],
    [
      ...averages,
      ...rows.map((r) => [
        `${r.first_name} ${r.last_name}`,
        typeLabel(r.type),
        r.attended,
        r.total,
        r.attendance_pct,
        excluded.has(r.person_id) ? "nein" : "ja",
      ]),
    ],
  );
}

export async function GET(request: NextRequest) {
  const season = request.nextUrl.searchParams.get("season");
  if (!season) {
    return NextResponse.json({ error: "season fehlt" }, { status: 400 });
  }

  const supabase = await createClient();
  const typeLabels = await loadEventTypeLabels(supabase);

  const [{ data: attendance }, { data: trainerAttendance }, { data: goals }, { data: exclusions }] =
    await Promise.all([
      supabase
        .from("attendance_by_season")
        .select("person_id:player_id, first_name, last_name, type, attended, total, attendance_pct")
        .eq("season", season)
        .order("last_name"),
      supabase
        .from("trainer_attendance_by_season")
        .select("person_id:trainer_id, first_name, last_name, type, attended, total, attendance_pct")
        .eq("season", season)
        .order("last_name"),
      supabase
        .from("goals_by_season")
        .select("first_name, last_name, goals")
        .eq("season", season)
        .order("goals", { ascending: false }),
      supabase.from("stats_exclusions").select("person_type, person_id").eq("season", season),
    ]);
  const excludedOf = (personType: string) =>
    new Set((exclusions ?? []).filter((e) => e.person_type === personType).map((e) => e.person_id as string));
  const typeLabel = (type: string) => eventTypeLabel(typeLabels, type);

  const attendanceCsv = attendanceSection(
    "Spieler",
    (attendance ?? []) as AttendanceExportRow[],
    excludedOf("player"),
    typeLabel,
  );
  const trainerAttendanceCsv = attendanceSection(
    "Trainer",
    (trainerAttendance ?? []) as AttendanceExportRow[],
    excludedOf("trainer"),
    typeLabel,
  );

  const goalsCsv = toCsvRows(
    ["Spieler", "Tore"],
    (goals ?? []).map((r) => [`${r.first_name} ${r.last_name}`, r.goals]),
  );

  const csv = [
    `Anwesenheit Spieler Saison ${season}`,
    attendanceCsv,
    "",
    `Anwesenheit Trainer Saison ${season}`,
    trainerAttendanceCsv,
    "",
    `Tore Saison ${season}`,
    goalsCsv,
  ].join("\n");

  return new NextResponse(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kaderstatistik_${season.replace("/", "-")}.csv"`,
    },
  });
}
