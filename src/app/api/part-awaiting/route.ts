import { currentUser } from "@/lib/auth";
import { loadHoldData } from "@/services/partAwaitingStore";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const data = await loadHoldData();
  if (!data) {
    return Response.json(
      { error: "No vehicle hold data has been loaded yet. Run the vehicle hold import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
