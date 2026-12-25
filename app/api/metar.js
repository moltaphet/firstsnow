// The one public read this project uses: airport weather reports from the U.S. Aviation Weather
// Center. The contract builds the same URL and applies the same snow rule (SnowProof.sol).
export const API = "https://aviationweather.gov/api/data/metar";
export const RESOLVES = [{ keyName: "raw", parseType: "", parsePath: "$[0].rawOb" }];
export const MAX_AGE = 20 * 86400; // the contract's limit, in seconds

const two = (n) => String(n).padStart(2, "0");
/** Unix seconds as YYYYMMDD_HHMM. */
export const stamp = (at) => {
  const d = new Date(at * 1000);
  return `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}_${two(d.getUTCHours())}${two(d.getUTCMinutes())}`;
};
export const url = (station, at) => `${API}?ids=${station}&format=json&date=${stamp(at)}`;

const STATION = /^[A-Z][A-Z0-9]{3}$/;
/** A readable complaint about a proof request, or "" if it is fine. */
export function check(b) {
  if (!STATION.test(b?.station ?? "")) return "station must be a four-letter airport code.";
  if (!Number.isInteger(b.at) || b.at % 60) return "at must be a whole minute in unix seconds.";
  const age = Date.now() / 1000 - b.at;
  if (age < 0 || age > MAX_AGE) return "The report must be from the last 20 days.";
  if (!/^0x[0-9a-fA-F]{40}$/.test(b.recipient ?? "")) return "recipient must be an address.";
  return "";
}

const PARTS = new Set(["SN", "SH", "TS", "FZ", "RA", "DZ", "SG", "PL", "GS", "GR", "IC", "UP"]);
/** Falling snow in the observed part of a report; same rule as SnowProof.hasSnow. */
export function hasSnow(raw) {
  for (const w of raw.split(" ").slice(2)) {
    if (["RMK", "TEMPO", "BECMG", "NOSIG"].includes(w)) return false;
    const t = w.replace(/^[+-]/, "");
    if (t.length < 2 || t.length > 8 || t.length % 2) continue;
    const parts = t.match(/../g);
    if (parts.includes("SN") && parts.every((p) => PARTS.has(p))) return true;
  }
  return false;
}

/** The minute written inside a report, as unix seconds, using `near` for the month. 0 if unreadable. */
export function reportTime(raw, station, near) {
  const m = raw.match(/^(?:METAR|SPECI) (?:COR )?([A-Z0-9]{4}) (\d\d)(\d\d)(\d\d)Z /);
  if (!m || m[1] !== station) return 0;
  const d = new Date(near * 1000);
  // A report just before midnight can be filed under the next day, and the month with it.
  for (const back of [0, 1, -1]) {
    const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, +m[2], +m[3], +m[4]) / 1000;
    if (Math.abs(t - near) < 86400) return t;
  }
  return 0;
}

const once = async (q) => {
  const r = await fetch(`${API}?format=json&${q}`, { signal: AbortSignal.timeout(10_000) });
  if (r.status === 204) return [];
  if (!r.ok) throw new Error(`The Aviation Weather Center answered ${r.status}.`);
  return r.json();
};
// The service drops a request now and then; a second try is enough.
const read = (q) => once(q).catch(() => new Promise((ok) => setTimeout(ok, 700)).then(() => once(q)));
const tidy = (m) => ({ station: m.icaoId, at: reportTime(m.rawOb, m.icaoId, m.obsTime), raw: m.rawOb, temp: m.temp ?? null, snow: hasSnow(m.rawOb) });

/** The latest report of each station. */
export const now = async (stations) => (await read(`ids=${stations.join(",")}`)).map(tidy).filter((m) => m.at);

/** The first report of snow after `since` and up to `until`, among those still provable; else null. */
export async function firstSnow(station, since, until) {
  const today = Math.floor(Date.now() / 1000);
  const from = Math.max(since + 1, today - MAX_AGE + 3600), to = Math.min(until, today);
  if (from > to) return null;
  // The service returns at most 400 reports, so the days are read in short windows, all at once.
  const W = 4 * 86400, ends = [];
  for (let e = from + W; ; e += W) { ends.push(Math.min(e, to)); if (e >= to) break; }
  const lists = await Promise.all(ends.map((e) => read(`ids=${station}&hours=${W / 3600 + 1}&date=${stamp(e)}`)));
  const hits = lists.flat().map(tidy).filter((m) => m.snow && m.at >= from && m.at <= to);
  return hits.sort((a, b) => a.at - b.at)[0] ?? null;
}
