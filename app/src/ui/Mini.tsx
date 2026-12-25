import type { State } from "../lib/snow";

/** A small drawn globe for the shelf. */
export function Mini({ state, ready, seed }: { state: State; ready: boolean; seed: number }) {
  const snow = state === "opened" || ready;
  const wall = ["#e7a33e", "#c9573c", "#5f86a8", "#d98a86", "#7d9b72"][seed % 5];
  const flakes = Array.from({ length: 16 }, (_, i) => [26 + ((i * 37 + seed * 13) % 68), 18 + ((i * 23 + seed * 7) % 56), 1.3 + (i % 3) * 0.5]);
  return (
    <svg className="mini" viewBox="0 0 120 138" aria-hidden="true">
      <defs><clipPath id={`g${seed}`}><circle cx="60" cy="56" r="50" /></clipPath></defs>
      <path d="M26 104h68l10 26q1 6-6 6H22q-7 0-6-6z" fill="#b51c36" />
      <path d="M27 98h66v8H27z" fill="#e8b04a" />
      <circle cx="60" cy="56" r="50" fill={state === "returned" ? "#d6dcec" : "#a9beee"} />
      <g clipPath={`url(#g${seed})`}>
        <path d="M0 82q60-14 120 0v40H0z" fill={snow ? "#fff" : "#b3946b"} />
        <path d="M30 82V60h26v22z" fill={wall} /><path d="M26 62l17-17 17 17z" fill={snow ? "#fff" : "#4a3b46"} />
        <path d="M35 66h6v7h-6zM46 66h6v7h-6z" fill="#ffd36b" />
        <path d="M94 82H76l9-14h-6l8-13 8 13h-5z" fill={snow ? "#e9f0ff" : "#2f5f56"} />
        {state !== "returned" && <g transform={state === "opened" ? "translate(0 2)" : undefined}><path d="M58 76h16v13H58z" fill="#d8263f" /><path d="M64.500 76h3v13h-3z" fill="#ffd36b" /><path d="M56 71h20v5H56z" fill="#d8263f" transform={state === "opened" ? "rotate(-28 56 76) translate(-2 -4)" : undefined} /></g>}
        {snow && flakes.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" />)}
      </g>
      <circle cx="60" cy="56" r="49" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2.500" />
      <path d="M27 40q6-15 19-21" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeOpacity=".8" />
    </svg>
  );
}
