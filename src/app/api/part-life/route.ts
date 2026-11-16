import { loadPartLifeIndex } from "@/services/partLifeStore";

export async function GET() {
  const index = await loadPartLifeIndex();
  if (!index) {
    return Response.json(
      { error: "No Part Life data has been loaded yet. Run the Part Life import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(index, { headers: { "Cache-Control": "no-store" } });
}
