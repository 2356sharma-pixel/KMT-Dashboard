import { currentAdmin, READ_ONLY, READ_ONLY_MSG } from "@/lib/admin";
import { SOURCES } from "@/features/update/sources";
import { builtAt, currentJob, listFiles, loadHistory } from "@/services/updateService";

/** Everything the Update data page shows. Admins only. */
export async function GET() {
  if (READ_ONLY) return Response.json({ error: READ_ONLY_MSG }, { status: 403 });
  if (!(await currentAdmin())) return Response.json({ error: "Only an admin can update data." }, { status: 403 });
  const sources = await Promise.all(SOURCES.map(async (s) => ({ id: s.id, title: s.title, folder: s.folder, needs: s.needs, builtAt: await builtAt(s), files: await listFiles(s) })));
  return Response.json({ sources, job: currentJob(), history: (await loadHistory()).slice(0, 30) }, { headers: { "Cache-Control": "no-store" } });
}
