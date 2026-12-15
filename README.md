# SHOUT — pump.fun callout terminal

Pump.fun callout terminal: every 5th pump.fun callout for a coin triggers a buy & burn of that coin and a SOL payout to holders from creator fees (dry run until launch; see Cycle engine below).

**Rename:** edit `public/brand.js` (`name`). Everything (wordmark, $TICKER, titles, copy, launch pairing) derives from it. Optional `ca` and `x` fill the contract chip and X link at launch.

## What is live vs demo
- **Live:** platform-wide pump.fun callouts (pump.fun public home-feed API polled every ~4s, with a page-scrape fallback; pushed to browsers over SSE), coin market data (DexScreener), candles (pump.fun public candles API, GeckoTerminal fallback), SOL price (pump.fun).
- **Demo (labelled in the UI):** the $SHOUT terminal stats, chart, callout feed and cycle history, and the "Launched on SHOUT" coins. No token exists yet.
- **Launch:** validates and prepares only (`POST /api/launch/prepare`). Nothing is signed, sent on-chain or charged. No keys anywhere.

## Run
```
pip install -r requirements.txt
PORT=8080 python3 server.py
```

## Cycle engine (engine.py): buy & burn + SOL to holders

Rules: every 5th distinct pump.fun callout for a coin closes a cycle. The coin's claimed creator fees (SOL) are split:
BUYBACK_SHARE (default 0.5) buys the coin on the market and 100% of what was bought is burned; the rest is paid to
holders in SOL, pro-rata to a balance snapshot (min MIN_HOLDER_TOKENS, dust under MIN_PAYOUT_LAMPORTS rolls over,
pool / bonding-curve / burn / project wallets excluded). Nobody is paid in the token; callers are not paid.

Status: DRY RUN ONLY. The engine counts real pump.fun callouts (from when the tracker started), records cycles and
computes plans and distributions, but it holds no keys and builds, signs or sends no transactions. LiveExecutor is a
deliberate stub.

API: /api/engine, /api/engine/coin/<mint|root>, /api/engine/summary?mints=, /api/engine/holders/<mint>
(needs SOLANA_RPC_URL, an indexed RPC), /api/engine/quote/<mint> (read-only Jupiter quote).

Before going live: launch $SHOUT and set ROOT_MINT; fund a fee/buyback wallet and a payout wallet, with the fee wallet as
the creator-fee recipient; a server-side signer in a secrets manager/KMS with spend limits; an indexed RPC; implement and
audit the live executor (claim fees, Jupiter swap, SPL burn, batched SOL transfers, idempotency, retries); persistent
storage and an always-on instance; a small-amount mainnet test; explicit owner approval to enable live mode.
