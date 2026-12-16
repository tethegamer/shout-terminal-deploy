#!/usr/bin/env python3
"""SHOUT callout terminal: static app + small read-only API.

No keys, no signing, no on-chain writes. Live data comes from public
pump.fun pages (platform-wide callouts), DexScreener (price / market cap)
and GeckoTerminal (candles). Everything is cached in memory.
"""
import json, math, os, re, threading, time, mimetypes, gzip, io, urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

try:
    from curl_cffi import requests as cffi
except Exception:  # pragma: no cover
    cffi = None
import urllib.request
import engine as eng
ENGINE = eng.Engine()

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, "public")
PORT = int(os.environ.get("PORT", "8080"))
CALLOUT_PAGES = ["https://pump.fun/callouts", "https://pump.fun/"]
POLL_SECONDS = int(os.environ.get("CALLOUT_POLL_SECONDS", "20"))
FAST_POLL = float(os.environ.get("CALLOUT_FAST_POLL", "4"))
MAX_CALLOUTS = 400
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
def _brand():
    try:
        m = re.search(r'name:\s*"([A-Za-z0-9]{1,16})"', open(os.path.join(PUBLIC, "brand.js")).read())
        return m.group(1) if m else "SHOUT"
    except OSError:
        return "SHOUT"
BRAND = _brand()
B58 = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$")

