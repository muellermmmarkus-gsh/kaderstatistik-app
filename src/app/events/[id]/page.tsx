import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, isTrainer } from "@/lib/supabase/profile";
import { saveAttendance, saveAttendanceAndOpenFieldPlan, saveAttendanceAndReturn } from "./actions";
import BackButton from "@/components/BackButton";
import SaveNotice from "@/components/SaveNotice";
import SavedQueryNotice from "@/components/SavedQueryNotice";
import EventDetailActions from "./EventDetailActions";
import FieldPlanButton from "./FieldPlanButton";
import SeasonSelect from "./SeasonSelect";
import BulkCheckButton from "./BulkCheckButton";
import TriStateRegistration from "./TriStateRegistration";
import RegistrationCount from "./RegistrationCount";
import EventTimeSelect from "./EventTimeSelect";
import ShirtNumberGuard from "./ShirtNumberGuard";
import EventDocuments from "./EventDocuments";
import { getShirtNumbers, SHIRT_NUMBER_MAX } from "@/lib/shirtNumbers";
import { ownSideOf } from "@/app/results/teams";
import { eventTypeLabel, loadEventTypeLabels, loadTrainingTypeKeys } from "@/lib/eventTypes";

const SHIRT_NUMBERS = Array.from({ length: SHIRT_NUMBER_MAX }, (_, i) => i + 1);

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: event }, typeLabels, trainingTypes] = await Promise.all([
    supabase
      .from("events")
      .select("id, type, event_date, opponent, event_time, location, label, season")
      .eq("id", id)
      .is("deleted_at", null)
      .single(),
    loadEventTypeLabels(supabase),
    loadTrainingTypeKeys(supabase),
  ]);

  if (!event) notFound();
  // Training und eigene Terminarten "wie Training" (z.B. Hallentraining)
  const isTraining = trainingTypes.includes(event.type);

  const [
    { data: players },
    { data: attendance },
    { data: assessments },
    { data: goals },
    { data: trainers },
    { data: trainerAttendance },
    { data: seasons },
    { data: documents },
    canWrite,
    profile,
  ] = await Promise.all([
    supabase
      .from("players")
      .select("id, first_name, last_name")
      .eq("active", true)
      .order("last_name"),
    supabase
      .from("attendance")
      .select("player_id, present, excused, registered, registered_tentative, is_captain, is_goalkeeper")
      .eq("event_id", id),
    supabase
      .from("attendance_assessments")
      .select("player_id, performance, motivation, discipline, player_notes")
      .eq("event_id", id),
    supabase.from("goals").select("player_id, goal_count").eq("event_id", id),
    supabase
      .from("trainers")
      .select("id, first_name, last_name")
      .eq("active", true)
      .order("last_name"),
    supabase
      .from("trainer_attendance")
      .select("trainer_id, present, confirmed")
      .eq("event_id", id),
    supabase.from("seasons").select("name").order("name", { ascending: false }),
    supabase
      .from("event_documents")
      .select("id, file_name, size_bytes, created_at")
      .eq("event_id", id)
      .order("created_at"),
    isTrainer(),
    getCurrentProfile(),
  ]);

  const isGame = event.type === "game";
  // Turniere zeigen dieselben Spalten wie Spiele (Tore dort per Eingabe statt Live-Ergebnis).
  const isMatch = isGame || event.type === "tournament";

  // Bei Spielen: Rueckennummern (ggf. Voreinstellung aus dem letzten Spiel)
  // und Tore ausschliesslich aus den Live-Ergebnis-Eintraegen.
  const shirtNumbers = isMatch
    ? await getShirtNumbers(supabase, id, event.event_date)
    : { numbers: new Map<string, number>(), isPreset: false };
  const liveGoalsByPlayer = new Map<string, number>();
  if (isGame) {
    const { data: result } = await supabase
      .from("match_results")
      .select("team_a, match_goal_entries(team, kind, player_id)")
      .eq("event_id", id)
      .maybeSingle();
    if (result) {
      const ownSide = ownSideOf(
        result.team_a as string,
        (await getCurrentProfile())?.teamMatchName ?? "",
      );
      for (const e of result.match_goal_entries ?? []) {
        if (e.team === ownSide && e.kind === "goal" && e.player_id) {
          liveGoalsByPlayer.set(e.player_id, (liveGoalsByPlayer.get(e.player_id) ?? 0) + 1);
        }
      }
    }
  }

  const presentByPlayer = new Map(
    attendance?.map((a) => [a.player_id, a.present]),
  );
  const excusedByPlayer = new Map(
    attendance?.map((a) => [a.player_id, a.excused]),
  );
  const registeredByPlayer = new Map(
    attendance?.map((a) => [a.player_id, a.registered]),
  );
  const tentativeByPlayer = new Map(
    attendance?.map((a) => [a.player_id, a.registered && a.registered_tentative]),
  );
  const captainByPlayer = new Map(attendance?.map((a) => [a.player_id, a.is_captain]));
  const goalkeeperByPlayer = new Map(attendance?.map((a) => [a.player_id, a.is_goalkeeper]));
  const performanceByPlayer = new Map(
    assessments?.map((a) => [a.player_id, a.performance]),
  );
  const motivationByPlayer = new Map(
    assessments?.map((a) => [a.player_id, a.motivation]),
  );
  const disciplineByPlayer = new Map(
    assessments?.map((a) => [a.player_id, a.discipline]),
  );
  const notesByPlayer = new Map(
    assessments?.map((a) => [a.player_id, a.player_notes]),
  );
  const goalsByPlayer = new Map(
    goals?.map((g) => [g.player_id, g.goal_count]),
  );
  const presentByTrainer = new Map(
    trainerAttendance?.map((a) => [a.trainer_id, a.present]),
  );
  const confirmedByTrainer = new Map(
    trainerAttendance?.map((a) => [a.trainer_id, a.confirmed]),
  );

  const playerIds = players?.map((p) => p.id) ?? [];
  const trainerIds = trainers?.map((t) => t.id) ?? [];
  const save = saveAttendance.bind(null, id, playerIds, trainerIds);
  const saveAndBack = saveAttendanceAndReturn.bind(null, id, playerIds, trainerIds);
  const saveAndOpenFieldPlan = saveAttendanceAndOpenFieldPlan.bind(null, id, playerIds, trainerIds);

  const hasGoals = event.type === "game" || event.type === "tournament";
  // Spiele/Turniere: "Angemeldet" (steuert die Aufstellung); Trainings: "Zugesagt"
  // (gleiches Feld attendance.registered, Info in der Trainingsplanung).
  const showRegistered = isMatch || isTraining;
  const registeredLabel = isTraining ? "Zugesagt" : "Angemeldet";
  // Summe im Spaltenkopf (nur aktive Spieler, die in der Tabelle stehen)
  const activeIds = new Set(players?.map((p) => p.id) ?? []);
  const registeredCounts = {
    total: [...registeredByPlayer].filter(([pid, r]) => r && activeIds.has(pid)).length,
    tentative: isTraining
      ? [...tentativeByPlayer].filter(([pid, t]) => t && activeIds.has(pid)).length
      : 0,
  };
  // Bewertungen sind nur fuer Trainer sichtbar (Datenschutz, siehe migration_031).
  const showAssessment = isTraining && canWrite;

  const playerColSpan =
    2 +
    (isMatch ? 3 : 0) +
    (showRegistered ? 1 : 0) +
    (isTraining ? 1 : 0) +
    (hasGoals ? 1 : 0) +
    (showAssessment ? 4 : 0);

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <BackButton href="/events" />
      <SavedQueryNotice />
      <h1 className="mb-1 text-xl font-semibold">
        {eventTypeLabel(typeLabels, event.type)} – {event.event_date}
      </h1>
      <p className="mb-6 text-sm text-zinc-500">
        {canWrite ? (
          <SeasonSelect eventId={event.id} season={event.season} seasons={(seasons ?? []).map((s) => s.name)} />
        ) : (
          <>Saison {event.season}</>
        )}
        {event.opponent ? ` · gegen ${event.opponent}` : ""}
        {canWrite ? (
          <>
            {" · "}
            <EventTimeSelect eventId={event.id} time={event.event_time} />
          </>
        ) : event.event_time ? (
          ` · ${event.event_time.slice(0, 5)} Uhr`
        ) : (
          ""
        )}
        {event.location ? ` · ${event.location}` : ""}
        {/* Bezeichnung nur, wenn sie nicht ohnehin der Terminart entspricht */}
        {event.label && event.label !== eventTypeLabel(typeLabels, event.type) ? ` · ${event.label}` : ""}
      </p>

      {/* Das Formular beginnt schon hier, damit "Zum Trainingsplatzplan" ungespeicherte
          Aenderungen erkennt und auf Wunsch mitspeichert (siehe FieldPlanButton). */}
      <form action={save}>
      {isTraining && (
        <div className="mb-6 flex flex-wrap gap-3">
          <Link
            href={`/trainings/${event.id}`}
            className="inline-block rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700"
          >
            Zum Trainingsplan
          </Link>
          <FieldPlanButton
            canWrite={canWrite}
            href={`/field-planning?date=${event.event_date}`}
            saveAndOpen={saveAndOpenFieldPlan}
          />
        </div>
      )}

      {(event.type === "game" || event.type === "tournament") && (
        <Link
          href={`/events/${event.id}/lineup`}
          className="mb-6 inline-block rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700"
        >
          Aufstellung
        </Link>
      )}

      {!canWrite && (
        <p className="mb-6 text-sm text-zinc-500">
          Du hast Nur-Lese-Zugriff. Änderungen können nur Trainer vornehmen.
        </p>
      )}

        {isMatch && canWrite && <ShirtNumberGuard />}
        <section className="mb-8">
          <h2 className="mb-3 font-medium">Spieler</h2>
          {isGame && (
            <p className="mb-3 text-sm text-zinc-500">
              Tore werden über{" "}
              <Link href={`/results/live/${event.id}`} className="underline">
                Live-Ergebnis
              </Link>{" "}
              erfasst.
              {canWrite && shirtNumbers.isPreset &&
                " Die Rückennummern sind aus dem letzten Spiel übernommen – mit Speichern werden sie für dieses Spiel festgelegt."}
            </p>
          )}
          {!isGame && isMatch && canWrite && shirtNumbers.isPreset && (
            <p className="mb-3 text-sm text-zinc-500">
              Die Rückennummern sind aus dem letzten Spiel bzw. Turnier übernommen – mit Speichern
              werden sie für dieses Turnier festgelegt.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 align-bottom dark:border-zinc-800">
                  <th className="py-2">Spieler</th>
                  {isMatch && <th className="py-2">Rückennr.</th>}
                  {showRegistered && (
                    <th className="py-2 pr-2">
                      {canWrite && isMatch && (
                        <BulkCheckButton target="registered" label="Alle angemeldet" />
                      )}
                      {registeredLabel}
                      <RegistrationCount initial={registeredCounts} />
                    </th>
                  )}
                  <th className="py-2 pr-2">
                    {canWrite && isMatch && (
                      <BulkCheckButton target="present" label="Alle angemeldeten anwesend" />
                    )}
                    Anwesend
                  </th>
                  {isTraining && <th className="py-2">Entschuldigt</th>}
                  {hasGoals && <th className="py-2">Tore</th>}
                  {isMatch && <th className="py-2 pl-2">Kapitän</th>}
                  {isMatch && <th className="py-2 pl-2">Torwart</th>}
                  {showAssessment && (
                    <>
                      <th className="py-2">Leistung</th>
                      <th className="py-2">Motivation</th>
                      <th className="py-2">Disziplin</th>
                      <th className="py-2">Notizen</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {players?.map((player) => (
                  <tr
                    key={player.id}
                    className="border-b border-zinc-100 dark:border-zinc-900"
                  >
                    <td className="py-2 whitespace-nowrap">
                      {player.first_name} {player.last_name}
                    </td>
                    {isMatch && (
                      <td className="py-2">
                        <select
                          name={`shirt_${player.id}`}
                          aria-label={`Rückennummer ${player.first_name} ${player.last_name}`}
                          defaultValue={shirtNumbers.numbers.get(player.id) ?? ""}
                          disabled={!canWrite}
                          className="rounded border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
                        >
                          <option value="">–</option>
                          {SHIRT_NUMBERS.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}
                    {showRegistered && (
                      <td className="py-2">
                        {isTraining ? (
                          <TriStateRegistration
                            playerId={player.id}
                            playerName={`${player.first_name} ${player.last_name}`}
                            initial={
                              tentativeByPlayer.get(player.id)
                                ? "tentative"
                                : registeredByPlayer.get(player.id)
                                  ? "yes"
                                  : "none"
                            }
                            disabled={!canWrite}
                          />
                        ) : (
                          <input
                            type="checkbox"
                            name={`registered_player_${player.id}`}
                            defaultChecked={registeredByPlayer.get(player.id) ?? false}
                            disabled={!canWrite}
                            className="h-4 w-4"
                          />
                        )}
                      </td>
                    )}
                    <td className="py-2">
                      <input
                        type="checkbox"
                        name={`present_player_${player.id}`}
                        defaultChecked={presentByPlayer.get(player.id) ?? false}
                        disabled={!canWrite}
                        className="h-4 w-4"
                      />
                    </td>
                    {isTraining && (
                      <td className="py-2">
                        <input
                          type="checkbox"
                          name={`excused_player_${player.id}`}
                          defaultChecked={excusedByPlayer.get(player.id) ?? false}
                          disabled={!canWrite}
                          className="h-4 w-4"
                        />
                      </td>
                    )}
                    {isGame && (
                      <td className="py-2 pl-2 tabular-nums">
                        {liveGoalsByPlayer.get(player.id) ?? 0}
                      </td>
                    )}
                    {hasGoals && !isGame && (
                      <td className="py-2">
                        <input
                          type="number"
                          min={0}
                          name={`goals_${player.id}`}
                          defaultValue={goalsByPlayer.get(player.id) ?? 0}
                          disabled={!canWrite}
                          className="w-16 rounded border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </td>
                    )}
                    {isMatch && (
                      <td className="py-2 pl-2">
                        <input
                          type="checkbox"
                          name={`captain_player_${player.id}`}
                          aria-label={`${player.first_name} ${player.last_name} ist Kapitän`}
                          defaultChecked={captainByPlayer.get(player.id) ?? false}
                          disabled={!canWrite}
                          className="h-4 w-4"
                        />
                      </td>
                    )}
                    {isMatch && (
                      <td className="py-2 pl-2">
                        <input
                          type="checkbox"
                          name={`goalkeeper_player_${player.id}`}
                          aria-label={`${player.first_name} ${player.last_name} ist Torwart`}
                          defaultChecked={goalkeeperByPlayer.get(player.id) ?? false}
                          disabled={!canWrite}
                          className="h-4 w-4"
                        />
                      </td>
                    )}
                    {showAssessment && (
                      <>
                        <td className="py-2">
                          <select
                            name={`performance_${player.id}`}
                            defaultValue={performanceByPlayer.get(player.id) ?? ""}
                            disabled={!canWrite}
                            className="rounded border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
                          >
                            <option value="">–</option>
                            <option value="stark">stark</option>
                            <option value="mittel">mittel</option>
                            <option value="schwach">schwach</option>
                          </select>
                        </td>
                        <td className="py-2">
                          <select
                            name={`motivation_${player.id}`}
                            defaultValue={motivationByPlayer.get(player.id) ?? ""}
                            disabled={!canWrite}
                            className="rounded border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
                          >
                            <option value="">–</option>
                            <option value="hoch">hoch</option>
                            <option value="mittel">mittel</option>
                            <option value="niedrig">niedrig</option>
                          </select>
                        </td>
                        <td className="py-2">
                          <select
                            name={`discipline_${player.id}`}
                            defaultValue={disciplineByPlayer.get(player.id) ?? ""}
                            disabled={!canWrite}
                            className="rounded border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
                          >
                            <option value="">–</option>
                            <option value="sehr gut">sehr gut</option>
                            <option value="mittel">mittel</option>
                            <option value="gering">gering</option>
                          </select>
                        </td>
                        <td className="py-2">
                          <input
                            type="text"
                            name={`notes_${player.id}`}
                            maxLength={50}
                            defaultValue={notesByPlayer.get(player.id) ?? ""}
                            disabled={!canWrite}
                            className="w-40 rounded border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
                          />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
                {!players?.length && (
                  <tr>
                    <td colSpan={playerColSpan} className="py-4 text-zinc-500">
                      Keine aktiven Spieler vorhanden.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mb-8">
          <h2 className="mb-3 font-medium">Trainer</h2>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th className="py-2">Trainer</th>
                <th className="py-2">Zugesagt</th>
                <th className="py-2">Anwesend</th>
              </tr>
            </thead>
            <tbody>
              {trainers?.map((trainer) => (
                <tr
                  key={trainer.id}
                  className="border-b border-zinc-100 dark:border-zinc-900"
                >
                  <td className="py-2">
                    {trainer.first_name} {trainer.last_name}
                  </td>
                  <td className="py-2">
                    <input
                      type="checkbox"
                      name={`confirmed_trainer_${trainer.id}`}
                      defaultChecked={confirmedByTrainer.get(trainer.id) ?? false}
                      disabled={!canWrite}
                      className="h-4 w-4"
                    />
                  </td>
                  <td className="py-2">
                    <input
                      type="checkbox"
                      name={`present_trainer_${trainer.id}`}
                      defaultChecked={presentByTrainer.get(trainer.id) ?? false}
                      disabled={!canWrite}
                      className="h-4 w-4"
                    />
                  </td>
                </tr>
              ))}
              {!trainers?.length && (
                <tr>
                  <td colSpan={3} className="py-4 text-zinc-500">
                    Keine aktiven Trainer vorhanden.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <EventDetailActions
          canWrite={canWrite}
          hasContent={!!players?.length || !!trainers?.length}
          saveAndBack={saveAndBack}
          backHref="/events"
        />
        <SaveNotice />
      </form>

      {/* Ausserhalb des Anwesenheits-Formulars: Formulare duerfen nicht verschachtelt sein. */}
      <EventDocuments
        eventId={event.id}
        teamId={profile?.teamId ?? null}
        canWrite={canWrite}
        documents={documents ?? []}
      />
    </div>
  );
}
