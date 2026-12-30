import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isTrainer } from "@/lib/supabase/profile";
import BackButton from "@/components/BackButton";
import { hasVacationData, schoolFreeDays } from "@/lib/bavariaHolidays";
import CalendarGrid, { type DayCell } from "./CalendarGrid";
import MonthPicker from "./MonthPicker";

const WEEKDAY_LABELS = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
];

const MONTH_LABELS = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

// Feste Farben fuer die eingebauten Terminarten; zusaetzlich unter
// Einstellungen angelegte Terminarten bekommen reihum eine Farbe aus
// EXTRA_TYPE_COLORS zugewiesen.
const BUILTIN_TYPE_STYLES: Record<string, string> = {
  training: "bg-blue-600 text-white",
  game: "bg-green-600 text-white",
  tournament: "bg-teal-600 text-white",
  event: "bg-purple-600 text-white",
};

const EXTRA_TYPE_COLORS = [
  "bg-indigo-600 text-white",
  "bg-fuchsia-600 text-white",
  "bg-cyan-600 text-white",
  "bg-lime-600 text-white",
  "bg-sky-600 text-white",
  "bg-orange-600 text-white",
];

// Verschiedene, aber alle roetliche Farbtoene fuer die Trainer-Abwesenheiten
const ABSENCE_COLORS = [
  "bg-red-600",
  "bg-rose-600",
  "bg-orange-600",
  "bg-red-800",
  "bg-pink-600",
  "bg-rose-800",
  "bg-orange-800",
  "bg-pink-800",
];

type CalendarEvent = {
  id: string;
  type: string;
  event_date: string;
  opponent: string | null;
  event_time: string | null;
  location: string | null;
  label: string | null;
  trainer_attendance: { confirmed: boolean }[];
};

type CalendarAbsence = {
  id: string;
  trainer_id: string;
  start_date: string;
  end_date: string;
  trainers: { first_name: string; last_name: string } | null;
};

type BirthdayPerson = {
  id: string;
  name: string;
  birth_date: string;
  kind: "Spieler" | "Trainer";
};

type CalendarBirthday = { name: string; age: number; kind: "Spieler" | "Trainer" };

function toDateKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getIsoWeek(date: Date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  return 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
}