def http_get(url, timeout=20, impersonate=False, headers=None):
    h = {"User-Agent": UA, "Accept": "application/json, text/html;q=0.9"}
    h.update(headers or {})
    if cffi is not None:
        kw = {"impersonate": "chrome"} if impersonate else {"headers": h}
        r = cffi.get(url, timeout=timeout, **kw)
        return r.status_code, r.text
    req = urllib.request.Request(url, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")

# ---------------------------------------------------------------- cache
_cache = {}
_cache_lock = threading.Lock()

def cached(key, ttl, fn):
    now = time.time()
    with _cache_lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < ttl:
            return hit[1]
    val = fn()
    with _cache_lock:
        _cache[key] = (time.time(), val)
        if len(_cache) > 2000:
            for k in sorted(_cache, key=lambda k: _cache[k][0])[:500]:
                _cache.pop(k, None)
    return val

# ---------------------------------------------------------------- text filter
_FOLD = str.maketrans({"@": "a", "4": "a", "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "$": "s", "5": "s", "7": "t", "+": "t"})
_L = r"(?<![a-z])"
_R = r"(?![a-z])"
# strong terms: matched on leetspeak-folded text
_STRONG = re.compile("|".join([
    _L + r"n+i+g{2,}(?:a|er|ah|uh|ez)\w{0,2}",
    _L + r"f+a+g{2}[o]+t+s?" + _R,
    r"f+u+c+k\w*",
    _L + r"sh[i]t(?:s|ty|head|hole|ting|ted|coins?|post\w*|show|storm)?" + _R,
    _L + r"b[i]tch\w*",
    _L + r"cunts?" + _R,
    r"cocksuck\w*", r"motherf\w*",
    _L + r"assholes?" + _R,
    _L + r"(?:whores?|sluts?|bastards?|retards?|retarded|wetbacks?|trann(?:y|ies)|k[i]kes?|ch[i]nks?|gooks?|spics?|coons?|nazis?|hitler|rapists?|rape[sd]?)" + _R,
]), re.I)
# weak terms: matched on the raw text only, whole words, so "a55", "Pussycat", "Cockroach", "class" are left alone
_WEAK = re.compile(r"(?<![a-z0-9])(?:fags?|dicks?|cocks?|pussy|pussies|cum|ass|piss\w*|tits?|twats?|wank\w*|porn\w*|dildos?|kys)(?![a-z0-9])", re.I)

def mask(text):
    if not text or not isinstance(text, str):
        return text
    out = list(text)
    spans = [m.span() for m in _STRONG.finditer(text.translate(_FOLD))] + [m.span() for m in _WEAK.finditer(text)]
    for a, b in spans:
        for i in range(a + 1, b):
            if not out[i].isspace(): out[i] = "*"
    return "".join(out)

def has_profanity(text):
    return isinstance(text, str) and mask(text) != text

def clean_symbol(v):
    return mask((v or "").lstrip("$ ").strip())

# ---------------------------------------------------------------- callouts
class Feed:
    def __init__(self):
        self.lock = threading.Lock()
        self.items = {}
        self.version = 0
        self.fetched_at = None
        self.ok_at = None
        self.error = None
        self.cond = threading.Condition(self.lock)

    def snapshot(self):
        with self.lock:
            items = sorted(self.items.values(), key=lambda x: x["called_at"] or "", reverse=True)
            return {"version": self.version, "fetched_at": self.fetched_at, "ok_at": self.ok_at,
                    "error": self.error, "items": items}

FEED = Feed()

def _num(v):
    try:
        return float(v) if v is not None else None
    except (TypeError, ValueError):
        return None

def normalize(o):
    p = o.get("position") or {}
    co = p.get("callout") or {}
    cid = co.get("calloutId")
    mint = o.get("coinMint")
    if not cid or not mint or co.get("assetClass") not in (None, "ASSET_CLASS_TOKEN"):
        return None
    chain = (o.get("chain") or co.get("chain") or ("evm" if co.get("evmChain") else "solana")).lower()
    if chain == "solana" and not B58.match(mint):
        chain = "evm"
    thesis = mask((co.get("thesis") or "").strip())
    updates = co.get("updates") or []
    return {
        "id": cid, "mint": mint, "chain": chain,
        "name": mask(o.get("coinName") or ""), "symbol": clean_symbol(o.get("symbol")),
        "image": o.get("coinImage") or None,
        "mcap_now": _num(o.get("marketCap")),
        "caller": mask(p.get("userName") or (p.get("walletAddress") or "")[:6]),
        "avatar": p.get("profileImage") or None,
        "verified": bool(p.get("isVerified")),
        "followers": p.get("followerCount"),
        "wallet": p.get("walletAddress"),
        "called_at": co.get("calloutTimestamp"),
        "thesis": thesis[:400],
        "update": mask((updates[0].get("content") or "")[:280]) if updates else "",
        "called_mcap": _num(co.get("calledOutAtMcap")),
        "multiple": _num(co.get("multiple")),
        "max_multiple": _num(co.get("maxMultiplier")),
        "amount_held": _num(p.get("amountHeld")),
        "value_usd": _num(p.get("valueUsd")),
        "bought_usd": _num(p.get("amountBoughtUsd")),
        "pnl_usd": _num(p.get("pnlUsd")),
        "pnl_pct": _num(p.get("pnlPercentage")),
        "likes": co.get("likes") or 0, "views": co.get("viewCount") or 0,
        "url": "https://pump.fun/callouts/%s/%s" % (mint, cid),
    }

FLIGHT = re.compile(r'self\.__next_f\.push\(\[1,(".*?")\]\)<\/script>', re.S)

def scrape_callouts(url):
    status, html = http_get(url, timeout=30, impersonate=True)
    if status != 200:
        raise RuntimeError("pump.fun HTTP %s" % status)
    flight = "".join(json.loads(c) for c in FLIGHT.findall(html))
    dec = json.JSONDecoder()
    out = {}
    for m in re.finditer(r'"coinMint"', flight):
        s = flight.rfind("{", 0, m.start())
        try:
            o, _ = dec.raw_decode(flight, s)
        except ValueError:
            continue
        n = normalize(o) if isinstance(o, dict) else None
        if n:
            out[n["id"]] = n
    return list(out.values())

FEED_API = "https://frontend-api-v3.pump.fun"

def fetch_feed(path):
    st, body = http_get(FEED_API + path, timeout=15, headers={"Origin": "https://pump.fun", "Referer": "https://pump.fun/"})
    if st != 200:
        raise RuntimeError("pump.fun feed HTTP %s" % st)
    j = json.loads(body)
    out = [n for n in (normalize(o) for o in j.get("coins") or [] if isinstance(o, dict)) if n]
    return out, j.get("nextPageToken")

def merge(found, source_ok, err=None):
    try:
        ENGINE.ingest(found)
    except Exception as e:
        print("engine ingest error", e, flush=True)
    with FEED.cond:
        FEED.fetched_at = time.time()
        changed = False
        for n in found:
            if FEED.items.get(n["id"]) != n:
                FEED.items[n["id"]] = n
                changed = True
        if len(FEED.items) > MAX_CALLOUTS:
            keep = sorted(FEED.items.values(), key=lambda x: x["called_at"] or "", reverse=True)[:MAX_CALLOUTS]
            FEED.items = {x["id"]: x for x in keep}
        if source_ok:
            FEED.ok_at = FEED.fetched_at
            FEED.error = None
        else:
            FEED.error = err
        if changed:
            FEED.version += 1
            FEED.cond.notify_all()

def _iso_ts(s):
    try:
        from datetime import datetime
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).timestamp()
    except Exception:
        return None

def poll_new(backfill_pages=1, catch_up=False):
    """catch_up: page back until we reach the last callout the engine counted (after a restart or sleep)."""
    found, tok = [], None
    target = ENGINE.last_seen if catch_up else None
    pages = 40 if target else backfill_pages
    reached = target is None
    for i in range(pages):
        q = "/home-feed/new?limit=50" + ("&pageToken=" + urllib.parse.quote(tok) if tok else "")
        items, tok = fetch_feed(q)
        found += items
        oldest = min((t for t in (_iso_ts(x.get("called_at")) for x in items) if t), default=None)
        if target and oldest is not None and oldest <= target:
            reached = True
            break
        if not tok:
            break
    if target and not reached:
        oldest = min((t for t in (_iso_ts(x.get("called_at")) for x in found) if t), default=time.time())
        ENGINE.note_gap(target, oldest)
    merge(found, True)

def poll_ranked():
    items, _ = fetch_feed("/home-feed?limit=50")
    merge(items, True)

def poll_scrape():
    found, errors = [], []
    for url in CALLOUT_PAGES:
        try:
            found += scrape_callouts(url)
        except Exception as e:
            errors.append(str(e)[:160])
    merge(found, bool(found), "; ".join(errors) or "no callouts found")

_last_demand = [time.time()]

def poller():
    first = True
    last_ranked = 0
    fails = 0
    while True:
        active = time.time() - _last_demand[0] < 600 or first
        if True:
            try:
                poll_new(4 if first else 1, catch_up=first)
                fails = 0
                if time.time() - last_ranked > 60:
                    try:
                        poll_ranked()
                    except Exception:
                        pass
                    last_ranked = time.time()
            except Exception as e:
                fails += 1
                try:
                    poll_scrape()
                except Exception as e2:
                    merge([], False, str(e)[:160])
            first = False
        time.sleep(POLL_SECONDS if fails else (FAST_POLL if active else 20))

# ---------------------------------------------------------------- market data
def coin_info(mint):
    def fetch():
        st, body = http_get("https://api.dexscreener.com/tokens/v1/solana/" + mint, timeout=15)
        if st != 200:
            return {"error": "DexScreener HTTP %s" % st}
        pairs = json.loads(body) or []
        pairs = [p for p in pairs if (p.get("baseToken") or {}).get("address") == mint] or pairs
        if not pairs:
            return {"error": "not_found"}
        p = max(pairs, key=lambda p: ((p.get("liquidity") or {}).get("usd") or 0, (p.get("volume") or {}).get("h24") or 0))
        bt = p.get("baseToken") or {}
        info = p.get("info") or {}
        price = _num(p.get("priceUsd"))
        mcap = _num(p.get("marketCap")) or _num(p.get("fdv"))
        socials = {s.get("type"): s.get("url") for s in info.get("socials") or []}
        return {
            "mint": mint, "name": mask(bt.get("name")), "symbol": clean_symbol(bt.get("symbol")),
            "image": info.get("imageUrl"), "price": price, "mcap": mcap,
            "supply": (mcap / price) if price and mcap else None,
            "volume24": _num((p.get("volume") or {}).get("h24")),
            "change24": _num((p.get("priceChange") or {}).get("h24")),
            "liquidity": _num((p.get("liquidity") or {}).get("usd")),
            "pool": p.get("pairAddress"), "dex": p.get("dexId"),
            "quote": (p.get("quoteToken") or {}).get("symbol"),
            "created": p.get("pairCreatedAt"), "x": socials.get("twitter"),
            "asOf": time.time(),
        }
    def fetch_safe():
        if os.environ.get("FORCE_DEX_FAIL") == "1":
            return {"error": "DexScreener HTTP 429"}
        try:
            return fetch()
        except Exception as e:
            return {"error": "DexScreener error: " + type(e).__name__}
    return cached("coin:" + mint, 4, fetch_safe)

_meta_cache = {}
_meta_lock = threading.Lock()

def _feed_meta(mint):
    with FEED.lock:
        items = [x for x in FEED.items.values() if x.get("mint") == mint]
    items.sort(key=lambda x: x.get("called_at") or "", reverse=True)
    for x in items:
        if x.get("symbol") or x.get("name"):
            return {"symbol": x.get("symbol") or "", "name": x.get("name") or "", "image": x.get("image"), "mcap": x.get("mcap_now"), "source": "feed"}
    return None

def coin_meta(mint):
    """Name, symbol and image for a coin, independent of DexScreener: cached, then the live feed,
    then the public pump.fun coin API. Cached for an hour (positive) or 2 minutes (negative)."""
    now = time.time()
    with _meta_lock:
        hit = _meta_cache.get(mint)
    if hit and now - hit[0] < (3600 if hit[1] else 120):
        return hit[1] or _feed_meta(mint) or {}
    fb = _feed_meta(mint)
    if not fb:
        try:
            st, body = http_get(FEED_API + "/coins-v3/" + mint, timeout=8, impersonate=True,
                                headers={"Origin": "https://pump.fun", "Referer": "https://pump.fun/"})
            if st == 200:
                j = json.loads(body) or {}
                if isinstance(j, dict) and (j.get("symbol") or j.get("name")):
                    fb = {"symbol": clean_symbol(j.get("symbol")), "name": mask(j.get("name")), "image": j.get("image_uri"),
                          "mcap": _num(j.get("usd_market_cap")), "source": "pump.fun"}
        except Exception:
            pass
    with _meta_lock:
        if len(_meta_cache) > 3000:
            _meta_cache.clear()
        _meta_cache[mint] = (now, fb)
    return fb or {}

TF = {"1m": ("minute", 1), "5m": ("minute", 5), "15m": ("minute", 15),
      "1h": ("hour", 1), "4h": ("hour", 4), "1d": ("day", 1)}
PUMP_TF = ("1s", "1m", "5m", "15m", "1h", "4h", "1d")
SOL_CHAIN = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp"
_stale = {}

def ohlcv_pump(mint, tf):
    st, body = http_get("%s/candles/%s/%s?res=%s" % (FEED_API, SOL_CHAIN, mint, tf), timeout=15,
                        headers={"Origin": "https://pump.fun", "Referer": "https://pump.fun/"})
    if st != 200:
        raise RuntimeError("pump.fun candles HTTP %s" % st)
    rows = json.loads(body).get("candles") or []
    out = []
    for c in rows:
        try:
            out.append([int(c["openTimeMs"]) // 1000, float(c["open"]), float(c["high"]), float(c["low"]),
                        float(c["close"]), float(c.get("volumeUsd") or 0)])
        except (KeyError, TypeError, ValueError):
            continue
    out.sort(key=lambda r: r[0])
    return out

def ohlcv_gecko(pool, tf):
    frame, agg = TF[tf]
    url = ("https://api.geckoterminal.com/api/v2/networks/solana/pools/%s/ohlcv/%s"
           "?aggregate=%d&limit=300&currency=usd&token=base" % (pool, frame, agg))
    st, body = http_get(url, timeout=20, headers={"Accept": "application/json"})
    if st != 200:
        raise RuntimeError("GeckoTerminal HTTP %s" % st)
    rows = ((json.loads(body).get("data") or {}).get("attributes") or {}).get("ohlcv_list") or []
    return [[int(r[0]), r[1], r[2], r[3], r[4], r[5]] for r in sorted(rows, key=lambda r: r[0])]

def ohlcv(mint, tf, pool=None):
    key = "ohlcv:%s:%s" % (mint, tf)
    ttl = 2 if tf == "1s" else 8 if tf in ("1m", "5m") else 30
    def fetch():
        errs = []
        try:
            c = ohlcv_pump(mint, tf)
            if c:
                return {"candles": c, "source": "pump.fun"}
        except Exception as e:
            errs.append(str(e)[:120])
        if pool and B58.match(pool) and tf in TF:
            try:
                return {"candles": ohlcv_gecko(pool, tf), "source": "GeckoTerminal"}
            except Exception as e:
                errs.append(str(e)[:120])
        return {"candles": [], "error": "; ".join(errs) or "no candles"}
    res = cached(key, ttl, fetch)
    if res.get("candles"):
        _stale[key] = res
    elif key in _stale:
        res = dict(_stale[key], stale=True)
    return res

def sol_price():
    def fetch():
        st, body = http_get("https://frontend-api-v3.pump.fun/sol-price", timeout=10)
        return json.loads(body).get("solPrice") if st == 200 else None
    return cached("solprice", 60, fetch)

# ---------------------------------------------------------------- image proxy (allowlisted hosts only)
IMG_HOSTS = ("pump.fun", "mypinata.cloud", "ipfs.io", "dexscreener.com", "uxento.io", "defined.fi",
             "dweb.link", "nftstorage.link", "arweave.net", "twimg.com", "pinata.cloud", "w3s.link", "irys.xyz",
             "cf-ipfs.com", "j7m.io", "solanatracker.io", "jup.ag", "rapidlaunch.io", "digitaloceanspaces.com", "bags.fm",
             "axiom-cdn.io", "filebase.io", "launchblitz.ai", "gmgn.ai", "padre.gg", "trybackers.com", "netlify.app")
_img = {}
_img_bad = {}
_img_order = []
_img_lock = threading.Lock()
_img_bytes = [0]

def fetch_img(u):
    p = urllib.parse.urlparse(u)
    host = (p.hostname or "").lower()
    if p.scheme != "https" or not any(host == h or host.endswith("." + h) for h in IMG_HOSTS):
        return None
    with _img_lock:
        hit = _img.get(u)
        if hit: return hit
        if _img_bad.get(u, 0) > time.time(): return None
    if cffi is None: return None
    cands = [u]
    m = re.search(r"/ipfs/([A-Za-z0-9]{40,80})", p.path or "")
    if m:
        cid = m.group(1)
        cands = ["https://pump.mypinata.cloud/ipfs/" + cid, u, "https://gateway.pinata.cloud/ipfs/" + cid]
    val = None
    for cu in cands:
        try:
            r = cffi.get(cu, impersonate="chrome", timeout=10, allow_redirects=False)
        except Exception:
            continue
        ctype = (r.headers.get("content-type") or "").split(";")[0].strip()
        body = r.content
        if r.status_code == 200 and ctype.startswith("image/") and ctype != "image/svg+xml" and len(body) <= 2_500_000:
            val = (ctype, body)
            break
    if not val:
        with _img_lock:
            _img_bad[u] = time.time() + 600
            if len(_img_bad) > 5000: _img_bad.clear()
        return None
    with _img_lock:
        _img[u] = val; _img_order.append(u); _img_bytes[0] += len(body)
        while _img_bytes[0] > 40_000_000 and _img_order:
            old = _img_order.pop(0); v = _img.pop(old, None)
            if v: _img_bytes[0] -= len(v[1])
    return val

# ---------------------------------------------------------------- launch (prepare only)
X_RE = re.compile(r"^(?:https?://)?(?:www\.)?(?:x|twitter)\.com/([A-Za-z0-9_]{1,15})/?$|^@?([A-Za-z0-9_]{1,15})$")

def prepare_launch(d, brand=None):
    brand = BRAND
    errs = {}
    def sv(k):
        v = d.get(k)
        return v if isinstance(v, str) else ""
    name = sv("name").strip()
    ticker = sv("ticker").strip().lstrip("$").upper()
    desc = sv("description").strip()
    xin = sv("x").strip()
    img = d.get("image") if isinstance(d.get("image"), dict) else {}
    if not name: errs["name"] = "Name is required."
    elif len(name.encode()) > 32: errs["name"] = "Name must be 32 bytes or less."
    if not ticker: errs["ticker"] = "Ticker is required."
    elif not re.fullmatch(r"[A-Z0-9]{1,10}", ticker): errs["ticker"] = "Use 1-10 letters or numbers."
    if len(desc) > 500: errs["description"] = "Keep the description under 500 characters."
    if "name" not in errs and has_profanity(name): errs["name"] = "Please choose a name without slurs or profanity."
    if "ticker" not in errs and has_profanity(ticker): errs["ticker"] = "Please choose a ticker without slurs or profanity."
    if "description" not in errs and has_profanity(desc): errs["description"] = "Please remove slurs or profanity from the description."
    handle = None
    if xin:
        m = X_RE.match(xin)
        if not m: errs["x"] = "Use an X profile link like https://x.com/handle."
        else: handle = m.group(1) or m.group(2)
    if img.get("type") not in ("image/png", "image/jpeg", "image/webp"):
        errs["image"] = "Upload a PNG, JPEG or WebP image."
    elif not isinstance(img.get("size"), int) or img["size"] <= 0 or img["size"] > 2 * 1024 * 1024:
        errs["image"] = "Image must be 2 MiB or smaller."
    dev = d.get("devBuy")
    dev_sol = 0.0
    if dev not in (None, ""):
        try:
            dev_sol = float(dev)
            if not math.isfinite(dev_sol) or dev_sol < 0 or dev_sol > 50: errs["devBuy"] = "Dev buy must be between 0 and 50 SOL."
        except (TypeError, ValueError, OverflowError):
            errs["devBuy"] = "Dev buy must be a number."
    fly_note = sv("flywheelNote").strip()
    if len(fly_note) > 200: errs["flywheelNote"] = "Keep this note to 200 characters or less."
    elif fly_note and has_profanity(fly_note): errs["flywheelNote"] = "Please remove slurs or profanity from this note."
    if errs:
        return 400, {"ok": False, "errors": errs}
    return 200, {"ok": True, "live": False, "submitted": False, "prepared": {
        "flywheel": {"shoutBuyShare": 0.20, "launcherShare": 0.80, "buys": "$" + brand, "launcherNote": mask(fly_note) or None,
                     "stored": "returned with this prepared launch only; not saved on the server", "mode": eng.mode()},
        "name": name, "ticker": ticker, "description": desc,
        "x": ("https://x.com/" + handle) if handle else None,
        "image": {"type": img.get("type"), "size": img.get("size")},
        "devBuySol": dev_sol, "pairWith": "$" + brand,
        "cycle": {"calls": eng.CALLS_PER_CYCLE, "buybackBurnShare": eng.BUYBACK_SHARE, "holderSolShare": eng.HOLDER_SHARE, "holderPayoutAsset": "SOL", "tokenPayouts": False, "mode": eng.mode()},
        "wallet": (d.get("wallet") if isinstance(d.get("wallet"), str) and B58.match(d.get("wallet")) else None),
    }, "message": "Prepared only. Launching is not live: nothing was signed, sent on-chain or charged."}

# ---------------------------------------------------------------- http
SITE_ORIGIN = (os.environ.get("SITE_ORIGIN") or "https://shout-terminal.onrender.com").rstrip("/")
SPA_ROUTES = re.compile(r"^/(coins|coin/[1-9A-HJ-NP-Za-km-z]{43,44}|launch|how-it-works)?/?$")

def clamp_int(v, default, lo, hi):
    try:
        n = int(v)
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, n))

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; "
       "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'")

