// Vercel function: real airport weather for the page. The Aviation Weather Center does not allow
// browsers to read it directly.
//   GET /api/weather?ids=RJCC,ESSA                       -> latest report of each
//   GET /api/weather?first=RJCC&since=1766…&until=1767…  -> the first snow in between, or null
import { now, firstSnow } from "./metar.js";

export default async function handler(req, res) {
  const q = new URL(req.url, "http://x").searchParams;
  const ok = (s) => /^[A-Z][A-Z0-9]{3}$/.test(s);
  try {
    if (q.has("first")) {
      const [s, a, b] = [q.get("first"), Number(q.get("since")), Number(q.get("until"))];
      if (!ok(s) || !Number.isInteger(a) || !Number.isInteger(b)) return res.status(400).json({ error: "Send first, since and until." });
      const hit = await firstSnow(s, a, b);
      res.setHeader?.("Cache-Control", "s-maxage=120");
      return res.status(200).json(hit);
    }
    const ids = [...new Set((q.get("ids") ?? "").split(","))];
    if (!ids.length || ids.length > 60 || !ids.every(ok)) return res.status(400).json({ error: "Send up to 60 airport codes." });
    const list = await now(ids);
    res.setHeader?.("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    return res.status(200).json(list);
  } catch (e) {
    return res.status(502).json({ error: e instanceof Error ? e.message : String(e) });
  }
}
