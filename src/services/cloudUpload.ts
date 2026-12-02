// Excel upload on the hosted site (ADR-045). Vercel functions take at most 4.5 MB per request and Part Life workbooks are
// ~70 MB, so the browser sends the file straight to the Blob store: (1) it asks this route for a one-time upload token,
// which is only issued for a valid name in the dashboard's own folder; (2) after the upload it reports back here, and the
// replaced workbook is moved to _old/ and the upload is recorded in the history.
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import path from "node:path";
import { MAX_UPLOAD_BYTES, safeXlsxName, type Source } from "@/features/update/sources";
import { addUploadHistory, backup, del, exists, listFiles } from "./cloudUpdate";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const bad = (error: string) => Response.json({ error }, { status: 400 });

/** Where an upload goes: next to the file it replaces, else the folder root. */
function place(s: Source, name: string, replace: string | null) {
  const dir = replace && path.posix.dirname(replace) !== "." ? `${path.posix.dirname(replace)}/` : "";
  return { pathname: `${s.folder}/${dir}${name}`, old: replace ? `${s.folder}/${replace}` : null };
}

/** Checks an upload before a token is issued: a real .xlsx name, the replaced file exists, nothing else gets overwritten. */
async function check(s: Source, fileName: string, replace: string | null) {
  const name = safeXlsxName(fileName);
  if (!name) return { error: "Only Excel .xlsx files can be uploaded." };
  if (replace && !(await listFiles(s)).some((f) => f.rel === replace)) return { error: "The file to replace is no longer there. Refresh the page." };
  const p = place(s, name, replace);
  if (p.pathname !== p.old && (await exists(p.pathname))) return { error: `${name} is already there. Use Replace on that file instead.` };
  return p;
}

export async function cloudUpload(req: Request, s: Source, admin: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return bad("File storage is not connected to this site yet (Vercel → Storage → Blob).");
  const body = (await req.json().catch(() => null)) as (HandleUploadBody & { type: string }) | { type: "kmt.uploaded"; name: string; replace: string | null } | null;
  if (!body) return bad("Bad request.");

  if (body.type === "kmt.uploaded") {
    const name = safeXlsxName(body.name);
    if (!name) return bad("Only Excel .xlsx files can be uploaded.");
    const { pathname, old } = place(s, name, body.replace);
    if (!(await exists(pathname))) return bad("The upload did not arrive. Try again.");
    if (old && old !== pathname && (await exists(old))) {
      await backup(old);
      await del(old);
    }
    const rel = pathname.slice(s.folder.length + 1);
    await addUploadHistory({ at: new Date().toISOString(), by: admin, source: s.id, action: "upload", ok: true, detail: body.replace ? `${rel} (replaced ${body.replace})` : rel });
    return Response.json({ ok: true, saved: rel });
  }

  try {
    const result = await handleUpload({
      body: body as HandleUploadBody,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const { name, replace } = JSON.parse(clientPayload ?? "{}") as { name?: string; replace?: string | null };
        const t = await check(s, name ?? "", replace ?? null);
        if ("error" in t) throw new Error(t.error);
        if (pathname !== t.pathname) throw new Error("Upload refused: unexpected file name.");
        // overwriting the replaced file in place: keep a copy first
        if (t.old === t.pathname) await backup(t.old);
        return { allowedContentTypes: [XLSX], maximumSizeInBytes: MAX_UPLOAD_BYTES, addRandomSuffix: false, allowOverwrite: t.old === t.pathname };
      },
    });
    return Response.json(result);
  } catch (e) {
    return bad((e as Error).message);
  }
}