_global_hits = {}
_ip_hits = {}
_ip_lock = threading.Lock()

GLOBAL_PER_MIN = {"holders": 40, "quote": 60}

def global_allow(kind):
    now = time.time()
    with _ip_lock:
        hits = [t for t in _global_hits.get(kind, []) if now - t < 60]
        if len(hits) >= GLOBAL_PER_MIN.get(kind, 60):
            _global_hits[kind] = hits
            return False
        hits.append(now); _global_hits[kind] = hits
        return True

def ip_allow(ip, kind, per_min=12):
    now = time.time(); key = (ip, kind)
    with _ip_lock:
        if len(_ip_hits) > 5000:
            _ip_hits.clear()
        hits = [t for t in _ip_hits.get(key, []) if now - t < 60]
        if len(hits) >= per_min:
            _ip_hits[key] = hits
            return False
        hits.append(now); _ip_hits[key] = hits
        return True

class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "shout"

    def log_message(self, fmt, *a):
        if os.environ.get("LOG_REQUESTS"): super().log_message(fmt, *a)

    def client_ip(self):
        # Render appends the real client address as the LAST X-Forwarded-For entry; earlier entries
        # can be supplied by the client, so never key limits on the first one.
        parts = [x.strip() for x in (self.headers.get("X-Forwarded-For") or "").split(",") if x.strip()]
        # Only trust the header when the connection itself comes from a local proxy (as on Render).
        # Render sits behind Cloudflare, which overwrites CF-Connecting-IP with the real client address.
        cf = (self.headers.get("CF-Connecting-IP") or "").strip()
        peer = self.client_address[0]
        local = peer in ("127.0.0.1", "::1") or peer.startswith(("10.", "172.", "192.168."))
        ip = cf or (parts[-1] if parts and local else peer)
        try:
            import ipaddress
            return str(ipaddress.ip_address(ip))
        except ValueError:
            return self.client_address[0]

    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        super().end_headers()

    def send_json(self, code, obj, cache="no-store"):
        body = json.dumps(obj, separators=(",", ":")).encode()
        gz = "gzip" in (self.headers.get("Accept-Encoding") or "") and len(body) > 1200
        if gz: body = gzip.compress(body, 5)
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", cache)
        if gz: self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path, cache, status=200):
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if path.endswith(".js"): ctype = "text/javascript"
        if path.endswith(".ico"): ctype = "image/x-icon"
        with open(path, "rb") as f: body = f.read()
        if path.endswith(".html"):
            cpath = urllib.parse.urlparse(self.path).path.rstrip("/") or "/"
            canon = cpath if (status == 200 and SPA_ROUTES.match(cpath)) else "/"
            if canon in ("/launch", "/how-it-works"): canon = "/"
            body = body.replace(b"%BRAND%", BRAND.encode()).replace(b"%ORIGIN%", SITE_ORIGIN.encode()).replace(b"%CANON%", (SITE_ORIGIN + ("" if canon == "/" else canon)).encode() + (b"/" if canon == "/" else b""))
        gz = ctype.startswith(("text/", "image/svg", "application/json")) and "gzip" in (self.headers.get("Accept-Encoding") or "")
        if gz: body = gzip.compress(body, 6)
        self.send_response(status)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith("text/") else ""))
        self.send_header("Cache-Control", cache)
        if gz: self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD": self.wfile.write(body)

    def do_HEAD(self): self.do_GET()

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        path = u.path
        try:
            if path.startswith("/api/"):
                _last_demand[0] = time.time()
                return self.api(path, q)
            if path in ("/robots.txt", "/sitemap.xml"):
                if path == "/robots.txt":
                    body = ("User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: " + SITE_ORIGIN + "/sitemap.xml\n").encode()
                    ctype = "text/plain; charset=utf-8"
                else:
                    body = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
                            "".join("  <url><loc>%s%s</loc></url>\n" % (SITE_ORIGIN, p) for p in ("/", "/coins")) + "</urlset>\n").encode()
                    ctype = "application/xml; charset=utf-8"
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Cache-Control", "public, max-age=3600")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if self.command != "HEAD": self.wfile.write(body)
                return
            if SPA_ROUTES.match(path):
                return self.send_file(os.path.join(PUBLIC, "index.html"), "no-cache")
            fp = os.path.normpath(os.path.join(PUBLIC, path.lstrip("/")))
            if fp.startswith(PUBLIC + os.sep) and os.path.isfile(fp):
                return self.send_file(fp, "no-cache")
            if "text/html" in (self.headers.get("Accept") or ""):
                return self.send_file(os.path.join(PUBLIC, "index.html"), "no-cache", 404)
            return self.send_json(404, {"error": "not_found"})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            try: self.send_json(500, {"error": "server_error"})
            except Exception: pass

    def api(self, path, q):
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "callouts": len(FEED.items), "ok_at": FEED.ok_at})
        if path == "/api/callouts":
            snap = FEED.snapshot()
            items = snap["items"]
            if q.get("mint"): items = [x for x in items if x["mint"] == q["mint"]]
            if q.get("chain"): items = [x for x in items if x["chain"] == q["chain"]]
            snap["items"] = items[: clamp_int(q.get("take"), 120, 1, 200)]
            snap["live"] = snap["ok_at"] is not None and time.time() - snap["ok_at"] < 300
            snap["source"] = "pump.fun"
            return self.send_json(200, snap)
        if path == "/api/engine":
            return self.send_json(200, ENGINE.status())
        if path == "/api/engine/summary":
            mints = [m for m in (q.get("mints") or "").split(",") if B58.fullmatch(m)][:200]
            return self.send_json(200, {"mode": eng.mode(), "coins": ENGINE.summary(mints)})
        m = re.match(r"^/api/engine/coin/(root|[1-9A-HJ-NP-Za-km-z]{32,44})$", path)
        if m:
            mint = m.group(1)
            if mint == "root":
                if not ENGINE.root:
                    return self.send_json(200, {"mint": None, "root": True, "launched": False, "mode": eng.mode(), "count": 0, "progress": 0, "cycles": [], "tracked": False, "tracking_since": ENGINE.started_at, "rules": eng.rules()})
                mint = ENGINE.root
            d = ENGINE.coin(mint); d["launched"] = bool(ENGINE.root and mint == ENGINE.root)
            return self.send_json(200, d)
        m = re.match(r"^/api/engine/(holders|quote)/([1-9A-HJ-NP-Za-km-z]{32,44})$", path)
        if m:
            kind, mint = m.group(1), m.group(2)
            if not ip_allow(self.client_ip(), kind) or not global_allow(kind):
                return self.send_json(429, {"error": "rate_limited"})
            if mint != ENGINE.root and mint not in ENGINE.coins:
                return self.send_json(404, {"error": "not_tracked"})
            if kind == "holders":
                return self.send_json(200, eng.holder_snapshot(mint), cache="public, max-age=120")
            return self.send_json(200, eng.buyback_quote(mint, 0.1), cache="public, max-age=30")
        if path == "/api/events":
            return self.events(clamp_int(q.get("v"), -1, -1, 10**9))
        m = re.match(r"^/api/coinmeta/([1-9A-HJ-NP-Za-km-z]{32,44})$", path)
        if m:
            if not ip_allow(self.client_ip(), "meta", 30):
                return self.send_json(429, {"error": "rate_limited"})
            return self.send_json(200, dict(coin_meta(m.group(1)), mint=m.group(1)), cache="public, max-age=300")
        m = re.match(r"^/api/coin/([1-9A-HJ-NP-Za-km-z]{32,44})$", path)
        if m:
            mint = m.group(1)
            info = coin_info(mint)
            if info.get("error"):
                fb = coin_meta(mint)
                code = 404 if info.get("error") == "not_found" and not fb else 503
                return self.send_json(code, dict(info, fallback=fb, mint=mint))
            if not info.get("symbol") or not info.get("name") or not info.get("image"):
                fb = coin_meta(mint)
                info = dict(info)
                for k in ("symbol", "name", "image"):
                    if not info.get(k) and fb.get(k):
                        info[k] = fb[k]
            return self.send_json(200, info)
        m = re.match(r"^/api/ohlcv/([1-9A-HJ-NP-Za-km-z]{32,44})$", path)
        if m:
            tf = q.get("tf", "1m")
            if tf not in PUMP_TF: return self.send_json(400, {"error": "bad_tf"})
            return self.send_json(200, ohlcv(m.group(1), tf, q.get("pool")))
        if path == "/api/img":
            try:
                v = fetch_img(q.get("u", ""))
            except Exception:
                v = None
            if not v:
                self.send_response(204)
                self.send_header("Cache-Control", "public, max-age=900")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", v[0])
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("Content-Length", str(len(v[1])))
            self.end_headers()
            if self.command != "HEAD": self.wfile.write(v[1])
            return
        if path == "/api/sol-price":
            return self.send_json(200, {"solPrice": sol_price()})
        return self.send_json(404, {"error": "not_found"})

    def events(self, seen):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        self.close_connection = True
        start = time.time()
        try:
            self.wfile.write(b"retry: 3000\n\n"); self.wfile.flush()
            while time.time() - start < 240:
                with FEED.cond:
                    if FEED.version == seen:
                        FEED.cond.wait(15)
                    v = FEED.version
                _last_demand[0] = time.time()
                if v != seen:
                    seen = v
                    self.wfile.write(("event: callouts\ndata: %d\n\n" % v).encode())
                else:
                    self.wfile.write(b": ping\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path != "/api/launch/prepare":
            return self.send_json(404, {"error": "not_found"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if n < 0:
            self.close_connection = True
            return self.send_json(400, {"ok": False, "errors": {"form": "Bad request"}})
        if n > 20000:
            self.close_connection = True
            return self.send_json(413, {"error": "too_large"})
        try:
            d = json.loads(self.rfile.read(n) or b"{}")
        except (ValueError, UnicodeDecodeError):
            return self.send_json(400, {"ok": False, "errors": {"form": "Bad JSON"}})
        if not isinstance(d, dict):
            return self.send_json(400, {"ok": False, "errors": {"form": "Expected a JSON object"}})
        code, body = prepare_launch(d)
        return self.send_json(code, body)

def saver():
    while True:
        time.sleep(15)
        ENGINE.save()

def main():
    threading.Thread(target=poller, daemon=True).start()
    threading.Thread(target=saver, daemon=True).start()
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), H)
    srv.daemon_threads = True
    print("SHOUT listening on", PORT, flush=True)
    srv.serve_forever()

if __name__ == "__main__":
    main()
