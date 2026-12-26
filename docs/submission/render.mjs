// Renders submission.html to PDF with headless Chrome, after every web font has loaded.
// SHOT=1 first captures the live site (globe.png, site.png, gift.png). PREVIEW=<dir> also writes one PNG per page.
// Usage: node docs/submission/render.mjs  (Node 22+, for the built-in WebSocket)
import { spawn } from "node:child_process";
import { existsSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const site = "https://firstsnow-gray.vercel.app";
const port = 9334;
const proc = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--hide-scrollbars", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "firstsnow-pdf-"))}`, "about:blank"], { stdio: "ignore" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function tab() {
  const t = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (pending.has(j.id)) { pending.get(j.id)(j.result); pending.delete(j.id); } });
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Page.enable");
  const run = (expression) => send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }).then((r) => r.result.value);
  const shoot = async (file, clip) => writeFileSync(file, Buffer.from((await send("Page.captureScreenshot", { format: "png", ...(clip && { captureBeyondViewport: true, clip: { ...clip, scale: 1 } }) })).data, "base64"));
  return { send, run, shoot };
}

async function capture(url, width, height, after) {
  const t = await tab();
  await t.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
  await t.send("Page.navigate", { url });
  await wait(11000);
  await after(t);
  await t.send("Page.close");
}

try {
  for (let i = 0; i < 50; i++) { if (await fetch(`http://127.0.0.1:${port}/json/version`).catch(() => null)) break; await wait(200); }
  if (process.env.SHOT) {
    await capture(`${site}/#gift-0`, 1440, 860, async (t) => {
      await t.shoot(join(here, "gift.png"));
      // The globe alone, on nothing, for the cover.
      await t.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
      const box = await t.run(`(() => { const s = document.createElement('style'); s.textContent = 'html,body{background:none!important} body *{visibility:hidden!important} .globe canvas{visibility:visible!important}'; document.head.append(s); const r = document.querySelector('.globe canvas').getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`);
      await wait(400);
      await t.shoot(join(here, "globe.png"), box);
      console.log("globe", JSON.stringify(box));
    });
    await capture(site, 1440, 860, (t) => t.shoot(join(here, "site.png")));
  }
  if (existsSync(join(here, "submission.html"))) {
    const t = await tab();
    await t.send("Page.navigate", { url: "file://" + join(here, "submission.html") });
    await wait(2500);
    console.log("fonts:", await t.run("document.fonts.ready.then(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight).join(', '))"));
    // Anything that runs past its page, or into the footer, is named here.
    console.log("overflow:", await t.run(`[...document.querySelectorAll('.page')].map((p, i) => { const f = p.querySelector('footer'); if (!f) return; const end = Math.max(...[...p.children].filter(c => c !== f && !c.matches('.bank')).map(c => c.getBoundingClientRect().bottom)); return (i + 1) + ': ' + Math.round(f.getBoundingClientRect().top - end) + 'px left'; }).filter(Boolean).join(', ')`));
    if (process.env.PREVIEW) {
      await t.send("Emulation.setDeviceMetricsOverride", { width: 794, height: 1123, deviceScaleFactor: 1.3, mobile: false });
      const boxes = await t.run("[...document.querySelectorAll('.page')].map(p => { const r = p.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })");
      for (const [i, b] of boxes.entries()) await t.shoot(join(process.env.PREVIEW, `page-${i + 1}.png`), b);
    }
    const pdf = await t.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
    writeFileSync(join(here, "..", "First-Snow-Primus-Builder-Submission.pdf"), Buffer.from(pdf.data, "base64"));
    console.log("written");
  }
} finally {
  proc.kill();
}
