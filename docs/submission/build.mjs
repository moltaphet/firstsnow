// Writes submission.html. The snowbank at the foot of each page is a little deeper than the last.
// Usage: node docs/submission/build.mjs && node docs/submission/render.mjs
import { writeFileSync } from "node:fs";
const scan = "https://testnet.bscscan.com";
const open = "0x9ef76c0c0a0b77bc5efd2866e8fe94ec44c513cb75d01a51e80e33b6d0ac939d";
const give = "0xd690a47f40df305e156a8027ac657fc2472d085a64b9db9ec00762759f114ff6";
const contract = "0x60759bec56971061fdbaff1184338445e210e1da";
const site = "https://firstsnow-gray.vercel.app";
const bank = (h, flip) => `<svg class="bank" viewBox="0 0 794 200" preserveAspectRatio="none" style="height:${h}px${flip ? ";transform:scaleX(-1)" : ""}"><path d="M0 70C150 0 330 10 480 50S700 80 794 40V200H0Z" fill="#fff" opacity=".55"/><path d="M0 100C170 30 300 60 460 84S690 120 794 78V200H0Z" fill="#fff"/></svg>`;
const page = (n, body) => `<section class="page">${bank(70 + n * 9, n % 2)}${body}<footer><span>First Snow, Primus Builder submission</span><span>${n}</span></footer></section>`;

const css = `
@page { size:A4; margin:0; }
:root { --sky:#8ea8e6; --haze:#cfdaf8; --shade:#dfe8fb; --night:#14235a; --slate:#46568c; --berry:#c4213a; --lamp:#ffc552; --display:"Dela Gothic One","Arial Black",sans-serif; --body:"Albert Sans",system-ui,sans-serif; }
* { box-sizing:border-box; margin:0; }
html { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
body { font:14.5px/1.5 var(--body); color:var(--night); }
.page { position:relative; width:794px; height:1123px; padding:62px 64px 0; background:var(--shade); overflow:hidden; break-after:page; }
.page:last-child { break-after:auto; }
.page > *:not(.bank):not(.globe):not(footer):not(.fact) { position:relative; z-index:1; }
.bank { position:absolute; left:0; bottom:0; width:100%; display:block; }
h1,h2 { font-family:var(--display); font-weight:400; line-height:1.08; text-wrap:balance; }
h1 { font-size:74px; letter-spacing:-.01em; } h2 { font-size:37px; margin-bottom:16px; }
h3 { font:750 17px/1.3 var(--body); margin-bottom:5px; }
/* Snow settled on the letters: a white copy sits just above and behind. */
.cap { position:relative; display:inline-block; } .cap::before { content:attr(data-t); white-space:pre; position:absolute; left:.012em; top:-.075em; color:#fff; z-index:-1; }
.lede { font-size:18px; line-height:1.45; max-width:610px; }
a { color:inherit; text-underline-offset:2px; }
footer { position:absolute; z-index:1; left:64px; right:64px; bottom:24px; display:flex; justify-content:space-between; font-size:12px; color:var(--slate); }
.mono { font:12px/1.6 ui-monospace,Menlo,monospace; overflow-wrap:anywhere; }
.two { display:grid; grid-template-columns:1fr 1fr; gap:26px 36px; }
.night { background:var(--night); color:#e9effd; padding:20px 26px; } .night em { font-style:normal; color:var(--lamp); }
.muted { color:var(--slate); }
ul { padding-left:18px; } li { margin-bottom:7px; }
table { width:100%; border-collapse:collapse; } td,th { text-align:left; vertical-align:top; padding:8px 14px 8px 0; border-bottom:1px solid #b4c4ec; } th { font-weight:700; }
img { display:block; width:100%; }
.cover { background:linear-gradient(#8ea8e6,#cfdaf8 88%); } .cover .mark { font:400 22px/1 var(--display); }
.cover h1 { margin-top:44px; } .cover .lede { margin-top:18px; max-width:400px; }
.cover .globe { position:absolute; width:740px; left:84px; top:318px; }
.cover .fact { position:absolute; z-index:2; left:64px; right:64px; bottom:36px; display:grid; grid-template-columns:1fr auto; gap:30px; align-items:end; }
.tag { background:#fff; padding:50px 26px 22px; clip-path:polygon(44px 0,calc(100% - 44px) 0,100% 38px,100% 100%,0 100%,0 38px); position:relative; }
.tag::before { content:""; position:absolute; top:15px; left:50%; margin-left:-9px; width:18px; height:18px; border-radius:50%; background:var(--shade); border:5px solid var(--lamp); box-sizing:content-box; margin-left:-14px; }
.sum { font:400 42px/1.1 var(--display); } .sum span { font-size:18px; }
.step { display:grid; grid-template-columns:54px 1fr; padding:14px 0; } .step b.n { font:400 30px/1.1 var(--display); color:var(--berry); }
.metar { display:flex; justify-content:space-between; font:600 16.5px/1 ui-monospace,Menlo,monospace; margin-top:20px; }
.metar > div { background:#fff; padding:13px 11px; } .metar .hit { background:var(--berry); color:#fff; }
.metar small { display:block; font:500 12.5px/1.3 var(--body); margin-top:9px; color:var(--slate); } .metar .hit small { color:#fff; }
.words { display:grid; grid-template-columns:1fr 1fr; gap:36px; } .words td:first-child { font:600 14px/1.55 ui-monospace,Menlo,monospace; width:112px; }
.line { position:relative; padding:0 0 15px 128px; } .line time { position:absolute; left:0; font:400 19px/1.25 var(--display); }
`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>First Snow: Primus Builder Submission</title>
<link href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400..800&family=Dela+Gothic+One&display=swap" rel="stylesheet"><style>${css}</style></head><body>

