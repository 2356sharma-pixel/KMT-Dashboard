import { loadPoData } from "@/services/poStore";

export async function GET() {
  const data = await loadPoData();
  if (!data) {
    return Response.json(
      { error: "No PO data has been loaded yet. Run the PO import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
