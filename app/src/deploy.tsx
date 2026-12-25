// LOCAL ONLY (served by the dev server, not part of the hosted build): puts First Snow on BNB Smart
// Chain testnet from the visitor's browser wallet, so no private key is typed anywhere. Saves the
// address to src/deployments/97.json.
// /deploy.html?rehearse does the same against the local anvil chain and saves nothing.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPublicClient, createWalletClient, custom, encodeDeployData, fallback, http, type Address, type Hex } from "viem";
import { bscTestnet, foundry } from "viem/chains";
import abis from "./abi.json";
import "./styles.css";

const REHEARSE = new URLSearchParams(location.search).has("rehearse");
const CHAIN = REHEARSE ? foundry : bscTestnet;
const RPCS = REHEARSE ? ["http://127.0.0.1:8549"] : ["https://97.rpc.thirdweb.com", "https://bsc-testnet-rpc.publicnode.com", "https://bsc-testnet.drpc.org"];
const PRIMUS: Address = "0x5Ed3176045F68617B0958a61ac1868875C98C14d";
// Fixed, because some public RPCs refuse eth_estimateGas. Measured on a local chain, plus a margin.
const GAS = 3_200_000n;
const MIN_GAS_PRICE = 100_000_000n;

const abi = (abis as any).FirstSnow;
const found = import.meta.glob<{ default: Record<string, Hex> }>("./bytecode.json", { eager: true });
const bytecode = Object.values(found)[0]?.default.FirstSnow;
const p = createPublicClient({ chain: CHAIN, transport: fallback(RPCS.map((u) => http(u, { timeout: 8_000, retryCount: 1 }))) });

type Eip1193 = { request(a: { method: string; params?: unknown[] }): Promise<unknown> };
const wallet = (): Eip1193 | undefined => (REHEARSE ? { request: (a) => p.request(a as never) } : (globalThis as { ethereum?: Eip1193 }).ethereum);
const readable = (x: unknown) => {
  const { code, message } = (x ?? {}) as { code?: number; message?: string };
  if (code === 4001 || /User (rejected|denied)/i.test(message ?? "")) return "You cancelled it in your wallet. Try again when ready.";
  if (/already processing/i.test(message ?? "")) return "Your wallet already has a request open. Open the wallet, answer it, then try again.";
  return message ?? String(x);
};

function Deploy() {
  const [me, setMe] = useState<Address | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Record<string, unknown> | null>(null);

  async function connect() {
    setError("");
    const e = wallet();
    if (!e) return setError("No browser wallet found. Open this page in the browser that has your wallet.");
    try {
      const [a] = (await e.request({ method: REHEARSE ? "eth_accounts" : "eth_requestAccounts" })) as Address[];
      if (!REHEARSE) await e.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x61" }] });
      setMe(a);
    } catch (x) {
      setError(readable(x));
    }
  }

  async function deploy() {
    if (!me) return;
    if (!bytecode) return setError("No contract bytecode. Run forge build in contracts, then npm run abi in app.");
    setError("");
    try {
      const w = createWalletClient({ account: me, chain: CHAIN, transport: custom(wallet()!) });
      if ((await w.getChainId()) !== CHAIN.id) throw new Error(`Your wallet is not on ${CHAIN.name}.`);
      // A sent transaction is remembered before waiting, so a reload cannot send it twice.
      const KEY = `firstsnow-deploy-${CHAIN.id}-${me.toLowerCase()}`;
      let hash = (REHEARSE ? null : localStorage.getItem(KEY)) as Hex | null;
      if (!hash) {
        setBusy("Approve it in your wallet…");
        // Price and nonce come from our RPC, so the wallet's own RPC only has to broadcast.
        const price = await p.getGasPrice(), nonce = await p.getTransactionCount({ address: me, blockTag: "pending" });
        hash = await w.sendTransaction({ data: encodeDeployData({ abi, bytecode, args: [PRIMUS] }), gas: GAS, gasPrice: price > MIN_GAS_PRICE ? price : MIN_GAS_PRICE, nonce, type: "legacy" } as never);
        localStorage.setItem(KEY, hash);
      }
      setBusy("Sent. Waiting for the block…");
      const r = await p.waitForTransactionReceipt({ hash });
      if (r.status !== "success" || !r.contractAddress) {
        localStorage.removeItem(KEY);
        throw new Error(`The deployment failed on chain in ${hash}.`);
      }
      const attestor = (await p.readContract({ address: r.contractAddress, abi, functionName: "attestor", blockNumber: r.blockNumber })) as Address;
      if (attestor.toLowerCase() !== PRIMUS.toLowerCase()) throw new Error("Deployed, but the attestor reads back wrong. Do not use it.");
      const out = { block: Number(r.blockNumber), chainId: CHAIN.id, firstSnow: r.contractAddress, gas: Number(r.gasUsed) };
      if (!REHEARSE) {
        const s = await fetch("/api/save-deployment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(out) });
        if (!s.ok) throw new Error(`Deployed at ${r.contractAddress}, but saving the address failed: ${await s.text()}`);
      }
      localStorage.removeItem(KEY);
      setSaved(out);
    } catch (x) {
      setError(readable(x));
    } finally {
      setBusy("");
    }
  }

  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "64px 24px", display: "grid", gap: 20, justifyItems: "start" }}>
      <a className="mark" href="/">First Snow</a>
      <h2>{REHEARSE ? "Rehearse the deployment on your local chain" : "Deploy to BNB Chain testnet"}</h2>
      <p>One transaction, approved in your wallet. It costs about 0.0003 test BNB. No key is typed on this page.</p>
      {saved ? (
        <div>
          <p className="note">{REHEARSE ? "The rehearsal worked. Nothing was saved." : "Deployed, checked and saved. Tell Claude it is done."}</p>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(saved, null, 2)}</pre>
        </div>
      ) : (
        <button className="btn" style={{ width: "auto" }} disabled={!!busy} onClick={me ? deploy : connect}>
          {busy || (me ? `Deploy from ${me.slice(0, 6)}…${me.slice(-4)}` : "Connect wallet")}
        </button>
      )}
      {error && <p className="note err" role="alert">{error}</p>}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Deploy /></StrictMode>);
