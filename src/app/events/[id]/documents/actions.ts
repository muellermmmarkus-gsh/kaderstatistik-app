"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, isTrainer } from "@/lib/supabase/profile";

const BUCKET = "event-documents";

/**
 * Traegt ein Dokument ein, das der Browser bereits direkt in den privaten
 * Storage-Bucket hochgeladen hat (direkt, weil Server-Actions auf Vercel
 * hoechstens 4,5 MB annehmen). Schlaegt das Eintragen fehl, wird die Datei
 * wieder entfernt, damit keine verwaisten Dateien liegen bleiben.
 */
export async function registerEventDocument(
  eventId: string,
  file: { path: string; name: string; mimeType: string; size: number },
): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile?.teamId || !(await isTrainer())) return { error: "Keine Berechtigung." };

  const supabase = await createClient();
  if (!file.path.startsWith(`${profile.teamId}/${eventId}/`)) {
    return { error: "Ungültiger Speicherort." };
  }

  const { error } = await supabase.from("event_documents").insert({
    event_id: eventId,
    file_name: file.name.slice(0, 200),
    storage_path: file.path,
    mime_type: file.mimeType || null,
    size_bytes: file.size,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([file.path]);
    return { error: "Dokument konnte nicht gespeichert werden." };
  }

  revalidatePath(`/events/${eventId}`);
  return {};
}

export async function deleteEventDocument(eventId: string, documentId: string) {
  if (!(await isTrainer())) return;
  const supabase = await createClient();

  const { data: doc } = await supabase
    .from("event_documents")
    .select("storage_path")
    .eq("id", documentId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!doc) return;

  await supabase.storage.from(BUCKET).remove([doc.storage_path]);
  await supabase.from("event_documents").delete().eq("id", documentId);

  revalidatePath(`/events/${eventId}`);
}