<section class="page cover">
  <img class="globe" src="globe.png" alt="A snow globe with a small town and an open gift">
  <svg class="bank" viewBox="0 0 794 200" preserveAspectRatio="none" style="height:215px;z-index:1"><path d="M0 60C150 -6 330 6 480 34S700 60 794 24V200H0Z" fill="#dfe8fb"/><path d="M0 84C170 20 300 44 460 60S690 92 794 58V200H0Z" fill="#fff"/></svg>
  <div class="mark">First Snow</div>
  <h1><span class="cap" data-t="A gift that">A gift that</span><br><span class="cap" data-t="waits for snow">waits for snow</span></h1>
  <p class="lede">Leave money in a globe for someone. The first time it snows in their city, a Primus proof of the weather report opens it.</p>
  <div class="fact">
    <div><h3>Live on BNB Smart Chain testnet</h3><p>On 25 December 2026 it snowed in Sapporo, and <a href="${scan}/tx/${open}">the first gift opened</a> with a real Primus proof.</p></div>
    <a href="${site}"><b>firstsnow-gray.vercel.app</b></a>
  </div>
</section>

${page(2, `
  <h2>Some gifts are about the moment</h2>
  <p class="lede">You can send money any day. You cannot send it on the first morning of snow, because you do not know which morning that is. A contract can wait for it, if something can tell it that snow is falling.</p>
  <div class="two" style="margin-top:32px">
    <div><h3>What a normal transfer cannot do</h3><ul><li><b>Wait for something real.</b> It goes now, or on a date you guess.</li><li><b>Stay promised.</b> Until you send it, you can forget or change your mind.</li><li><b>Do without a referee.</b> Someone has to say “yes, it snowed” and be believed.</li></ul></div>
    <div><h3>What First Snow does</h3><ul><li><b>The weather opens it.</b> An airport reports snow, and the gift can be opened.</li><li><b>It is sealed.</b> Nobody can stop, change or redirect it, the giver included.</li><li><b>The witness is official.</b> The U.S. Aviation Weather Center publishes the report. Primus proves what it says.</li></ul></div>
  </div>
  <div class="night" style="margin-top:32px"><h3>Why this needs zkTLS</h3><p>A contract cannot look out of the window, or open a website. An oracle would have to agree in advance to watch the right airport at the right minute. With Primus, whoever wants the gift opened fetches <em>that one report</em>, from the official source, and the contract checks the signature. Any airport that files with the service works, with nothing to set up.</p></div>
  <div class="two" style="margin-top:32px">
    <div><h3>Nothing private is involved</h3><p>The data is public. Nobody logs in to anything, and the proof reveals one line of weather. The giver only needs the receiver’s address and city.</p></div>
    <div><h3>Anyone can bring the proof</h3><p>The proof says that it snowed, not who is asking. A friend or a bot can submit it. The money only goes to the person on the tag.</p></div>
  </div>
  <div class="two" style="margin-top:32px">
    <div><h3>If it never snows</h3><p>The giver picks a last day, up to 400 days away. Three days after it, anyone can send the money back to the giver.</p></div>
    <div><h3>No owner, no fee</h3><p>The contract has no admin key. What goes in is exactly what comes out.</p></div>
  </div>`)}

