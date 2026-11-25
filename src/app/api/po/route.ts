import { safeForHtml } from "@/lib/safeText";
import { currentUser } from "@/lib/auth";
import { loadPoData } from "@/services/poStore";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const data = await loadPoData();
  if (!data) {
    return Response.json(
      { error: "No PO data has been loaded yet. Run the PO import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(safeForHtml(data), { headers: { "Cache-Control": "no-store" } });
}
