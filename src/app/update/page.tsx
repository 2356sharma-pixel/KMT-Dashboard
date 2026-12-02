import type { Metadata } from "next";
import { Hero, panel } from "@/components/ui";
import { OFFICE_UPDATE_URL, READ_ONLY } from "@/lib/admin";
import { UpdatePanel } from "@/features/update/UpdatePanel";

export const metadata: Metadata = { title: "Update data | KM Trans Fleet Dashboard" };

// Admins only: the API refuses everyone else, and the panel shows that message.
export default function UpdatePage() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-[18px] p-3 sm:p-[18px]">
        <Hero>
          <div>
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.4px] sm:text-[26px]">Update data</h1>
          <p className="mt-1 max-w-[80ch] text-[13px] opacity-85">
            {READ_ONLY ? (
              "Dashboard data is updated from the Excel files on the office PC."
            ) : (
              <>Change the Excel files in a dashboard&apos;s folder here (or directly in the folder on this PC), then press <b>Update dashboard</b>. A replaced file is kept in the folder&apos;s <b>_old</b> backup; if an update fails, the dashboard keeps its previous data.</>
            )}
          </p>
          </div>
        </Hero>
        {READ_ONLY ? (
          // the online copy cannot keep files or run imports (ADR-043): send admins to the office PC
          <section className={panel}>
            <h2 className="text-[16px] font-semibold">Updates are made on the office PC</h2>
            <p className="mt-1.5 max-w-[70ch] text-[13px] text-muted">
              This online copy is read-only. On a computer in the office, open the office dashboard, upload the Excel files and press
              <b> Update dashboard</b> there. The new data appears here once it is published from the office PC (git push).
            </p>
            <a href={OFFICE_UPDATE_URL} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-[14px] font-semibold text-ink-text hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              Open the office dashboard ›
            </a>
            <p className="mt-2 text-[12px] text-muted">{OFFICE_UPDATE_URL} works only inside the office network.</p>
          </section>
        ) : (
          <UpdatePanel />
        )}
      </div>
    </div>
  );
}
