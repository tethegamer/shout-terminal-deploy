"""SHOUT cycle engine.

Rules (one coin):
  * Every distinct pump.fun callout for the coin counts once.
  * Every 5th callout closes a cycle.
  * A cycle claims the coin's accrued creator fees (SOL) and splits them:
      - BUYBACK share: market-buy the coin with SOL, then burn 100% of what was bought.
      - HOLDER share: pay SOL pro-rata to eligible holders from a balance snapshot.
    Nobody is paid in the token. Callers are not paid; they only trigger cycles.

Execution modes:
  * dry-run (default, and the only mode this build can run): cycles, plans and
    distributions are computed and recorded, but nothing is claimed, bought,
    burned or sent. No keys are loaded and no transaction is built or signed.
  * live: requires a configured signer, funded wallets, a launched root token and
    the LiveExecutor send path, which is intentionally not implemented here.
"""
import json, os, threading, time, math, urllib.request

LAMPORTS = 1_000_000_000
CALLS_PER_CYCLE = 5
BUYBACK_SHARE = float(os.environ.get("BUYBACK_SHARE", "0.5"))
HOLDER_SHARE = round(1.0 - BUYBACK_SHARE, 6)
MIN_HOLDER_TOKENS = float(os.environ.get("MIN_HOLDER_TOKENS", "100000"))      # tokens (UI units) to be eligible
MIN_PAYOUT_LAMPORTS = int(os.environ.get("MIN_PAYOUT_LAMPORTS", "1000000"))   # 0.001 SOL; smaller shares roll over
MAX_RECIPIENTS = int(os.environ.get("MAX_RECIPIENTS", "500"))
TX_FEE_RESERVE_LAMPORTS = int(os.environ.get("TX_FEE_RESERVE_LAMPORTS", "10000000"))  # kept back for network fees
SOLANA_RPC_URL = os.environ.get("SOLANA_RPC_URL", "").strip()
DATA_DIR = os.environ.get("DATA_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".data"))
MAX_COINS = 3000
MAX_CYCLES_PER_COIN = 60
BURN_ADDRESS = "1nc1nerator11111111111111111111111111111111"
WSOL = "So11111111111111111111111111111111111111112"
TOKEN_PROGRAMS = ("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb")


def mode():
    return "dry-run"   # live mode is not available in this build; see LiveExecutor


# ---------------------------------------------------------------- distribution math
def split_fees(fee_lamports):
    """Split a claimed fee pool into buyback and holder parts (integer lamports)."""
    pool = max(0, int(fee_lamports) - TX_FEE_RESERVE_LAMPORTS)
    buy = int(pool * BUYBACK_SHARE)
    return {"claimed": int(fee_lamports), "reserve": int(fee_lamports) - pool, "buyback": buy, "holders": pool - buy}


def compute_distribution(holders, pool_lamports, exclude=(), min_tokens=None, min_payout=None, max_recipients=None):
    """Pro-rata SOL distribution.

    holders: list of {"owner": str, "amount": float}  (token balance in UI units, one row per owner)
    Returns {"payouts": [{"owner", "amount", "share", "lamports"}], "paid", "rollover", "eligible", "excluded"}.
    Uses largest-remainder rounding so paid + rollover == pool exactly.
    """
    min_tokens = MIN_HOLDER_TOKENS if min_tokens is None else min_tokens
    min_payout = MIN_PAYOUT_LAMPORTS if min_payout is None else min_payout
    max_recipients = MAX_RECIPIENTS if max_recipients is None else max_recipients
    pool = max(0, int(pool_lamports))
    ex = set(exclude) | {BURN_ADDRESS}
    merged = {}
    for h in holders:
        o, a = h.get("owner"), float(h.get("amount") or 0)
        if not o or a <= 0 or not math.isfinite(a):
            continue
        merged[o] = merged.get(o, 0.0) + a
    excluded = [o for o in merged if o in ex]
    elig = sorted(((o, a) for o, a in merged.items() if o not in ex and a >= min_tokens), key=lambda x: -x[1])[:max_recipients]
    # drop holders whose share would be dust, then re-split among the rest
    while elig:
        tot = sum(a for _, a in elig)
        smallest = elig[-1][1] / tot * pool
        if smallest >= min_payout or len(elig) == 1:
            break
        elig = elig[:-1]
    if not elig or pool == 0:
        return {"payouts": [], "paid": 0, "rollover": pool, "eligible": 0, "excluded": excluded}
    tot = sum(a for _, a in elig)
    raw = [(o, a, a / tot * pool) for o, a in elig]
    base = [(o, a, int(x), x - int(x)) for o, a, x in raw]
    left = pool - sum(b[2] for b in base)
    order = sorted(range(len(base)), key=lambda i: -base[i][3])
    lam = [b[2] for b in base]
    for i in order[:left]:
        lam[i] += 1
    payouts = [{"owner": o, "amount": a, "share": a / tot, "lamports": l} for (o, a, _, _), l in zip(base, lam)]
    paid = sum(p["lamports"] for p in payouts)
    return {"payouts": payouts, "paid": paid, "rollover": pool - paid, "eligible": len(payouts), "excluded": excluded}


# ---------------------------------------------------------------- holder snapshot (read-only RPC)
def _rpc(method, params, timeout=20):
    if not SOLANA_RPC_URL:
        raise RuntimeError("no_rpc")
    req = urllib.request.Request(SOLANA_RPC_URL, data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode(),
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        j = json.loads(r.read())
    if "error" in j:
        raise RuntimeError(str(j["error"])[:160])
    return j["result"]


def fetch_holders(mint):
    """All token accounts for the mint via getProgramAccounts (needs an indexed RPC such as Helius/Triton)."""
    rows = []
    for prog in TOKEN_PROGRAMS:
        res = _rpc("getProgramAccounts", [prog, {"encoding": "jsonParsed", "filters": [{"memcmp": {"offset": 0, "bytes": mint}}]}], timeout=40)
        for acc in res or []:
            info = (((acc.get("account") or {}).get("data") or {}).get("parsed") or {}).get("info") or {}
            ta = info.get("tokenAmount") or {}
            if info.get("mint") == mint and ta.get("uiAmount"):
                rows.append({"owner": info.get("owner"), "amount": float(ta["uiAmount"])})
    return rows


_hold_cache = {}
_hold_lock = threading.Lock()

def holder_snapshot(mint, exclude=()):
    now = time.time()
    with _hold_lock:
        hit = _hold_cache.get(mint)
        if hit and now - hit[0] < 300:
            return hit[1]
    if not SOLANA_RPC_URL:
        out = {"available": False, "reason": "No indexed Solana RPC is configured (SOLANA_RPC_URL), so holder balances can't be read. The public RPC blocks holder queries."}
    else:
        try:
            rows = fetch_holders(mint)
            d = compute_distribution(rows, LAMPORTS, exclude=exclude)   # shares per 1 SOL, for preview only
            out = {"available": True, "at": now, "holders": len({r['owner'] for r in rows}), "eligible": d["eligible"],
                   "per_sol": [{"owner": p["owner"], "share": round(p["share"], 6), "lamports_per_sol": p["lamports"]} for p in d["payouts"][:25]],
                   "rules": rules()}
        except Exception as e:
            out = {"available": False, "reason": "Holder query failed: " + str(e)[:140]}
    with _hold_lock:
        _hold_cache[mint] = (now, out)
    return out


# ---------------------------------------------------------------- buyback quote (read-only)
_quote_cache = {}

def buyback_quote(mint, sol=0.1):
    key = (mint, sol)
    hit = _quote_cache.get(key)
    if hit and time.time() - hit[0] < 60:
        return hit[1]
    url = ("https://lite-api.jup.ag/swap/v1/quote?inputMint=%s&outputMint=%s&amount=%d&slippageBps=300" % (WSOL, mint, int(sol * LAMPORTS)))
    try:
        req = urllib.request.Request(url, headers={"user-agent": "shout-engine/1"})
        with urllib.request.urlopen(req, timeout=12) as r:
            j = json.loads(r.read())
        route = [((s.get("swapInfo") or {}).get("label")) for s in (j.get("routePlan") or [])]
        out = {"ok": True, "sol": sol, "out_raw": j.get("outAmount"), "price_impact_pct": float(j.get("priceImpactPct") or 0) * 100, "route": route, "source": "Jupiter quote (read-only)"}
    except Exception as e:
        out = {"ok": False, "sol": sol, "error": str(e)[:120]}
    _quote_cache[key] = (time.time(), out)
    if len(_quote_cache) > 500:
        _quote_cache.clear()
    return out


def rules():
    return {"calls_per_cycle": CALLS_PER_CYCLE, "buyback_share": BUYBACK_SHARE, "holder_share": HOLDER_SHARE,
            "burn": "100% of tokens bought in the buyback are burned", "holder_payout_asset": "SOL",
            "min_holder_tokens": MIN_HOLDER_TOKENS, "min_payout_sol": MIN_PAYOUT_LAMPORTS / LAMPORTS,
            "max_recipients": MAX_RECIPIENTS, "tx_fee_reserve_sol": TX_FEE_RESERVE_LAMPORTS / LAMPORTS,
            "excluded": ["burn address", "bonding curve and pool accounts", "project buyback/payout wallets"],
            "callers_paid": False, "token_payouts": False}


# ---------------------------------------------------------------- executors
class DryRunExecutor:
    name = "dry-run"
    def execute(self, coin, cycle):
        plan = [
            {"step": "claim_creator_fees", "status": "skipped", "note": "Dry run: fee balance not claimed."},
            {"step": "buyback", "status": "skipped", "share": BUYBACK_SHARE, "note": "Dry run: no swap. Live: SOL -> coin via Jupiter into the burn wallet."},
            {"step": "burn", "status": "skipped", "note": "Dry run: nothing burned. Live: SPL burn of exactly the tokens bought."},
            {"step": "holder_snapshot", "status": "skipped", "note": "Dry run: computed on demand for preview only."},
            {"step": "pay_holders_sol", "status": "skipped", "share": HOLDER_SHARE, "note": "Dry run: no SOL sent. Live: batched SOL transfers, pro-rata."},
        ]
        cycle.update({"mode": "dry-run", "executed": False, "plan": plan, "fee_pool_sol": None, "burned_raw": None, "paid_sol": None, "txs": []})
        return cycle


class LiveExecutor:
    """Placeholder for the real executor. Building, signing and sending transactions is not
    implemented in this build on purpose. Requirements are listed in README and /api/engine."""
    name = "live"
    def __init__(self):
        raise RuntimeError("Live execution is not available in this build. Cycles run in dry-run mode only.")


# ---------------------------------------------------------------- engine
class Engine:
    def __init__(self, path=None):
        self.path = path or os.path.join(DATA_DIR, "engine.json")
        self.lock = threading.Lock()
        self.executor = DryRunExecutor()
        self.coins = {}           # mint -> {"symbol","name","seen":[ids], "count", "cycles":[...], "first", "last"}
        self.started_at = time.time()
        self.root = os.environ.get("ROOT_MINT", "").strip() or None
        self._dirty = False
        self._load()

    def _load(self):
        try:
            with open(self.path) as f:
                d = json.load(f)
            self.coins = d.get("coins") or {}
            self.started_at = d.get("started_at") or self.started_at
        except Exception:
            pass

    def save(self):
        with self.lock:
            if not self._dirty:
                return
            data = json.dumps({"started_at": self.started_at, "coins": self.coins})
            self._dirty = False
        try:
            os.makedirs(os.path.dirname(self.path), exist_ok=True)
            tmp = self.path + ".tmp"
            with open(tmp, "w") as f:
                f.write(data)
            os.replace(tmp, self.path)
        except Exception:
            pass

    def ingest(self, items):
        """Feed normalized callouts. Only callouts made after the tracker started count."""
        new_cycles = []
        with self.lock:
            for x in items:
                if x.get("chain") != "solana" or not x.get("mint") or not x.get("id"):
                    continue
                at = _ts(x.get("called_at"))
                if at is None or at < self.started_at - 5:
                    continue
                c = self.coins.get(x["mint"])
                if c is None:
                    c = self.coins[x["mint"]] = {"symbol": x.get("symbol") or "", "name": x.get("name") or "", "seen": [], "count": 0, "cycles": [], "first": at, "last": at, "pending": []}
                if x["id"] in c["seen"]:
                    continue
                c["seen"].append(x["id"]); c["seen"] = c["seen"][-400:]
                c["count"] += 1; c["last"] = max(c["last"], at)
                c["pending"].append({"id": x["id"], "caller": x.get("caller"), "at": at})
                if c["count"] % CALLS_PER_CYCLE == 0:
                    cyc = {"n": c["count"] // CALLS_PER_CYCLE, "at": time.time(), "callouts": c["pending"][-CALLS_PER_CYCLE:],
                           "range": [c["count"] - CALLS_PER_CYCLE + 1, c["count"]]}
                    self.executor.execute(x["mint"], cyc)
                    c["cycles"].append(cyc); c["cycles"] = c["cycles"][-MAX_CYCLES_PER_COIN:]
                    c["pending"] = []
                    new_cycles.append((x["mint"], cyc))
                self._dirty = True
            if len(self.coins) > MAX_COINS:
                for m, _ in sorted(self.coins.items(), key=lambda kv: kv[1]["last"])[: len(self.coins) - MAX_COINS]:
                    if m != self.root:
                        self.coins.pop(m, None)
        return new_cycles

    def coin(self, mint):
        with self.lock:
            c = self.coins.get(mint)
            c = json.loads(json.dumps(c)) if c else None
        base = {"mint": mint, "mode": mode(), "root": mint == self.root, "tracking_since": self.started_at, "rules": rules()}
        if not c:
            base.update({"count": 0, "progress": 0, "cycles": [], "tracked": False})
            return base
        base.update({"tracked": True, "symbol": c["symbol"], "count": c["count"], "progress": c["count"] % CALLS_PER_CYCLE,
                     "cycles": list(reversed(c["cycles"])), "last": c["last"], "pending": c["pending"]})
        return base

    def summary(self, mints=None):
        with self.lock:
            src = self.coins if mints is None else {m: self.coins[m] for m in mints if m in self.coins}
            return {m: {"count": c["count"], "progress": c["count"] % CALLS_PER_CYCLE, "cycles": len(c["cycles"])} for m, c in src.items()}

    def status(self):
        with self.lock:
            n = len(self.coins); cyc = sum(len(c["cycles"]) for c in self.coins.values()); calls = sum(c["count"] for c in self.coins.values())
        return {"mode": mode(), "executor": self.executor.name, "live_available": False, "root_mint": self.root,
                "tracking_since": self.started_at, "coins_tracked": n, "callouts_counted": calls, "dry_run_cycles": cyc,
                "holder_rpc_configured": bool(SOLANA_RPC_URL), "rules": rules(),
                "onchain": {"buybacks_executed": 0, "tokens_burned": 0, "sol_paid": 0, "transactions": 0},
                "requirements_for_live": REQUIREMENTS}


REQUIREMENTS = [
    "Launch the $SHOUT token on pump.fun and set ROOT_MINT / brand CA.",
    "Create and fund a fee/buyback wallet and a payout wallet; the creator-fee recipient must be the fee wallet.",
    "Provide a server-side signer (key in a secrets manager or KMS, never in chat or the repo) with spend limits.",
    "Configure an indexed Solana RPC (SOLANA_RPC_URL) for holder snapshots and sending transactions.",
    "Implement and audit the live executor: claim creator fees, Jupiter swap, SPL burn, batched SOL transfers, retries and idempotency.",
    "Persistent storage for the engine state (Render disk or a database) and an always-on instance so no callout is missed.",
    "Dry-run on mainnet with tiny amounts, then explicit owner approval to switch ENGINE_MODE to live.",
]


def _ts(s):
    if not s:
        return None
    try:
        from datetime import datetime
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).timestamp()
    except Exception:
        return None
