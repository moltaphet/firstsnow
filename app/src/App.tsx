import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isAddress, parseUnits, type Address } from "viem";
import { bnb, connect, EXPLORER, LIVE, loadDeployment, localAddress, PERSONAS, send, short, type Actor, type Deployment, type Persona } from "./lib/chain";
import { CITIES, cityOf, code, day, degrees, firstSnow, gift as readGift, gifts as readGifts, GRACE, minute, prove, weather, type Gift, type Report } from "./lib/snow";
import { Globe } from "./ui/Globe";
import { Mini } from "./ui/Mini";
import { Note, useTask } from "./ui/parts";

const fromHash = () => { const m = location.hash.match(/^#gift-(\d+)$/); return m ? Number(m[1]) : null; };
const isoDay = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const NOW = () => Math.floor(Date.now() / 1000);

export function App() {
  const [dep, setDep] = useState<Deployment | null | undefined>(undefined);
  const [me, setMe] = useState<Actor | null>(LIVE ? null : { address: localAddress("giver"), persona: "giver" });
  const [reports, setReports] = useState<Report[]>([]);
  const [list, setList] = useState<Gift[]>([]);
  const [open, setOpen] = useState<number | null>(fromHash); // the gift on the tag, or null for a new one
  const [extra, setExtra] = useState<Gift | null>(null); // a linked gift older than the list
  const [hits, setHits] = useState<Record<number, Report | null>>({});
  const [city, setCity] = useState("RJCC");
  const [form, setForm] = useState({ to: "", amount: "0.01", until: isoDay(NOW() + 90 * 86400), note: "" });
  const task = useTask();
  const top = useRef<HTMLElement>(null);

  const refresh = useCallback(async (d: Deployment) => { setList(await readGifts(d.firstSnow)); }, []);
  useEffect(() => { loadDeployment().then((d) => { setDep(d); if (d) refresh(d).catch(() => {}); }); }, [refresh]);
  useEffect(() => {
    const load = () => { weather().then(setReports).catch(() => {}); };
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const f = () => setOpen(fromHash());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);

  const shown = open === null ? null : (list.find((g) => g.id === open) ?? (extra?.id === open ? extra : null));
  useEffect(() => {
    if (dep && open !== null && !list.some((g) => g.id === open)) readGift(dep.firstSnow, open).then(setExtra).catch(() => {});
  }, [dep, open, list]);

  // Has it snowed yet, for the gifts on the shelf and the one on the tag?
  const waiting = useMemo(() => {
    const w = list.filter((g) => g.state === "waiting").slice(0, 12);
    return shown?.state === "waiting" && !w.includes(shown) ? [...w, shown] : w;
  }, [list, shown]);
  useEffect(() => {
    let gone = false;
    const look = () => { for (const g of waiting) firstSnow(g).then((r) => { if (!gone) setHits((h) => ({ ...h, [g.id]: r })); }).catch(() => {}); };
    look();
    const t = setInterval(() => { if (!document.hidden) look(); }, 5 * 60_000);
    return () => { gone = true; clearInterval(t); };
  }, [waiting]);

  const station = shown?.station ?? city;
  const here = reports.find((r) => r.station === station);
  const ready = shown?.state === "waiting" && !!hits[shown.id];
  const snowing = !!here?.snow || ready || shown?.state === "opened";
  useEffect(() => { document.body.classList.toggle("snowing", snowing); }, [snowing]);

  const show = (id: number | null) => {
    history.replaceState(null, "", id === null ? location.pathname : `#gift-${id}`);
    setOpen(id); task.clear();
    top.current?.scrollIntoView({ behavior: "smooth" });
  };

  const join = () => task.run("Waiting for your wallet…", async () => { setMe({ address: await connect() }); });

  const wrap = () => task.run("Wrapping it…", async (say) => {
    if (!isAddress(form.to.trim())) throw new Error("Paste the receiver's wallet address. It starts with 0x.");
    if (!/^\d+(\.\d+)?$/.test(form.amount) || Number(form.amount) <= 0) throw new Error("Enter how much tBNB to give.");
    const until = Math.floor(Date.parse(`${form.until}T23:59:00Z`) / 1000);
    if (!(until > NOW())) throw new Error("Choose a last day in the future.");
    if (until > NOW() + 399 * 86400) throw new Error("A gift can wait about a year. Choose an earlier last day.");
    if (new TextEncoder().encode(form.note).length > 280) throw new Error("That note is too long. Keep it under 280 letters.");
    await send(me!, dep!.firstSnow, "give", [form.to.trim(), code(city), until, form.note.trim()], say, parseUnits(form.amount, 18));
    const all = await readGifts(dep!.firstSnow);
    setList(all);
    const mine = all.find((g) => g.from.toLowerCase() === me!.address.toLowerCase());
    if (mine) { history.replaceState(null, "", `#gift-${mine.id}`); setOpen(mine.id); }
    return `Sealed. Now it waits for snow in ${cityOf(city)}.`;
  });

  const unwrap = (g: Gift) => task.run("Primus is reading the airport's report. About 15 seconds…", async (say) => {
    const proof = await prove(g.station, hits[g.id]!.at, me!.address);
    say("Opening…");
    await send(me!, dep!.firstSnow, "open", [BigInt(g.id), hits[g.id]!.at, proof], say);
    await refresh(dep!); setExtra(null);
    return `Open. ${bnb(g.amount)} tBNB is with ${short(g.to)}.`;
  });

  const back = (g: Gift) => task.run("Sending it back…", async (say) => {
    await send(me!, dep!.firstSnow, "giveBack", [BigInt(g.id)], say);
    await refresh(dep!); setExtra(null);
    return "The money is back with the giver.";
  });

  const falling = reports.filter((r) => r.snow);
  const act = (label: string, f: () => void) =>
    me ? <button className="btn" disabled={task.busy || !dep} onClick={f}>{label}</button> : <button className="btn" disabled={task.busy} onClick={join}>Connect a wallet</button>;

  return (
    <>
      <header className="sky" ref={top}>
        <nav>
          <a className="mark" href="/">First Snow</a>
          {!LIVE ? (
            <div className="who">{PERSONAS.map((p) => <button key={p} aria-pressed={me?.persona === p} onClick={() => setMe({ address: localAddress(p as Persona), persona: p as Persona })}>{p}</button>)}</div>
          ) : me ? <span className="who">{short(me.address)}</span> : <button className="plain" onClick={join}>Connect wallet</button>}
        </nav>

        <div className="pitch">
          <h1>A gift that waits for snow</h1>
          <p className="lede">Leave money in the globe for someone. The first time it snows in their city, it opens and the money is theirs.</p>
          <p className="live" aria-live="polite">
            {here ? <><b>{cityOf(station)}, {degrees(here.temp)}</b>{here.snow ? "It is snowing there right now." : "No snow there right now."}</> : <><b>{cityOf(station)}</b>Reading the airport's weather…</>}
          </p>
        </div>

        <Globe look={{ seed: station, snowing, gift: !shown ? "closed" : shown.state === "opened" ? "open" : shown.state === "returned" ? "none" : "closed" }} label={`Snow globe of ${cityOf(station)}${snowing ? ", snowing" : ""}`} />

        <div className="tagwrap">
          <svg className="string" viewBox="0 0 300 190" aria-hidden="true"><path d="M4 178C20 40 180 -40 296 74" /><path d="M9 182C60 70 200 20 296 74" /></svg>
          <section className="tag" aria-label={shown ? `Gift ${shown.id}` : "A new gift"}>
            {dep === null ? <p>The contract is not deployed here yet.</p> : shown ? (
              <>
                <p className="to">For {me && shown.to.toLowerCase() === me.address.toLowerCase() ? "you" : short(shown.to)}</p>
                <p className="sum">{bnb(shown.amount)}<span> tBNB</span></p>
                {shown.note && <blockquote>{shown.note}</blockquote>}
                <p className="fate">
                  {shown.state === "opened" ? `Opened by the snow in ${cityOf(shown.station)}, ${minute(shown.snowAt)}.`
                    : shown.state === "returned" ? `No snow came to ${cityOf(shown.station)}. The money went back to ${short(shown.from)}.`
                    : ready ? `It snowed in ${cityOf(shown.station)}, ${minute(hits[shown.id]!.at)}. The gift can be opened.`
                    : NOW() > shown.until + GRACE ? `No snow came to ${cityOf(shown.station)} in time.`
                    : `Waiting for snow in ${cityOf(shown.station)}, until ${day(shown.until)}.`}
                </p>
                {ready && <code>{hits[shown.id]!.raw}</code>}
                {ready ? act("Open the gift", () => unwrap(shown)) : shown.state === "waiting" && NOW() > shown.until + GRACE ? act("Send it back to the giver", () => back(shown)) : null}
                <Note status={task.status} />
                <button className="plain" onClick={() => show(null)}>Give a new gift</button>
              </>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); if (me) wrap(); else join(); }}>
                <label>Give<span className="unit"><input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.trim() })} /><i>tBNB</i></span></label>
                <label>to<input placeholder="Their wallet, 0x…" spellCheck={false} autoComplete="off" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
                <label>when it snows in<select value={city} onChange={(e) => setCity(e.target.value)}>{[...CITIES].sort((a, b) => a[1].localeCompare(b[1])).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
                <label>and back to me if none falls by<input type="date" value={form.until} min={isoDay(NOW() + 86400)} max={isoDay(NOW() + 398 * 86400)} onChange={(e) => setForm({ ...form, until: e.target.value })} /></label>
                <label>A note, which anyone can read<textarea rows={2} maxLength={280} placeholder="Wear the good boots." value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
                <button className="btn" disabled={task.busy || dep === undefined}>{me ? "Seal it in the globe" : "Connect a wallet"}</button>
                <Note status={task.status} />
              </form>
            )}
          </section>
        </div>
        <svg className="drift" viewBox="0 0 1440 170" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 92C200 40 420 28 640 44c260 20 420 74 800 14v112H0z" fill="#dfe8fb" /><path d="M0 128C260 70 520 62 760 82c260 22 460 44 680 4v84H0z" fill="#f5f8ff" />
        </svg>
      </header>

      <main>
        <section className="falling">
          <h2>{reports.length ? (falling.length ? `Snowing in ${falling.length} of these cities now` : "No snow in these cities right now") : "Reading the airports"}</h2>
          <ul>
            {[...reports].sort((a, b) => Number(b.snow) - Number(a.snow) || (a.temp ?? 99) - (b.temp ?? 99)).slice(0, 20).map((r) => (
              <li key={r.station}>
                <button className={r.snow ? "on" : ""} onClick={() => { setCity(r.station); show(null); }}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M12 6l-2.500-2.500M12 6l2.500-2.500M12 18l-2.500 2.500M12 18l2.500 2.500" /></svg>
                  <b>{cityOf(r.station)}</b><span>{degrees(r.temp)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="small">Latest reports from each city's airport, read from the U.S. Aviation Weather Center. Choose one to put it in the globe.</p>
        </section>

        <section className="shelfwrap">
          <h2>On the shelf</h2>
          {list.length ? (
            <ul className="shelf">
              {list.slice(0, 18).map((g) => {
                const can = g.state === "waiting" && !!hits[g.id];
                return (
                  <li key={g.id}>
                    <button onClick={() => show(g.id)} aria-pressed={open === g.id}>
                      <Mini state={g.state} ready={can} seed={g.id} />
                      <b>{cityOf(g.station)}</b>
                      <span>{bnb(g.amount)} tBNB</span>
                      <span className={can ? "can" : ""}>{g.state === "opened" ? "opened" : g.state === "returned" ? "went back" : can ? "ready to open" : "waiting"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <p>{dep ? "No gifts yet. The first one goes here." : "The shelf is empty."}</p>}
        </section>

        <section className="why">
          <h2>What opens the globe</h2>
          <div>
            <div><h3>An airport sees snow</h3><p>Most airports file a weather report every hour or half hour, for pilots. Snow falling at the airport is written in it as SN. That is the only thing that counts, so snow across town does not.</p></div>
            <div><h3>Primus proves the report</h3><p>A zkTLS proof shows what the official weather service said, word for word. The contract writes the question itself, checks the airport and the minute, and reads the snow on its own.</p></div>
            <div><h3>Nobody holds the key</h3><p>No one can stop, change or redirect a sealed gift, including the giver. Anyone can bring the proof, and the money only goes to the person on the tag.</p></div>
          </div>
        </section>
      </main>

      <footer>
        <span>Runs on BNB Smart Chain testnet with test money. Not audited.</span>
        {LIVE && dep && <a href={`${EXPLORER}/address/${dep.firstSnow}`} target="_blank" rel="noreferrer">Contract on BscScan</a>}
      </footer>
    </>
  );
}
