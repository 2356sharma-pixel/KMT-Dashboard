import type { Metadata } from "next";

export const metadata: Metadata = { title: "Vehicle Hold for Parts | KM Trans Fleet Dashboard" };

// The user's Part Awaiting dashboard in the shared look (ADR-021); it loads its data from /api/part-awaiting.
export default function PartAwaitingPage() {
  return <iframe src="/legacy/part-awaiting.html" title="Vehicle Hold for Parts Dashboard" className="block h-full w-full border-0" />;
}