${page(3, `
  <h2>From a sealed box to an open one</h2>
  <div class="step"><b class="n">1</b><div><h3>Give</h3><p>Choose an amount of tBNB, the receiver, a city, a last day and a short note. One transaction seals it. The note is public, and the form says so.</p></div></div>
  <div class="step"><b class="n">2</b><div><h3>Wait</h3><p>The page reads the airport's reports and shows the city as it is now: roofs turn white in the globe when it is snowing there. Only snow reported after the gift was given counts.</p></div></div>
  <div class="step"><b class="n">3</b><div><h3>It snows</h3><p>The page finds the first report with snow and shows a button. Primus fetches the same report and signs what it saw.</p></div></div>
  <div class="step"><b class="n">4</b><div><h3>Open</h3><p>The contract checks the proof, reads the weather for itself and pays the receiver, all in one transaction.</p></div></div>
  <img src="site.png" alt="The First Snow page: a snow globe with a closed gift, and a gift tag that is the form" style="margin-top:16px;height:330px;object-fit:cover;object-position:0 60%">
  <p class="muted" style="margin-top:8px">The live site. The gift tag is the form. No snow in Sapporo just then, so the roofs are bare.</p>
  <h3 style="margin-top:24px">When a proof takes its time</h3>
  <p>A proof is accepted up to 20 days after the report, so nobody has to be awake when it snows. If that snow goes unproven, any later snow before the last day works too.</p>`)}

${page(4, `
  <h2>One line of weather, proven</h2>
  <p class="lede">Airports write a report for pilots every hour or half hour, in a format called METAR. This is the one that opened the first gift.</p>
  <div class="metar"><div>RJCC<small>Sapporo's<br>airport</small></div><div>252100Z<small>day 25,<br>21:00 UTC</small></div><div>34010KT<small>wind,<br>10 knots</small></div><div>1000<small>visibility,<br>metres</small></div><div class="hit">-SHSN<small>light snow<br>showers</small></div><div>M04/M04<small>air and dew<br>point, −4°</small></div></div>
  <p class="muted" style="margin-top:8px;font-size:13px">Shortened here. Runway, cloud and pressure readings are left out.</p>
  <div class="night mono" style="margin-top:20px;font-size:12.5px">GET https://aviationweather.gov/api/data/metar<br>?ids=<em>RJCC</em>&amp;format=json&amp;date=<em>20261225_2100</em><br><br>{"raw":"METAR RJCC 252100Z 34010KT 1000 R19R/P2000N R19L/2000N <em>-SHSN</em> FEW003 BKN010 BKN020 M04/M04 Q0995"}</div>
  <p style="margin-top:16px">The contract <b>writes this URL itself</b> from the gift's airport and the claimed minute, and compares it with the one Primus signed. Another city or another minute is a different URL, and is refused.</p>
  <h3 style="margin-top:24px;font-size:20px">What the contract checks on every proof</h3>
  <table>
    <tr><th style="width:255px">Check</th><th>Why</th></tr>
    <tr><td>One signature, from Primus's production attestor</td><td>Nobody else can vouch for the report. Altered signature forms are refused.</td></tr>
    <tr><td>Exact URL, plain GET, no body or headers</td><td>The proof answers this question and no other.</td></tr>
    <tr><td>Exactly one revealed field, <span class="mono">$[0].rawOb</span></td><td>Otherwise another text in the response could pose as the report.</td></tr>
    <tr><td>The report names the same airport, day, hour and minute</td><td>Asked for a minute with no report, the service answers with an older one.</td></tr>
    <tr><td>Proof made within 20 days of the report</td><td>A report gives its day but not its month, so last month's snow could pass for this month's.</td></tr>
    <tr><td>Reported after the gift was given, and by its last day</td><td>Nobody can use snow that had already fallen.</td></tr>
  </table>`)}

${page(5, `
  <h2>The contract reads the weather</h2>
  <p class="lede">No server decides whether it snowed. The full report goes on chain, and the contract goes through it word by word.</p>
  <div class="words" style="margin-top:28px">
    <div><h3 style="font-size:20px">Opens the gift</h3><table>
      <tr><td>SN</td><td>Snow</td></tr><tr><td>-SN</td><td>Light snow</td></tr><tr><td>+SHSN</td><td>Heavy snow showers</td></tr><tr><td>-RASN</td><td>Light rain and snow</td></tr><tr><td>TSSN</td><td>Thunderstorm with snow</td></tr></table></div>
    <div><h3 style="font-size:20px">Does not</h3><table>
      <tr><td>BLSN</td><td>Old snow, blown by wind</td></tr><tr><td>DRSN</td><td>Old snow, drifting</td></tr><tr><td>RESN</td><td>Snow that has stopped</td></tr><tr><td>TEMPO SN</td><td>A forecast, not a fact</td></tr><tr><td>RMK … SN</td><td>A remark after the report</td></tr></table></div>
  </div>
  <div class="night" style="margin-top:34px"><h3>Tested against real mornings</h3><p>The tests use three unedited proofs from Primus's production attestor, all from 25 December 2026. Sapporo and Burlington had snow, and <em>their gifts open</em>. Toronto had none, and <em>its gift stays shut</em>. Change a single character of a report and the proof is refused.</p></div>
  <h3 style="margin-top:34px;font-size:20px">Hard to cheat, hard to get stuck</h3>
  <table>
    <tr><th style="width:255px">What could go wrong</th><th>What happens</th></tr>
    <tr><td>Someone else submits the proof first</td><td>The receiver is paid. Nothing is gained by racing.</td></tr>
    <tr><td>The receiver cannot accept money</td><td>The gift stays sealed, and goes back to the giver after the last day.</td></tr>
    <tr><td>It snows on the last evening</td><td>There are three more days to prove it before the money can go back.</td></tr>
    <tr><td>The website disappears</td><td>The gift is in the contract. Anyone with a Primus proof can still open it.</td></tr>
  </table>`)}

