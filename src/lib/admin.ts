import { currentUser, isAdmin } from "@/lib/auth";
import { loadUsers } from "@/services/userStore";

/** The signed-in admin's username, or null (not signed in, or a viewer). Read from the account file on every call. */
export async function currentAdmin() {
  const name = await currentUser();
  if (!name) return null;
  return isAdmin((await loadUsers()).find((u) => u.username === name)) ? name : null;
}

/** The Vercel copy is a read-only snapshot published from the office PC (ADR-043): no uploads or imports there. */
export const READ_ONLY = !!process.env.VERCEL;
export const READ_ONLY_MSG = "This online copy is read-only. Data is updated on the office PC and published from there.";
/** Where admins update data: the office PC, reachable inside the office network only (ADR-042). */
export const OFFICE_UPDATE_URL = "http://MAINTENANCE1:3000/update";

/** Changes must come from this site's own pages (the session cookie is also SameSite=Lax). */
// Compared with the Host the browser used: req.url carries the server's own address (localhost), so a page opened as
// http://<pc-name>:3000 or http://<pc-ip>:3000 from another office PC was refused. A cross-site page cannot fake Host.
export const sameOrigin = (req: Request) => {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false; // "null" or a malformed origin
  }
};
