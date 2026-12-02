import { currentAdmin } from "@/lib/admin";
import { SOURCES } from "@/features/update/sources";
import * as cloud from "@/services/cloudUpdate";
import * as local from "@/services/updateService";

/** Everything the Update data page shows. Admins only. On Vercel the files and runs are online (ADR-045). */
export async function GET() {
  if (!(await currentAdmin())) return Response.json({ error: "Only an admin can update data." }, { status: 403 });
  const svc = cloud.CLOUD ? cloud : local;
  const sources = await Promise.all(SOURCES.map(async (s) => ({ id: s.id, title: s.title, folder: s.folder, needs: s.needs, builtAt: await svc.builtAt(s), files: await svc.listFiles(s) })));
  const [job, history] = cloud.CLOUD ? await Promise.all([cloud.currentJob(), cloud.history()]) : [local.currentJob(), (await local.loadHistory()).slice(0, 30)];
  return Response.json({ cloud: cloud.CLOUD, sources, job, history }, { headers: { "Cache-Control": "no-store" } });
}
