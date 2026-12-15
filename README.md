# SHOUT — pump.fun callout terminal

Pump.fun callout terminal: every 5th pump.fun callout for a coin triggers a buy & burn of that coin and a SOL payout to holders from creator fees (dry run until launch; see Cycle engine below).

**Rename:** edit `public/brand.js` (`name`). Everything (wordmark, $TICKER, titles, copy, launch pairing) derives from it. Optional `ca` and `x` fill the contract chip and X link at launch.

## What is live vs demo
- **Live:** platform-wide pump.fun callouts (pump.fun public home-feed API polled every ~4s, with a page-scrape fallback; pushed to browsers over SSE), coin market data (DexScreener), candles (pump.fun public candles API, GeckoTerminal fallback), SOL price (pump.fun).
- **Preview (labelled in the UI):** the $SHOUT terminal chart is simulated; cycle counts are real callouts counted in dry run. No token exists yet.
- **Launch:** validates and prepares only (`POST /api/launch/prepare`). Nothing is signed, sent on-chain or charged. No keys anywhere.

## Run
```
pip install -r requirements.txt
PORT=8080 python3 server.py
```

## Cycle engine (engine.py): buy & burn + SOL to holders

Rules: every 5th distinct pump.fun callout for a coin closes a cycle (callouts are sorted by time before counting).
The coin's claimed creator fees (SOL) are split as chosen by the owner on Dec 15, 2026:

- 10% creator (CREATOR_SHARE)
- 45% buy & burn (BUYBACK_SHARE): buys the coin on the market; 100% of what was bought is burned
- 45% to holders in SOL (HOLDER_SHARE): pro-rata to a balance snapshot

Defaults (not confirmed by the owner): MIN_HOLDER_TOKENS 100,000; payouts under 0.001 SOL roll into the next cycle;
max recipients per cycle; pool / bonding-curve / burn / project wallets excluded; callers are not paid. Nobody is paid in the token.

Status: DRY RUN ONLY. The engine counts real pump.fun callouts (from when the tracker started), records cycles and
computes plans and distributions, but it holds no keys and builds, signs or sends no transactions.
executor_live.py has instruction builders (claim creator fee, Jupiter swap request, SPL burnChecked, SOL transfers)
but LIVE_BUILD_ENABLED = False; it never loads keys, signs or sends.

Storage: KV_URL (Render Key Value, free) if set, else local file. Free Key Value has no disk persistence, so state can
reset on a Key Value restart. After a restart the poller pages back to the last counted callout; misses are recorded in
possible_gaps.

API: /api/engine, /api/engine/coin/<mint|root>, /api/engine/summary?mints=, /api/engine/holders/<mint>
(needs SOLANA_RPC_URL, an indexed RPC), /api/engine/quote/<mint> (read-only Jupiter quote). Holders and quote are
limited to tracked mints, 20 requests/min per IP, with global upstream caps and caching.

Before going live: launch $SHOUT and set ROOT_MINT; fund a fee/buyback wallet and a payout wallet, with the fee wallet as
the creator-fee recipient; a server-side signer in a secrets manager/KMS with spend limits; an indexed RPC; finish and
audit the live executor (signing, sending, confirmation, retries, idempotency); durable storage and an always-on
instance; a small-amount mainnet test; explicit owner approval to enable live mode.
