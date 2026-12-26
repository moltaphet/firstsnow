# First Snow

A gift that waits for snow. Lock money for someone and pick their city. The first time its airport
reports falling snow, a [Primus](https://primuslabs.xyz) zkTLS proof of the report opens the gift
and the money goes to them. If no snow falls by the date you chose, it comes back to you.

Live: **https://firstsnow-gray.vercel.app** (BNB Smart Chain testnet)

Status: works end to end on BNB Smart Chain testnet. On 25 December 2026 it snowed in Sapporo, and a
real Primus proof of the airport's report
[opened the first gift](https://testnet.bscscan.com/tx/0x9ef76c0c0a0b77bc5efd2866e8fe94ec44c513cb75d01a51e80e33b6d0ac939d).
Contract: [`0x60759bec56971061fdbaff1184338445e210e1da`](https://testnet.bscscan.com/address/0x60759bec56971061fdbaff1184338445e210e1da).

## How it works

1. **Give.** Send tBNB with the receiver's address, an airport, a last day and a note. One
   transaction. The note is public.
2. **Wait.** Nobody can stop, change or redirect a sealed gift, including the giver. The contract has
   no owner and takes no fee.
3. **It snows.** Anyone can bring the proof. The money only goes to the receiver.
4. **It does not.** Three days after the last day, anyone can send the money back to the giver.

## The proof

Airports file weather reports (METAR), and the U.S. Aviation Weather Center publishes them:

```
GET https://aviationweather.gov/api/data/metar?ids=RJCC&format=json&date=20261225_1130
→ [{"rawOb":"METAR RJCC 251130Z 34013KT 1000 R01L/2000N R01R/P2000N -SN FEW004 SCT008 BKN017 M04/M05 Q1001", …}]
```

Primus attests to `rawOb`. The contract then:

- writes that URL itself from the gift's airport and the claimed minute, and requires an exact match;
- requires the report to name the same airport, day, hour and minute, because the service answers
  with an older report when that minute has none;
- requires the proof within 20 days of the report, because a report does not name its month;
- reads the weather words itself. `SN` counts alone or combined (`-SN`, `+SHSN`, `-RASN`). Blowing or
  drifting snow, snow that has stopped, forecasts and remarks do not.

## Limits

- "Snow in the city" means snow reported by its airport. Snow across town does not count.
- Snow has to be proven within 20 days. If nobody does, any later snow before the last day works.
- It trusts the Aviation Weather Center for the report and Primus's attestor for the signature.
- Not audited. Test money only.

## Layout

| Path | What |
|---|---|
| `contracts/src/SnowProof.sol` | rebuilds the URL, checks the Primus attestation, reads the report |
| `contracts/src/FirstSnow.sol` | gives, opens and returns gifts |
| `contracts/test/fixtures/` | three real Primus proofs from 25 December 2026: Sapporo and Burlington with snow, Toronto without |
| `app/api/prove.js` | the proof service: holds the Primus secret, pins production endpoints |
| `app/api/weather.js` | passes airport reports to the page |
| `app/scripts/localsign.mjs` | local only: signs the real report with a public test key |
| `app/deploy.html` | dev server only: deploys to BNB testnet from a browser wallet; add `?rehearse` to try it on the local chain |
| `app/` | the web app |

## Run it locally

```bash
cd contracts && forge test
```

Start the chain a day in the past, so a new gift already has real weather to look at:

```bash
anvil --port 8549 --timestamp $(( $(date +%s) - 86400 ))
```

```bash
cd contracts && forge script script/Local.s.sol --rpc-url http://127.0.0.1:8549 --broadcast
```

```bash
cd app && npm install && npm run abi && LOCAL_SIGNER=1 npm run dev
```

Every private key in this repository is one of anvil's published test keys.

MIT licensed.
