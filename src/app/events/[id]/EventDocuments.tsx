"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import DeleteConfirmButton from "@/components/DeleteConfirmButton";
import { deleteEventDocument, registerEventDocument } from "./documents/actions";

const MAX_BYTES = 10 * 1024 * 1024; // wie file_size_limit des Buckets (migration_048)

export type EventDocument = {
  id: string;
  file_name: string;
  size_bytes: number | null;
  created_at: string;
};

function formatSize(bytes: number | null) {
  if (bytes == null) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

function extensionOf(name: string) {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return /^[a-z0-9]{1,8}$/.test(ext) ? ext : "bin";
}

export default function EventDocuments({
  eventId,
  teamId,
  canWrite,
  documents,
}: {
  eventId: string;
  teamId: string | null;
  canWrite: boolean;
  documents: EventDocument[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length || !teamId) return;
    setBusy(true);
    setMessage(null);
    const supabase = createClient();
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      if (file.size > MAX_BYTES) {
        errors.push(`${file.name}: größer als 10 MB`);
        continue;
      }
      // Direkt vom Browser in den privaten Bucket (Server-Actions sind auf 4 MB begrenzt).
      const path = `${teamId}/${eventId}/${crypto.randomUUID()}.${extensionOf(file.name)}`;
      const { error } = await supabase.storage
        .from("event-documents")
        .upload(path, file, { contentType: file.type || undefined });
      if (error) {
        errors.push(`${file.name}: Hochladen fehlgeschlagen`);
        continue;
      }
      const result = await registerEventDocument(eventId, {
        path,
        name: file.name,
        mimeType: file.type,
        size: file.size,
      });
      if (result.error) errors.push(`${file.name}: ${result.error}`);
    }

    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    setMessage(errors.length ? errors.join(" · ") : null);
  }

  if (!canWrite && documents.length === 0) return null;

  return (
    <section className="mt-8 mb-8">
      <h2 className="mb-3 font-medium">Dokumente</h2>
      {documents.length > 0 ? (
        <ul className="mb-3 divide-y divide-zinc-100 text-sm dark:divide-zinc-900">
          {documents.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <a
                href={`/events/${eventId}/documents/${doc.id}`}
                target="_blank"
                rel="noopener"
                className="min-w-0 flex-1 truncate underline"
              >
                {doc.file_name}
              </a>
              <span className="text-xs text-zinc-500 tabular-nums">{formatSize(doc.size_bytes)}</span>
              <a
                href={`/events/${eventId}/documents/${doc.id}?download=1`}
                className="text-xs text-zinc-500 underline"
              >
                herunterladen
              </a>
              {canWrite && (
                <form action={deleteEventDocument.bind(null, eventId, doc.id)} className="inline">
                  <DeleteConfirmButton
                    message={`Soll „${doc.file_name}“ wirklich gelöscht werden?`}
                    triggerLabel="löschen"
                    confirmLabel="Dokument löschen"
                    triggerClassName="text-xs text-red-600 underline"
                  />
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-zinc-500">Noch keine Dokumente hochgeladen.</p>
      )}

      {canWrite && (
        <div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.doc,.docx,.xls,.xlsx"
            onChange={(e) => upload(e.target.files)}
            disabled={busy || !teamId}
            className="hidden"
            id={`event-docs-${eventId}`}
          />
          <label
            htmlFor={`event-docs-${eventId}`}
            className={`inline-block cursor-pointer rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700 ${
              busy ? "pointer-events-none opacity-50" : ""
            }`}
          >
            {busy ? "Wird hochgeladen …" : "Dokument hochladen"}
          </label>
          <p className="mt-2 text-xs text-zinc-500">
            z.B. Spielbericht · PDF, Bild, Word oder Excel · max. 10 MB je Datei · nur für Trainer
            des Teams sichtbar
          </p>
          {message && <p className="mt-2 text-sm text-red-600">{message}</p>}
        </div>
      )}
    </section>
  );
}
