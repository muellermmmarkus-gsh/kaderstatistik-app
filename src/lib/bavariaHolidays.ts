// Schulferien und schulfreie Feiertage in Bayern fuer die Kalenderansicht.
//
// Ferien: amtliche Ferienordnung fuer die Schuljahre 2024/2025 bis 2029/2030
// (Bekanntmachung vom 7. Dezember 2022, BayMBl. 2022 Nr. 747), jeweils erster
// und letzter Ferientag. Spaetere Schuljahre sind noch nicht veroeffentlicht
// und muessen hier ergaenzt werden.
// https://www.gesetze-bayern.de/Content/Document/BayVV_2230_1_1_0_K_13479/true
const SCHOOL_VACATIONS: { name: string; start: string; end: string }[] = [
  { name: "Sommerferien", start: "2024-07-29", end: "2024-09-09" },
  { name: "Herbstferien", start: "2024-10-28", end: "2024-10-31" },
  { name: "Weihnachtsferien", start: "2024-12-23", end: "2025-01-03" },
  { name: "Frühjahrsferien", start: "2025-03-03", end: "2025-03-07" },
  { name: "Osterferien", start: "2025-04-14", end: "2025-04-25" },
  { name: "Pfingstferien", start: "2025-06-10", end: "2025-06-20" },
  { name: "Sommerferien", start: "2025-08-01", end: "2025-09-15" },
  { name: "Herbstferien", start: "2025-11-03", end: "2025-11-07" },
  { name: "Weihnachtsferien", start: "2025-12-22", end: "2026-01-05" },
  { name: "Frühjahrsferien", start: "2026-02-16", end: "2026-02-20" },
  { name: "Osterferien", start: "2026-03-30", end: "2026-04-10" },
  { name: "Pfingstferien", start: "2026-05-26", end: "2026-06-05" },
  { name: "Sommerferien", start: "2026-08-03", end: "2026-09-14" },
  { name: "Herbstferien", start: "2026-11-02", end: "2026-11-06" },
  { name: "Weihnachtsferien", start: "2026-12-24", end: "2027-01-08" },
  { name: "Frühjahrsferien", start: "2027-02-08", end: "2027-02-12" },
  { name: "Osterferien", start: "2027-03-22", end: "2027-04-02" },
  { name: "Pfingstferien", start: "2027-05-18", end: "2027-05-28" },
  { name: "Sommerferien", start: "2027-08-02", end: "2027-09-13" },
  { name: "Herbstferien", start: "2027-11-02", end: "2027-11-05" },
  { name: "Weihnachtsferien", start: "2027-12-24", end: "2028-01-07" },
  { name: "Frühjahrsferien", start: "2028-02-28", end: "2028-03-03" },
  { name: "Osterferien", start: "2028-04-10", end: "2028-04-21" },
  { name: "Pfingstferien", start: "2028-06-06", end: "2028-06-16" },
  { name: "Sommerferien", start: "2028-07-31", end: "2028-09-11" },
  { name: "Herbstferien", start: "2028-10-30", end: "2028-11-03" },
  { name: "Weihnachtsferien", start: "2028-12-23", end: "2029-01-05" },
  { name: "Frühjahrsferien", start: "2029-02-12", end: "2029-02-16" },
  { name: "Osterferien", start: "2029-03-26", end: "2029-04-06" },
  { name: "Pfingstferien", start: "2029-05-22", end: "2029-06-01" },
  { name: "Sommerferien", start: "2029-07-30", end: "2029-09-10" },
  { name: "Herbstferien", start: "2029-10-29", end: "2029-11-02" },
  { name: "Weihnachtsferien", start: "2029-12-24", end: "2030-01-04" },
  { name: "Frühjahrsferien", start: "2030-03-04", end: "2030-03-08" },
  { name: "Osterferien", start: "2030-04-15", end: "2030-04-26" },
  { name: "Pfingstferien", start: "2030-06-11", end: "2030-06-21" },
  { name: "Sommerferien", start: "2030-07-29", end: "2030-09-09" },
];

const VACATIONS_FROM = SCHOOL_VACATIONS[0].start;
const VACATIONS_UNTIL = SCHOOL_VACATIONS[SCHOOL_VACATIONS.length - 1].end;

function key(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Ostersonntag im gregorianischen Kalender (Meeus/Jones/Butcher). */
function easterSunday(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Mittwoch vor dem 23. November. */
function repentanceDay(year: number) {
  const nov22 = new Date(Date.UTC(year, 10, 22));
  return addDays(nov22, -((nov22.getUTCDay() - 3 + 7) % 7));
}

/**
 * Feiertage in Bayern, an denen keine Schule ist. Mariae Himmelfahrt gilt nur in
 * Gemeinden mit ueberwiegend katholischer Bevoelkerung (liegt ohnehin in den
 * Sommerferien); Buss- und Bettag ist kein gesetzlicher Feiertag, aber schulfrei.
 */
function holidaysOfYear(year: number) {
  const easter = easterSunday(year);
  return new Map<string, string>([
    [`${year}-01-01`, "Neujahr"],
    [`${year}-01-06`, "Heilige Drei Könige"],
    [key(addDays(easter, -2)), "Karfreitag"],
    [key(easter), "Ostersonntag"],
    [key(addDays(easter, 1)), "Ostermontag"],
    [`${year}-05-01`, "Tag der Arbeit"],
    [key(addDays(easter, 39)), "Christi Himmelfahrt"],
    [key(addDays(easter, 49)), "Pfingstsonntag"],
    [key(addDays(easter, 50)), "Pfingstmontag"],
    [key(addDays(easter, 60)), "Fronleichnam"],
    [`${year}-08-15`, "Mariä Himmelfahrt"],
    [`${year}-10-03`, "Tag der Deutschen Einheit"],
    [`${year}-11-01`, "Allerheiligen"],
    [key(repentanceDay(year)), "Buß- und Bettag"],
    [`${year}-12-25`, "1. Weihnachtstag"],
    [`${year}-12-26`, "2. Weihnachtstag"],
  ]);
}

/** Feiertage und Ferien fuer die angegebenen Kalendertage ("JJJJ-MM-TT"). */
export function schoolFreeDays(dateKeys: string[]) {
  const holidaysByYear = new Map<number, Map<string, string>>();
  const result = new Map<string, { holiday: string | null; vacation: string | null }>();
  for (const dateKey of dateKeys) {
    const year = Number(dateKey.slice(0, 4));
    const holidays = holidaysByYear.get(year) ?? holidaysOfYear(year);
    holidaysByYear.set(year, holidays);
    result.set(dateKey, {
      holiday: holidays.get(dateKey) ?? null,
      vacation:
        SCHOOL_VACATIONS.find((v) => v.start <= dateKey && dateKey <= v.end)?.name ?? null,
    });
  }
  return result;
}

/** Sind fuer den gesamten Zeitraum amtliche Ferientermine hinterlegt? */
export function hasVacationData(startKey: string, endKey: string) {
  return startKey >= VACATIONS_FROM && endKey <= VACATIONS_UNTIL;
}