${page(6, `
  <h2>The first gift, opened by real snow</h2>
  <p class="lede">25 December 2026, through the live site and a browser wallet, on BNB Smart Chain testnet. A test gift, from one wallet to itself. Times are UTC.</p>
  <img src="gift.png" alt="The opened gift on the live site: the box is open in the globe and the tag says it was opened by the snow in Sapporo" style="margin-top:20px;height:360px;object-fit:cover;object-position:0 70%">
  <p class="muted" style="margin-top:8px">The gift's page the next day, as any visitor sees it.</p>
  <div style="margin-top:24px">
    <div class="line"><time>20:48:07</time><h3>Sealed</h3><p>0.01 tBNB for the first snow in Sapporo, for 118,957 gas. <a href="${scan}/tx/${give}">See the transaction</a></p></div>
    <div class="line"><time>21:00</time><h3>It snows</h3><p>Twelve minutes later the airport reports light snow showers at −4°.</p></div>
    <div class="line"><time>21:21:01</time><h3>Primus signs the report</h3><p>On request from the live site.</p></div>
    <div class="line"><time>22:05:07</time><h3>Opened</h3><p>The contract accepts the proof and pays out 0.01 tBNB, for 159,086 gas.</p></div>
  </div>
  <table style="margin-top:8px">
    <tr><th style="width:128px">Opened in</th><td class="mono"><a href="${scan}/tx/${open}">${open}</a></td></tr>
    <tr><th>Signed by</th><td class="mono">0x5Ed3176045F68617B0958a61ac1868875C98C14d</td></tr>
  </table>`)}

${page(7, `
  <h2>Try it</h2>
  <p class="lede">Open <a href="${site}"><b>firstsnow-gray.vercel.app</b></a> with a wallet on BNB Smart Chain testnet and a little free tBNB. Pick a city where it is snowing now, and your gift can open at its next report with snow.</p>
  <div class="tag" style="margin-top:28px"><table>
    <tr><th style="width:130px">Site</th><td><a href="${site}">firstsnow-gray.vercel.app</a></td></tr>
    <tr><th>First gift</th><td><a href="${site}/#gift-0">firstsnow-gray.vercel.app/#gift-0</a></td></tr>
    <tr><th>Contract</th><td class="mono"><a href="${scan}/address/${contract}">${contract}</a></td></tr>
    <tr><th>Code</th><td><a href="https://github.com/moltaphet/firstsnow">github.com/moltaphet/firstsnow</a>, MIT licence</td></tr>
    <tr><th>Built with</th><td>Solidity and Foundry, Primus zkTLS core SDK in proxy mode, React, three.js, viem</td></tr>
    <tr><th style="border:0">Tests</th><td style="border:0">19 pass, including four on real Primus proofs and one that runs random gifts and checks the money inside always equals the gifts still waiting.</td></tr>
  </table></div>
  <div class="two" style="margin-top:34px">
    <div><h3>Honest limits</h3><ul><li>Not audited. Test money only.</li><li>Snow has to fall at the city's airport. Snow across town does not count.</li><li>It trusts the Aviation Weather Center for the report and Primus's attestor for the signature.</li><li>Someone has to ask for the proof. Nothing opens a gift by itself yet.</li><li>Notes, amounts and addresses are public.</li></ul></div>
    <div><h3>What comes next</h3><ul><li>A helper that opens gifts as soon as it snows</li><li>A message to the receiver when the box is ready</li><li>Gifts in stablecoins</li><li>Other moments an airport reports: the first thunderstorm, the first day above 30°</li></ul></div>
  </div>`)}
</body></html>`;
writeFileSync(new URL("submission.html", import.meta.url), html);
