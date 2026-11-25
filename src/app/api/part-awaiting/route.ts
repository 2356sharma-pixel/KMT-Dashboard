import { safeForHtml } from "@/lib/safeText";
import { holdConsumption } from "@/features/part-awaiting/consumption";
import { currentUser } from "@/lib/auth";
import { loadHoldData } from "@/services/partAwaitingStore";
import { loadPoData } from "@/services/poStore";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const [data, po] = await Promise.all([loadHoldData(), loadPoData()]);
  if (!data) {
    return Response.json(
      { error: "No vehicle hold data has been loaded yet. Run the vehicle hold import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  // c = the part's 90-day consumption from the PO Dashboard (null when the part is not in the stock ledger)
  const c = po ? holdConsumption(data.rows, po.parts) : null;
  return Response.json(
    safeForHtml({ ...data, rows: c ? data.rows.map((r, i) => ({ ...r, c: c[i] })) : data.rows, cons: po && { from: po.meta.w0, to: po.meta.pe } }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
