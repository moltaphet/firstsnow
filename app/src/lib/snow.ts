import type { Address, Hex } from "viem";
import { hexToString, stringToHex } from "viem";
import { abi, pub } from "./chain";

export const CITIES: [string, string][] = [
  ["RJCC", "Sapporo"], ["CYUL", "Montreal"], ["ENGM", "Oslo"], ["ESSA", "Stockholm"], ["EFHK", "Helsinki"], ["EETN", "Tallinn"],
  ["EVRA", "Riga"], ["EYVI", "Vilnius"], ["EPWA", "Warsaw"], ["LKPR", "Prague"], ["LOWW", "Vienna"], ["LOWI", "Innsbruck"],
  ["LSZH", "Zurich"], ["EDDM", "Munich"], ["EDDB", "Berlin"], ["LFPG", "Paris"], ["EGLL", "London"], ["EGPH", "Edinburgh"],
  ["BIKF", "Reykjavik"], ["LQSA", "Sarajevo"], ["LTFM", "Istanbul"], ["LTAC", "Ankara"], ["LTCE", "Erzurum"], ["OITT", "Tabriz"],
  ["OIII", "Tehran"], ["UAAA", "Almaty"], ["UNNT", "Novosibirsk"], ["UUEE", "Moscow"], ["ZYHB", "Harbin"], ["ZBAA", "Beijing"],
  ["RKSI", "Seoul"], ["RJTT", "Tokyo"], ["PANC", "Anchorage"], ["CYYZ", "Toronto"], ["KBTV", "Burlington"], ["KBUF", "Buffalo"],
  ["KJFK", "New York"], ["KBOS", "Boston"], ["KORD", "Chicago"], ["KMSP", "Minneapolis"], ["KDEN", "Denver"], ["KSLC", "Salt Lake City"],
  ["SAWH", "Ushuaia"], ["NZQN", "Queenstown"],
];
const NAMES = new Map(CITIES);
export const cityOf = (station: string) => NAMES.get(station) ?? station;

export type Report = { station: string; at: number; raw: string; temp: number | null; snow: boolean };
async function get<T>(q: string): Promise<T> {
  const r = await fetch(`/api/weather?${q}`);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error ?? "The weather service did not answer.");
  return j as T;
}
export const weather = () => get<Report[]>(`ids=${CITIES.map((c) => c[0]).join(",")}`);
export const firstSnow = (g: Gift) => get<Report | null>(`first=${g.station}&since=${g.given}&until=${g.until}`);

export async function prove(station: string, at: number, recipient: Address) {
  const r = await fetch("/api/prove", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ station, at, recipient }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error ?? "The proof service did not answer. Try again in a moment.");
  return { ...j, timestamp: BigInt(j.timestamp) };
}

export type State = "waiting" | "opened" | "returned";
export type Gift = { id: number; from: Address; to: Address; station: string; given: number; until: number; snowAt: number; amount: bigint; note: string; state: State };
const STATES: State[] = ["waiting", "waiting", "opened", "returned"];
export const GRACE = 3 * 86400;
export const code = (station: string) => stringToHex(station, { size: 4 });

const shape = (g: any, id: number): Gift => ({
  id, from: g.from, to: g.to, station: hexToString(g.station as Hex), given: Number(g.given), until: Number(g.until),
  snowAt: Number(g.snowAt), amount: g.amount, note: g.note, state: STATES[g.state],
});
const read = (address: Address, functionName: string, args: unknown[] = []) =>
  pub.readContract({ address, abi: abi.FirstSnow as never, functionName: functionName as never, args: args as never }) as Promise<any>;

/** The newest gifts, newest first. */
export async function gifts(address: Address): Promise<Gift[]> {
  const n = Number(await read(address, "count"));
  const list: any[] = await read(address, "latest", [BigInt(n), 60n]);
  return list.map((g, i) => shape(g, n - 1 - i));
}
export const gift = async (address: Address, id: number) => shape(await read(address, "get", [BigInt(id)]), id);

export const day = (t: number) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const minute = (t: number) => `${new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
export const degrees = (t: number | null) => (t === null ? "" : `${t < 0 ? "−" : ""}${Math.abs(Math.round(t))}°`);
