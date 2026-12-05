import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Oeffnet ein Termin-Dokument. Der Bucket ist privat: hier wird nach der
 * Berechtigungspruefung (RLS) ein signierter Link erzeugt, der nur 60 Sekunden
 * gilt, und dorthin weitergeleitet. ?download=1 laedt die Datei herunter.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/events/[id]/documents/[docId]">) {
  const { id, docId } = await ctx.params;
  const supabase = await createClient();

  const { data: doc } = await supabase
    .from("event_documents")
    .select("storage_path, file_name")
    .eq("id", docId)
    .eq("event_id", id)
    .maybeSingle();
  if (!doc) return new NextResponse("Dokument nicht gefunden.", { status: 404 });

  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data } = await supabase.storage
    .from("event-documents")
    .createSignedUrl(doc.storage_path, 60, download ? { download: doc.file_name } : undefined);
  if (!data?.signedUrl) return new NextResponse("Dokument nicht verfügbar.", { status: 404 });

  return NextResponse.redirect(data.signedUrl);
}
