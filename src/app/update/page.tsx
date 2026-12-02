import type { Metadata } from "next";
import { Hero } from "@/components/ui";
import { UpdatePanel } from "@/features/update/UpdatePanel";
import { CLOUD } from "@/services/cloudUpdate";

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
            {CLOUD ? (
              <>Upload or replace a dashboard&apos;s Excel files, then press <b>Update dashboard</b>. A replaced file is kept as a backup; if an update fails, the dashboard keeps its previous data.</>
            ) : (
              <>Change the Excel files in a dashboard&apos;s folder here (or directly in the folder on this PC), then press <b>Update dashboard</b>. A replaced file is kept in the folder&apos;s <b>_old</b> backup; if an update fails, the dashboard keeps its previous data.</>
            )}
          </p>
          </div>
        </Hero>
        <UpdatePanel />
      </div>
    </div>
  );
}
