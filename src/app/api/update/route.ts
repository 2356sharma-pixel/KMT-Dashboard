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
  // online uploads need the Blob store and the GitHub token (ADR-045); without them the page says so instead of failing later
  const missing = cloud.CLOUD ? [!process.env.BLOB_READ_WRITE_TOKEN && "Blob storage", !process.env.GITHUB_TOKEN && "GITHUB_TOKEN"].filter(Boolean) : [];
  return Response.json({ cloud: cloud.CLOUD, missing, sources, job, history }, { headers: { "Cache-Control": "no-store" } });
}
