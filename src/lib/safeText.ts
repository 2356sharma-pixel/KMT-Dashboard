// The legacy dashboards (public/legacy) build HTML from Excel text with innerHTML. So that a cell can never become
// code (<img onerror=…>, or a quote that breaks out of an attribute), the characters that open tags or close quotes
// become look-alikes in every string and object key before the data leaves the server.
const LOOK_ALIKE: Record<string, string> = { "<": "‹", ">": "›", '"': "″", "'": "’" };
const clean = (s: string) => s.replace(/[<>"']/g, (c) => LOOK_ALIKE[c]);

export function safeForHtml<T>(v: T): T {
  if (typeof v === "string") return clean(v) as T;
  if (Array.isArray(v)) return v.map(safeForHtml) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), safeForHtml(x)])) as T;
  return v;
}
