import type { Metadata } from "next";

export const metadata: Metadata = { title: "Supervisor Performance | KM Trans Fleet Dashboard" };

// The original dashboard, kept as-is (ADR-003); it loads its data from /api/supervisor.
export default function SupervisorPage() {
  return (
    <iframe
      src="/legacy/supervisor.html"
      title="Supervisor Performance Dashboard"
      className="block h-full w-full border-0"
    />
  );
}