function getMonthWeeks(year: number, month: number) {
  const firstOfMonth = new Date(year, month - 1, 1);
  const lastOfMonth = new Date(year, month, 0);

  const startWeekday = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(gridStart.getDate() - startWeekday);

  const endWeekday = (lastOfMonth.getDay() + 6) % 7;
  const gridEnd = new Date(lastOfMonth);
  gridEnd.setDate(gridEnd.getDate() + (6 - endWeekday));

  const weeks: Date[][] = [];
  const cursor = new Date(gridStart);
  while (cursor <= gridEnd) {
    const week: Date[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Berechnet fuer jeden sichtbaren Kalendertag, wer an diesem Tag (jahresunabhaengig
// vom Geburtsdatum) Geburtstag hat. Ein 29. Februar faellt in Nicht-Schaltjahren auf
// den 28. Februar.
function birthdaysByDateForRange(people: BirthdayPerson[], days: Date[]) {
  const map = new Map<string, CalendarBirthday[]>();
  for (const day of days) {
    const year = day.getFullYear();
    const month = day.getMonth() + 1;
    const date = day.getDate();
    for (const person of people) {
      const [birthYear, birthMonth, birthDate] = person.birth_date
        .split("-")
        .map(Number);
      const isFeb29Fallback =
        birthMonth === 2 && birthDate === 29 && !isLeapYear(year) && month === 2 && date === 28;
      if ((birthMonth === month && birthDate === date) || isFeb29Fallback) {
        const key = toDateKey(day);
        const list = map.get(key) ?? [];
        list.push({ name: person.name, age: year - birthYear, kind: person.kind });
        map.set(key, list);
      }
    }
  }
  return map;
}

function eventLabel(
  event: CalendarEvent,
  totalTrainers: number,
  typeLabelByKey: Map<string, string>,
) {
  const time = event.event_time ? `${event.event_time.slice(0, 5)} ` : "";
  const base =
    event.type === "training"
      ? `${time}${typeLabelByKey.get("training") ?? "Training"}`
      : event.type === "game"
        ? event.opponent
          ? `${time}Spiel vs ${event.opponent}`
          : `${time}Spiel`
        : event.type === "tournament"
          ? event.opponent
            ? `${time}Turnier: ${event.opponent}`
            : `${time}Turnier`
          : `${time}${event.label ?? typeLabelByKey.get(event.type) ?? "Termin"}`;

  if (!totalTrainers) return base;
  const confirmed = event.trainer_attendance.filter((a) => a.confirmed).length;
  return `${base} (${confirmed}/${totalTrainers})`;
}

function eventTitle(
  event: CalendarEvent,
  totalTrainers: number,
  typeLabelByKey: Map<string, string>,
) {
  const label = eventLabel(event, totalTrainers, typeLabelByKey);
  return (event.type === "game" || event.type === "tournament") && event.location
    ? `${label} · ${event.location}`
    : label;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const { year: yearParam, month: monthParam } = await searchParams;

  const today = new Date();
  const year = Number(yearParam) || today.getFullYear();
  const requestedMonth = Number(monthParam);
  const month =
    Number.isInteger(requestedMonth) && requestedMonth >= 1 && requestedMonth <= 12
      ? requestedMonth
      : today.getMonth() + 1;
  // Auswahl: drei Jahre zurueck bis vier voraus, plus das gerade angezeigte Jahr.
  const selectableYears = [
    ...new Set([...Array.from({ length: 8 }, (_, i) => today.getFullYear() - 3 + i), year]),
  ].sort((a, b) => a - b);

  const weeks = getMonthWeeks(year, month);
  const rangeStart = toDateKey(weeks[0][0]);
  const rangeEnd = toDateKey(weeks[weeks.length - 1][6]);

  const supabase = await createClient();
  const [
    { data: eventsData },
    { data: absencesData },
    { data: trainerIdRows },
    { count: totalTrainers },
    { data: playerBirthdayRows },
    { data: trainerBirthdayRows },
    { data: seasons },
    { data: eventTypes },
    canWrite,
  ] = await Promise.all([
    supabase
      .from("events")
      .select(
        "id, type, event_date, opponent, event_time, location, label, trainer_attendance(confirmed)",
      )
      .is("deleted_at", null)
      .gte("event_date", rangeStart)
      .lte("event_date", rangeEnd)
      .order("event_date")
      .order("event_time", { ascending: true, nullsFirst: false }),
    supabase
      .from("trainer_absences")
      .select("id, trainer_id, start_date, end_date, trainers(first_name, last_name)")
      .lte("start_date", rangeEnd)
      .gte("end_date", rangeStart),
    supabase.from("trainers").select("id").order("id"),
    supabase.from("trainers").select("*", { count: "exact", head: true }).eq("active", true),
    // Geburtsdaten der Spieler sind nur fuer Trainer lesbar (player_private).
    supabase
      .from("player_private")
      .select("player_id, birth_date, players!inner(first_name, last_name, active)")
      .eq("players.active", true)
      .not("birth_date", "is", null),
    supabase
      .from("trainers")
      .select("id, first_name, last_name, birth_date")
      .eq("active", true)
      .not("birth_date", "is", null),
    supabase.from("seasons").select("name, is_default").order("name", { ascending: false }),
    supabase.from("event_types").select("key, label").order("sort_order"),
    isTrainer(),
  ]);

  const defaultSeason = seasons?.find((s) => s.is_default)?.name ?? seasons?.[0]?.name;
  const typeLabelByKey = new Map((eventTypes ?? []).map((t) => [t.key, t.label]));
  // "unassigned" ist ein internes Fangnetz fuer Termine, deren Terminart
  // geloescht wurde - nicht zur Auswahl beim Anlegen eines neuen Termins.
  const creatableEventTypes = (eventTypes ?? []).filter((t) => t.key !== "unassigned");

  const typeStyleByKey = new Map<string, string>();
  let extraColorIndex = 0;
  for (const t of eventTypes ?? []) {
    const style =
      BUILTIN_TYPE_STYLES[t.key] ?? EXTRA_TYPE_COLORS[extraColorIndex % EXTRA_TYPE_COLORS.length];
    if (!BUILTIN_TYPE_STYLES[t.key]) extraColorIndex++;
    typeStyleByKey.set(t.key, style);
  }

  const events = (eventsData as CalendarEvent[] | null) ?? [];
  const absences = (absencesData as CalendarAbsence[] | null) ?? [];
  const trainerOrder = (trainerIdRows ?? []).map((t) => t.id);

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const list = eventsByDate.get(event.event_date) ?? [];
    list.push(event);
    eventsByDate.set(event.event_date, list);
  }

  const absenceColorByTrainer = new Map<string, string>();
  trainerOrder.forEach((id, i) => {
    absenceColorByTrainer.set(id, ABSENCE_COLORS[i % ABSENCE_COLORS.length]);
  });

  const birthdayPeople: BirthdayPerson[] = [
    ...(playerBirthdayRows ?? []).map((p) => {
      const player = (Array.isArray(p.players) ? p.players[0] : p.players) as {
        first_name: string;
        last_name: string;
      };
      return {
        id: p.player_id as string,
        name: `${player.first_name} ${player.last_name}`,
        birth_date: p.birth_date as string,
        kind: "Spieler" as const,
      };
    }),
    ...(trainerBirthdayRows ?? []).map((t) => ({
      id: t.id,
      name: `${t.first_name} ${t.last_name}`,
      birth_date: t.birth_date as string,
      kind: "Trainer" as const,
    })),
  ];
  const birthdaysByDate = birthdaysByDateForRange(birthdayPeople, weeks.flat());

  const prevMonth = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  const todayKey = toDateKey(today);
  const schoolFree = schoolFreeDays(weeks.flat().map(toDateKey));

  // Praesentationsdaten fuer die (clientseitig interaktive) Kalendergrafik
  // vollstaendig serverseitig aufbereiten, damit CalendarGrid keine
  // Geschaeftslogik duplizieren muss.
  const weekRows = weeks.map((week) => ({
    isoWeek: getIsoWeek(week[0]),
    days: week.map((day): DayCell => {
      const dateKey = toDateKey(day);
      const dayEvents = eventsByDate.get(dateKey) ?? [];
      const dayAbsences = absences.filter(
        (a) => a.start_date <= dateKey && dateKey <= a.end_date,
      );
      const dayBirthdays = birthdaysByDate.get(dateKey) ?? [];
      return {
        dateKey,
        dayNumber: day.getDate(),
        inMonth: day.getMonth() + 1 === month,
        isWeekend: day.getDay() === 0 || day.getDay() === 6,
        isToday: dateKey === todayKey,
        holiday: schoolFree.get(dateKey)?.holiday ?? null,
        vacation: schoolFree.get(dateKey)?.vacation ?? null,
        events: dayEvents.map((event) => ({
          id: event.id,
          colorClass: typeStyleByKey.get(event.type) ?? "bg-zinc-600 text-white",
          label: eventLabel(event, totalTrainers ?? 0, typeLabelByKey),
          title: eventTitle(event, totalTrainers ?? 0, typeLabelByKey),
        })),
        absences: dayAbsences.map((absence) => ({
          id: absence.id,
          colorClass: absenceColorByTrainer.get(absence.trainer_id) ?? ABSENCE_COLORS[0],
          label: `${absence.trainers?.first_name ?? ""} ${absence.trainers?.last_name ?? ""}`,
          title: `${absence.trainers?.first_name ?? ""} ${absence.trainers?.last_name ?? ""} abwesend`,
        })),
        birthdays: dayBirthdays.map((birthday) => ({
          key: `${birthday.kind}-${birthday.name}`,
          label: `🎂 ${birthday.name} (${birthday.age})`,
          title: `${birthday.name} (${birthday.kind}) wird ${birthday.age}`,
        })),
      };
    }),
  }));

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <BackButton href="/" />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">Kalender</h1>
          <MonthPicker
            year={year}
            month={month}
            years={selectableYears}
            monthLabels={MONTH_LABELS}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link
            href={`/calendar?year=${prevMonth.year}&month=${prevMonth.month}`}
            className="rounded border border-zinc-300 px-3 py-1.5 dark:border-zinc-700"
          >
            ← Vorheriger Monat
          </Link>
          <Link
            href={`/calendar?year=${today.getFullYear()}&month=${today.getMonth() + 1}`}
            className="rounded border border-zinc-300 px-3 py-1.5 dark:border-zinc-700"
          >
            Heute
          </Link>
          <Link
            href={`/calendar?year=${nextMonth.year}&month=${nextMonth.month}`}
            className="rounded border border-zinc-300 px-3 py-1.5 dark:border-zinc-700"
          >
            Nächster Monat →
          </Link>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
        {(eventTypes ?? []).map((t) => (
          <span key={t.key} className="flex items-center gap-1.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${(typeStyleByKey.get(t.key) ?? "").split(" ")[0]}`}
            />{" "}
            {t.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Geburtstag
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-yellow-400 bg-yellow-100 dark:border-yellow-700 dark:bg-yellow-900/60" />{" "}
          Schulferien / schulfreier Feiertag (Bayern)
        </span>
        {!!absences.length && <span className="text-zinc-400">·</span>}
        {[...new Set(absences.map((a) => a.trainer_id))].map((trainerId) => {
          const absence = absences.find((a) => a.trainer_id === trainerId);
          if (!absence?.trainers) return null;
          return (
            <span key={trainerId} className="flex items-center gap-1.5">
              <span
                className={`h-2.5 w-2.5 rounded-full ${absenceColorByTrainer.get(trainerId)}`}
              />
              {absence.trainers.first_name} {absence.trainers.last_name} abwesend
            </span>
          );
        })}
      </div>

      {!hasVacationData(rangeStart, rangeEnd) && (
        <p className="mb-3 text-xs text-zinc-500">
          Für diesen Zeitraum sind keine oder nicht alle Ferientermine hinterlegt (vorhanden: Sommer
          2024 bis Sommer 2030). Feiertage werden trotzdem angezeigt.
        </p>
      )}

      <div className="overflow-x-auto">
        <div className="min-w-[800px] border border-zinc-200 dark:border-zinc-800">
          <div className="grid grid-cols-[3rem_repeat(7,1fr)] border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800">
            <div className="px-2 py-2" />
            {WEEKDAY_LABELS.map((label, i) => (
              <div
                key={label}
                className={`px-2 py-2 ${i >= 5 ? "bg-slate-50 dark:bg-zinc-900/40" : ""}`}
              >
                {label}
              </div>
            ))}
          </div>

          <CalendarGrid
            weekRows={weekRows}
            canWrite={canWrite}
            seasons={seasons ?? []}
            defaultSeason={defaultSeason}
            eventTypes={creatableEventTypes}
          />
        </div>
      </div>
    </div>
  );
}
