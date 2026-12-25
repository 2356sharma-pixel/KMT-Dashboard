import type { Metadata } from "next";

export const metadata: Metadata = { title: "Parts Demand | KM Trans Fleet Dashboard" };

// The user's parts demand dashboard template (ADR-059); it loads its data from /api/demand.
export default function DemandPage() {
  return <iframe src="/legacy/demand.html" title="Parts Demand" className="block h-full w-full border-0" />;
}
