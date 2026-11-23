import { currentUser, isAdmin } from "@/lib/auth";
import { loadUsers } from "@/services/userStore";

/** The signed-in admin's username, or null (not signed in, or a viewer). Read from the account file on every call. */
export async function currentAdmin() {
  const name = await currentUser();
  if (!name) return null;
  return isAdmin((await loadUsers()).find((u) => u.username === name)) ? name : null;
}

/** Changes must come from this site's own pages (the session cookie is also SameSite=Lax). */
export const sameOrigin = (req: Request) => {
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin;
};
