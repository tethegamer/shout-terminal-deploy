(() => {
'use strict';
// ------------------------------------------------------------------ brand
const BR = window.BRAND || {};
const NAME = String(BR.name || 'SHOUT').trim();
const TICK = '$' + NAME;
const CA = String(BR.ca || '').trim();
const XURL = /^https:\/\/(x|twitter)\.com\/\w+/.test(BR.x || '') ? BR.x : '';
document.title = NAME + ' · Pump.fun callout terminal';

// ------------------------------------------------------------------ utils
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => { try { const x = new URL(u); return (x.protocol === 'https:') ? x.href : ''; } catch { return ''; } };
const IMG_HOSTS = ['pump.fun','mypinata.cloud','ipfs.io','dexscreener.com','uxento.io','defined.fi','dweb.link','nftstorage.link','arweave.net','twimg.com','pinata.cloud','w3s.link','irys.xyz','cf-ipfs.com','j7m.io','solanatracker.io','jup.ag','rapidlaunch.io','digitaloceanspaces.com','bags.fm','axiom-cdn.io','filebase.io','launchblitz.ai','gmgn.ai','padre.gg','trybackers.com','netlify.app'];
const BAD_IMG = new Set();
const imgUrl = u => { const s = safeUrl(u); if (!s) return ''; try { const h = new URL(s).hostname; if (IMG_HOSTS.some(x => h === x || h.endsWith('.' + x))) { const p = '/api/img?u=' + encodeURIComponent(s); return BAD_IMG.has(p) ? '' : p; } } catch {} return ''; };
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const COIN_MINT = /^[1-9A-HJ-NP-Za-km-z]{43,44}$/;
const short = (a, n = 4) => a ? a.slice(0, n) + '…' + a.slice(-n) : '';
function compact(n, d = 2) {
  if (n == null || !isFinite(n)) return '—';
  const a = Math.abs(n);
  const f = (v, s) => (+v.toFixed(d)).toString() + s;
  if (a >= 1e12) return f(n / 1e12, 'T');
  if (a >= 1e9) return f(n / 1e9, 'B');
  if (a >= 1e6) return f(n / 1e6, 'M');
  if (a >= 1e3) return f(n / 1e3, 'K');
  if (a >= 1) return (+n.toFixed(2)).toString();
  return (+n.toPrecision(3)).toString();
}
const usd = (n, d) => n == null || !isFinite(n) ? '—' : (n < 0 ? '-$' : '$') + compact(Math.abs(n), d);
const SUBS = '₀₁₂₃₄₅₆₇₈₉';
function fmtPrice(p) {
  if (p == null || !isFinite(p)) return '—';
  if (p === 0) return '0';
  if (p >= 1000) return compact(p);
  if (p >= 1) return p.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  if (p >= 0.0001) return p.toPrecision(5).replace(/0+$/, '');
  const s = p.toExponential(4); const exp = -parseInt(s.split('e')[1], 10);
  const zeros = exp - 1; const digits = s.split('e')[0].replace('.', '').replace(/0+$/, '');
  return '0.0' + String(zeros).split('').map(d => SUBS[d]).join('') + digits;
}
const pct = n => n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : '') + (Math.abs(n) >= 1000 ? compact(n, 1) : n.toFixed(Math.abs(n) < 10 ? 2 : 1)) + '%';
const chgCls = n => n == null || !isFinite(n) || Math.abs(n) < 0.005 ? 'flat' : n > 0 ? 'up' : 'dn';
const ARROW_UP = '<svg viewBox="0 0 24 24" style="width:11px;height:11px"><path d="M7 17L17 7M9 7h8v8"/></svg>';
const ARROW_DN = '<svg viewBox="0 0 24 24" style="width:11px;height:11px"><path d="M7 7l10 10M17 9v8H9"/></svg>';
const chgHtml = n => '<span class="chg ' + chgCls(n) + '">' + (n > 0 ? ARROW_UP : n < 0 ? ARROW_DN : '') + pct(n) + '</span>';
const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
function ago(t, now = Date.now()) {
  const s = Math.max(0, (now - new Date(t).getTime()) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return Math.round(s / 60) + 'm ago';
  if (s < 86400) return Math.round(s / 3600) + 'h ago';
  return Math.round(s / 86400) + 'd ago';
}
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const HUES = ['#0b7a54','#2563eb','#b45309','#be185d','#7c3aed','#0e7490','#dc2626','#4d7c0f','#c2410c','#4f46e5'];
const colorFor = s => HUES[hash(s) % HUES.length];
function monoTile(label, cls = 'mono-tile', extra = '') { return '<div class="' + cls + '" style="background:' + colorFor(label) + '"' + extra + '>' + esc(String(label).replace(/^\$/, '').slice(0, 2).toUpperCase()) + '</div>'; }
function imgOr(url, label, cls) {
  const u = imgUrl(url); const tile = monoTile(label || '?', cls + ' mono-tile');
  if (!u) return tile;
  return '<span class="imgor ' + cls + '">' + tile + '<img class="' + cls + '" src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>';
}
function avatar(name, url) {
  const u = imgUrl(url);
  const fall = esc(String(name || '?').slice(0, 1).toUpperCase());
  return '<div class="av" style="background:' + colorFor(name) + '">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer" >' : '') + fall + '</div>';
}
document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest && t.closest('.imgor,.av')) { BAD_IMG.add(t.getAttribute('src')); t.remove(); } }, true);
const fmtSize = b => b < 1024 ? b + ' B' : (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB';
const isPumpCoin = c => /pump$/.test(c.mint || '') || c.dex === 'pumpfun' || c.dex === 'pumpswap';
const venueUrl = c => isPumpCoin(c) ? 'https://pump.fun/coin/' + c.mint : 'https://dexscreener.com/solana/' + c.mint;
const venueName = c => isPumpCoin(c) ? 'pump.fun' : 'DexScreener';
function toast(msg, err) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2400); }
async function copy(text, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(label); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(label); } catch { toast('Copy failed', 1); } ta.remove(); }
}
async function api(path, opt = {}) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), opt.timeout || 20000);
  try {
    const r = await fetch('/api/' + path, { ...opt, signal: ctl.signal, headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; e.body = j; throw e; }
    return j;
  } finally { clearTimeout(to); }
}
const I = {
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  radio: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/></svg>',
  vol: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  shrink: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4m0 4v3a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/><path d="M21 12h-4a2 2 0 0 0 0 4h4v-4z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  verified: '<svg viewBox="0 0 24 24" class="fill vf"><path d="M12 2l2.4 2.1 3.2-.3.9 3.1 2.8 1.6-1 3 1 3-2.8 1.6-.9 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.9-3.1-2.8-1.6 1-3-1-3 2.8-1.6.9-3.1 3.2.3z"/><path d="M8 12l3 3 5-6" stroke="#fff" stroke-width="2" fill="none"/></svg>',
  pill: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-35 12 12)"/><path d="M9.7 8.7l4.6 6.6" transform="rotate(0)"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
  flame: '🔥', gift: '🎁',
};

// ------------------------------------------------------------------ pixel art (original SHOUT megaphone)
const PIX = [
 '................kk......',
 '..............kkGk...l..',
 '............kkgggk.l....',
 '..........kkggggGk......',
 '........kkglggggGk...ll.',
 '..kkkkkkglgggggggk.ll...',
 '.kGGGGkglggggggggk......',
 '.kGwwGkgggggggggGk.lllll',
 '.kGwwGkgggggggggGk......',
 '.kGGGGkggggggggGGk.ll...',
 '..kkkkkkgggggggGGk...ll.',
 '....kGk.kkgggggGGk......',
 '....kGk...kkgggGGk.l....',
 '....kGk.....kkgGGk...l..',
 '....kkk.......kkGk......',
 '................kk......',
];
const PAL = { k: '#0d3b2c', g: '#3fcf86', G: '#139a63', l: '#9fe8c2', w: '#ffffff' };
function pixelArt() {
  let r = '';
  PIX.forEach((row, y) => [...row].forEach((c, x) => { if (PAL[c]) r += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + PAL[c] + '"/>'; }));
  return '<svg class="px" viewBox="-1 -1 26 18" aria-hidden="true">' + r + '</svg>';
}

// ------------------------------------------------------------------ demo data (clearly labelled in UI)
const CALLERS = ['loudmouth','degenrae','pixelpete','trenchwitch','moonmaxi','solsurfer','bagfumbler','gm_gwen','candlelord','ape_ollie','rugdodger','snipe_sam','hodlhana','wickwatcher','fomofred','chartnerd','bondingbea','alphaali','paperhandz','dexdora'];
const MSGS = ['Dev still holding, chart looks clean','sending this one, volume picking up','early here, community is loud','bought the dip, higher lows forming','KOTH incoming?','buybacks every 5 calls is free money','calling it before it runs','this cycle burns more than the last','tight chart, low dump risk','added more, thesis unchanged','the meme writes itself','holders up 40% in the last hour','send it 📣','another cycle about to hit','x account just got a big follow','strong bid under this level','fresh wallets accumulating'];
const DEMO_DEFS = [
  { id: 'demo-' + NAME.toLowerCase(), root: true, name: NAME, symbol: NAME, desc: 'The root coin of the terminal.', calls: 187, mcap: 48200, change: 12.4, age: 3.2, rewardPerCycle: 0.395e6 },
  { id: 'demo-sdog', name: 'Shout Dog', symbol: 'SDOG', calls: 23, mcap: 9100, change: -8.1, age: 1.4, rewardPerCycle: 1.9e6 },
  { id: 'demo-echo', name: 'Echo Chamber', symbol: 'ECHO', calls: 14, mcap: 6400, change: 31.2, age: 0.8, rewardPerCycle: 2.4e6 },
  { id: 'demo-lcat', name: 'Loud Cat', symbol: 'LCAT', calls: 8, mcap: 4300, change: -22.6, age: 0.4, rewardPerCycle: 3.1e6 },
  { id: 'demo-mfrog', name: 'Megaphone Frog', symbol: 'MFROG', calls: 2, mcap: 3100, change: 4.7, age: 0.1, rewardPerCycle: 3.6e6 },
];
const SUPPLY = 1e9;
let RULES = { calls_per_cycle: 5, creator_share: 0.10, buyback_share: 0.45, holder_share: 0.45, min_holder_tokens: 100000, min_payout_sol: 0.001 };
const pctS = x => Math.round(x * 100) + '%';
const ENG_SUM = new Map();
const whenShort = s => s ? new Date(s * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
function splitBar() { return '<div class="split three" role="img" aria-label="Fee split: ' + pctS(RULES.creator_share) + ' creator, ' + pctS(RULES.buyback_share) + ' buy and burn, ' + pctS(RULES.holder_share) + ' to holders in SOL"><i style="flex:' + RULES.creator_share + '"></i><i style="flex:' + RULES.buyback_share + '"></i><i style="flex:' + RULES.holder_share + '"></i></div><div class="split-lab"><span>' + pctS(RULES.creator_share) + ' creator</span><span>🔥 ' + pctS(RULES.buyback_share) + ' buy &amp; burn</span><span>◎ ' + pctS(RULES.holder_share) + ' to holders in SOL</span></div>'; }
function splitLine() { return 'When ' + esc(TICK) + ' is live, every 5th callout will use creator fees: ' + pctS(RULES.creator_share) + ' to the creator, ' + pctS(RULES.buyback_share) + ' to buy and burn, ' + pctS(RULES.holder_share) + ' to holders in SOL.'; }
function defaultsNote() { return 'Defaults, not yet confirmed by the owner: holders need at least ' + compact(RULES.min_holder_tokens, 0) + ' tokens at the snapshot, payouts under ' + RULES.min_payout_sol + ' SOL roll into the next cycle, and callers aren’t paid. Pool, bonding curve, burn and project wallets are excluded.'; }
const Demo = { coins: new Map(), listeners: new Set() };
function demoInit() {
  const now = Date.now();
  for (const d of DEMO_DEFS) {
    const r = rng(hash(d.id + NAME));
    const c = { ...d, demo: true, pair: d.root ? 'SOL' : TICK, created: now - d.age * 864e5, feed: [], cycles: [], wallets: 0, distributed: 0, burned: 0, executing: false };
    c.price = c.mcap / SUPPLY; c.supply = SUPPLY;
    c.volume24 = c.mcap * (0.6 + r() * 2.2);
    // history: callouts going back in time
    let t = now - (40 + r() * 400) * 1000; const calls = []; const span = Math.min(c.calls, 60);
    for (let s = c.calls; s > c.calls - span; s--) { calls.push(demoCall(c, s, t, r)); t -= (60 + r() * 520) * 1000; }
    calls.reverse();
    const cycN = Math.floor(c.calls / 5);
    const callers = new Set();
    for (let k = 1; k <= cycN; k++) {
      const spent = 0.03 + r() * 0.09; const toks = c.rewardPerCycle * (0.7 + r() * 0.6);
      const wallets = Math.min(k * 5, 3 + Math.floor(k * 4.6));
      const cy = { cycle: k, from: k * 5 - 4, to: k * 5, spent: spent * 2, distributed: toks, burned: toks * (0.97 + r() * 0.06), wallets, at: 0, demo: true };
      c.cycles.push(cy); c.distributed += cy.distributed; c.burned += cy.burned;
    }
    // timestamp cycles: those inside the visible call history use the 5th call time
    const byseq = new Map(calls.map(x => [x.sequence, x]));
    let back = calls.length ? calls[0].at : now;
    for (let i = c.cycles.length - 1; i >= 0; i--) { const cy = c.cycles[i]; const fifth = byseq.get(cy.to); if (fifth) cy.at = fifth.at + 9000 + r() * 30000; else { back -= (900 + r() * 5000) * 1000; cy.at = back; } }
    c.wallets = c.cycles.length ? c.cycles[c.cycles.length - 1].wallets : 0;
    // feed = calls + cycle rows, newest first
    for (const x of calls) c.feed.push({ kind: 'call', ...x });
    for (const cy of c.cycles) if (byseq.get(cy.to)) c.feed.push({ kind: 'cycle', ...cy });
    c.feed.sort((a, b) => b.at - a.at);
    c.lastCall = calls.length ? calls[calls.length - 1].at : null;
    c.candleSeed = hash(c.id);
    c.spark = demoSpark(c);
    Demo.coins.set(c.id, c);
  }
}
function demoCall(c, seq, at, r = Math.random) {
  const caller = CALLERS[Math.floor(r() * CALLERS.length)];
  const posUsd = 2 + r() * 120; const pnl = (r() - 0.48) * 1.4;
  const amt = posUsd / c.price;
  return { id: c.id + ':' + seq, sequence: seq, caller, at, message: MSGS[Math.floor(r() * MSGS.length)], amount: amt, value: posUsd * (1 + pnl), pnlUsd: posUsd * pnl, pnlPct: pnl * 100, demo: true };
}
function demoSpark(c) {
  const r = rng(c.candleSeed + 7); const pts = []; let v = 1;
  for (let i = 0; i < 40; i++) { v *= 1 + (r() - 0.5) * 0.18; pts.push(v); }
  const end = pts[pts.length - 1]; const start = end / (1 + (c.change || 0) / 100);
  const k = start / pts[0];
  return pts.map((p, i) => p * (k + (1 - k) * i / (pts.length - 1)));
}
function demoCandles(c, tf, n = 240) {
  const sec = TFS[tf]; const r = rng(c.candleSeed + hash(tf));
  const vol = { '1s': 0.004, '1m': 0.018, '5m': 0.03, '15m': 0.05, '1h': 0.08, '4h': 0.12, '1d': 0.2 }[tf];
  const now = Math.floor(Date.now() / 1000 / sec) * sec;
  let p = 1; const raw = [];
  for (let i = 0; i < n; i++) {
    const drift = (r() - 0.48) * vol; const o = p; const cl = Math.max(0.05, o * (1 + drift));
    const hi = Math.max(o, cl) * (1 + r() * vol * 0.6); const lo = Math.min(o, cl) * (1 - r() * vol * 0.6);
    raw.push([now - (n - 1 - i) * sec, o, hi, lo, cl, (0.2 + r() * r() * 4) * c.volume24 / (86400 / sec) ]); p = cl;
  }
  const k = c.price / raw[raw.length - 1][4];
  return raw.map(x => [x[0], x[1] * k, x[2] * k, x[3] * k, x[4] * k, x[5]]);
}
// in-session simulation so the demo terminal feels live
let simTimer = null;
function demoSimStart(c) {
  demoSimStop();
  const tick = () => {
    simTimer = setTimeout(() => {
      if (!document.hidden) demoNewCall(c);
      tick();
    }, 7000 + Math.random() * 11000);
  };
  tick();
}
function demoSimStop() { clearTimeout(simTimer); simTimer = null; }
function demoNewCall(c) {
  c.calls += 1;
  const drift = (Math.random() - 0.42) * 0.03;
  c.price *= 1 + drift; c.mcap = c.price * SUPPLY; c.change += drift * 100;
  const x = { kind: 'call', ...demoCall(c, c.calls, Date.now()) };
  c.feed.unshift(x); c.lastCall = x.at;
  emitDemo(c, { type: 'call', item: x });
  if (c.calls % 5 === 0) {
    c.executing = true; emitDemo(c, { type: 'exec' });
    setTimeout(() => {
      const k = c.calls / 5 | 0; const toks = c.rewardPerCycle * (0.7 + Math.random() * 0.6);
      const prevW = c.cycles.length ? c.cycles[c.cycles.length - 1].wallets : 0;
      const cy = { kind: 'cycle', cycle: k, from: k * 5 - 4, to: k * 5, spent: 0.06 + Math.random() * 0.16, distributed: toks, burned: toks * (0.97 + Math.random() * 0.06), wallets: prevW + 1 + Math.floor(Math.random() * 4), at: Date.now(), demo: true };
      c.cycles.push(cy); c.distributed += cy.distributed; c.burned += cy.burned; c.wallets = cy.wallets; c.executing = false;
      c.feed.unshift(cy); emitDemo(c, { type: 'cycle', item: cy });
    }, 3500);
  }
}
function emitDemo(c, ev) { for (const f of Demo.listeners) f(c, ev); }

// ------------------------------------------------------------------ live callouts store (pump.fun, real)
const Live = { items: [], version: -1, ok_at: null, error: null, loaded: false, failed: false, listeners: new Set(), es: null, poll: null };
async function liveRefresh() {
  try {
    const j = await api('callouts?take=200');
    const before = new Set(Live.items.map(x => x.id));
    Live.items = j.items || []; Live.version = j.version; Live.ok_at = j.ok_at; Live.error = j.error; Live.live = j.live; Live.loaded = true; Live.failed = false;
    const fresh = Live.loaded && before.size ? Live.items.filter(x => !before.has(x.id)).map(x => x.id) : [];
    for (const f of Live.listeners) f(fresh);
  } catch (e) {
    Live.failed = true; Live.loaded = true; Live.error = e.message;
    for (const f of Live.listeners) f([]);
  }
}
function liveStart() {
  if (Live.started) return; Live.started = true;
  liveRefresh();
  const connect = () => {
    if (!window.EventSource) return;
    try {
      Live.es = new EventSource('/api/events?v=' + Live.version);
      Live.es.addEventListener('callouts', () => liveRefresh());
      Live.es.onerror = () => { /* browser retries automatically */ };
    } catch {}
  };
  connect();
  Live.poll = setInterval(() => { if (!document.hidden) liveRefresh(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) liveRefresh(); });
}
function liveCoins() {
  const m = new Map();
  for (const x of Live.items) {
    if (x.chain !== 'solana' || !B58.test(x.mint)) continue;
    let c = m.get(x.mint);
    if (!c) { c = { mint: x.mint, name: x.name, symbol: x.symbol, image: x.image, mcap: x.mcap_now, calls: [], last: 0, best: null }; m.set(x.mint, c); }
    c.calls.push(x); const t = new Date(x.called_at).getTime(); if (t > c.last) { c.last = t; c.thesis = x.thesis || x.update; }
    if (x.multiple != null && (c.best == null || x.multiple > c.best)) c.best = x.multiple;
    if (x.mcap_now != null) c.mcap = x.mcap_now;
  }
  return [...m.values()];
}

function fillGaps(rows, sec, max = 600) {
  if (!rows.length) return [];
  const end = Math.max(rows[rows.length - 1][0], Math.floor(Date.now() / 1000 / sec) * sec);
  const start = end - (max - 1) * sec;
  const out = []; let prev = null;
  for (const r of rows) { if (r[0] < start) { prev = r; continue; } if (!out.length && prev) { const c = prev[4]; for (let t = start; t < r[0]; t += sec) out.push([t, c, c, c, c, 0]); } const p = out[out.length - 1]; if (p) { const c = p[4]; for (let t = p[0] + sec; t < r[0]; t += sec) out.push([t, c, c, c, c, 0]); } out.push(r.slice()); }
  if (!out.length && prev) { const c = prev[4]; out.push([end, c, c, c, c, 0]); }
  const last = out[out.length - 1]; if (last) { const c = last[4]; for (let t = last[0] + sec; t <= end; t += sec) out.push([t, c, c, c, c, 0]); }
  return out.slice(-max);
}
// ------------------------------------------------------------------ chart
const TFS = { '1s': 1, '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 };
class Chart {
  constructor(wrap) {
    this.wrap = wrap; this.cv = document.createElement('canvas'); wrap.appendChild(this.cv);
    this.legend = document.createElement('div'); this.legend.className = 'chart-legend'; wrap.appendChild(this.legend);
    this.state = document.createElement('div'); this.state.className = 'chart-state'; wrap.appendChild(this.state);
    this.data = []; this.mult = 1; this.prefix = '$'; this.vis = null; this.off = 0; this.hover = null; this.tf = '1m';
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(wrap);
    const cv = this.cv;
    cv.addEventListener('mousemove', e => { const b = cv.getBoundingClientRect(); this.hover = { x: e.clientX - b.left, y: e.clientY - b.top }; if (this.drag) { const dx = e.clientX - this.drag.x; const step = this.cw || 6; const d = Math.round(dx / step); this.off = Math.max(0, Math.min(this.data.length - 5, this.drag.off + d)); } this.draw(); });
    cv.addEventListener('mouseleave', () => { this.hover = null; this.drag = null; this.draw(); });
    cv.addEventListener('mousedown', e => { this.drag = { x: e.clientX, off: this.off }; });
    window.addEventListener('mouseup', () => { this.drag = null; });
    cv.addEventListener('wheel', e => { if (!this.data.length) return; e.preventDefault(); const v = this.visCount(); this.vis = Math.max(12, Math.min(this.data.length, Math.round(v * (e.deltaY > 0 ? 1.15 : 0.87)))); this.draw(); }, { passive: false });
    cv.addEventListener('dblclick', () => { this.vis = null; this.off = 0; this.draw(); });
    let t0 = null;
    cv.addEventListener('touchstart', e => { const t = e.touches[0]; const b = cv.getBoundingClientRect(); this.hover = { x: t.clientX - b.left, y: t.clientY - b.top }; t0 = { x: t.clientX, off: this.off }; this.draw(); }, { passive: true });
    cv.addEventListener('touchmove', e => { const t = e.touches[0]; const b = cv.getBoundingClientRect(); this.hover = { x: t.clientX - b.left, y: t.clientY - b.top }; this.draw(); }, { passive: true });
    cv.addEventListener('touchend', () => { setTimeout(() => { this.hover = null; this.draw(); }, 1200); });
  }
  destroy() { this.ro.disconnect(); }
  setState(msg, err) { this.state.textContent = msg || ''; this.state.className = 'chart-state' + (err ? ' err' : ''); }
  set(data, { mult = 1, tf, keepView } = {}) {
    this.data = data || []; this.mult = mult; if (tf) this.tf = tf;
    if (!keepView) { this.vis = null; this.off = 0; }
    this.setState(this.data.length ? '' : this.state.textContent);
    this.draw();
  }
  visCount() { const w = this.pw || 600; return Math.min(this.data.length, this.vis || Math.max(20, Math.min(160, Math.floor(w / 7)))); }
  draw() {
    const cv = this.cv, wrap = this.wrap; const W = wrap.clientWidth, H = wrap.clientHeight; if (!W || !H) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const AX = W < 420 ? 58 : 70, BOT = 22, TOP = 22;
    const pw = W - AX, ph = H - BOT - TOP; this.pw = pw;
    const volH = ph * 0.18, priceH = ph - volH - 8;
    if (!this.data.length) { this.legend.innerHTML = ''; return; }
    const n = this.visCount(); const end = this.data.length - this.off; const start = Math.max(0, end - n);
    const vis = this.data.slice(start, end);
    const m = this.mult;
    let lo = Infinity, hi = -Infinity, vmax = 0;
    for (const c of vis) { lo = Math.min(lo, c[3] * m); hi = Math.max(hi, c[2] * m); vmax = Math.max(vmax, c[5] || 0); }
    if (hi === lo) { hi *= 1.01; lo *= 0.99; }
    const pad = (hi - lo) * 0.08; hi += pad; lo -= pad;
    const y = v => TOP + (hi - v) / (hi - lo) * priceH;
    const cw = pw / n; this.cw = cw; const bw = Math.max(1, Math.min(14, cw * 0.66));
    const x = i => (i + 0.5) * cw + (n - vis.length) * cw;
    // grid + y axis
    g.font = '10.5px "IBM Plex Mono", monospace'; g.textBaseline = 'middle';
    const ticks = 5;
    for (let i = 0; i <= ticks; i++) {
      const v = lo + (hi - lo) * i / ticks; const yy = Math.round(y(v)) + 0.5;
      g.strokeStyle = '#f1efe8'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, yy); g.lineTo(pw, yy); g.stroke();
      g.fillStyle = '#66655e'; g.fillText(this.fmt(v), pw + 8, yy);
    }
    // time axis
    g.textBaseline = 'alphabetic'; g.textAlign = 'center';
    const every = Math.max(1, Math.round(90 / cw));
    for (let i = 0; i < vis.length; i += every) {
      const xx = x(i); if (xx < 24 || xx > pw - 24) continue;
      g.fillStyle = '#66655e'; g.fillText(this.tlabel(vis[i][0]), xx, H - 6);
      g.strokeStyle = '#f5f4ef'; g.beginPath(); g.moveTo(Math.round(xx) + .5, TOP); g.lineTo(Math.round(xx) + .5, TOP + ph); g.stroke();
    }
    g.textAlign = 'left';
    // volume
    const vy0 = TOP + ph;
    vis.forEach((c, i) => { const up = c[4] >= c[1]; const hgt = vmax ? (c[5] || 0) / vmax * volH : 0; g.fillStyle = up ? 'rgba(8,160,92,.25)' : 'rgba(224,56,62,.25)'; g.fillRect(x(i) - bw / 2, vy0 - hgt, bw, hgt); });
    // candles
    vis.forEach((c, i) => {
      const up = c[4] >= c[1]; const col = up ? '#12a96a' : '#e0383e'; const xx = Math.round(x(i)) + .5;
      g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(xx, y(c[2] * m)); g.lineTo(xx, y(c[3] * m)); g.stroke();
      const yo = y(c[1] * m), yc = y(c[4] * m); g.fillStyle = col; g.fillRect(xx - bw / 2, Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo)));
    });
    // last price line
    const last = this.data[this.data.length - 1]; const lv = last[4] * m; const ly = Math.round(y(lv)) + .5; const up = last[4] >= last[1];
    if (ly > TOP - 2 && ly < TOP + priceH + 2) {
      g.setLineDash([3, 3]); g.strokeStyle = up ? '#12a96a' : '#e0383e'; g.beginPath(); g.moveTo(0, ly); g.lineTo(pw, ly); g.stroke(); g.setLineDash([]);
      this.tag(g, pw, ly, this.fmt(lv), up ? '#0a7a48' : '#c0171e', AX);
    }
    // crosshair
    let cur = vis[vis.length - 1];
    if (this.hover && this.hover.x < pw) {
      const i = Math.max(0, Math.min(vis.length - 1, Math.floor(this.hover.x / cw) - (n - vis.length))); cur = vis[i] || cur;
      const hx = Math.round(x(i)) + .5, hy = Math.round(this.hover.y) + .5;
      g.strokeStyle = '#9b9a93'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(hx, TOP); g.lineTo(hx, TOP + ph); g.moveTo(0, hy); g.lineTo(pw, hy); g.stroke(); g.setLineDash([]);
      if (hy > TOP && hy < TOP + priceH) this.tag(g, pw, hy, this.fmt(hi - (hy - TOP) / priceH * (hi - lo)), '#3c3d42', AX);
    }
    const chg = cur[1] ? (cur[4] - cur[1]) / cur[1] * 100 : 0;
    this.legend.innerHTML = (W < 420 ? '' : '<span>' + esc(new Date(cur[0] * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: this.tf === '1s' ? '2-digit' : undefined, hour12: false })) + '</span>') +
      '<span>O <b>' + this.fmt(cur[1] * m) + '</b></span><span>H <b>' + this.fmt(cur[2] * m) + '</b></span><span>L <b>' + this.fmt(cur[3] * m) + '</b></span><span>C <b style="color:' + (chg >= 0 ? '#047a45' : '#c0171e') + '">' + this.fmt(cur[4] * m) + '</b></span>' + (W < 420 ? '' : '<span>V <b>' + usd(cur[5]) + '</b></span>');
  }
  tag(g, pw, yy, text, col, AX) { g.fillStyle = col; const w = AX - 4; g.beginPath(); g.roundRect ? g.roundRect(pw + 2, yy - 9, w, 18, 4) : g.rect(pw + 2, yy - 9, w, 18); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, pw + 6, yy); g.textBaseline = 'alphabetic'; }
  fmt(v) { return this.mult === 1 ? fmtPrice(v) : usd(v); }
  tlabel(t) { const d = new Date(t * 1000); if (this.tf === '1d') return d.toLocaleDateString([], { month: 'short', day: 'numeric' }); if (this.tf === '4h' || this.tf === '1h') return d.getHours() === 0 ? d.toLocaleDateString([], { month: 'short', day: 'numeric' }) : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); if (this.tf === '1s') return d.toLocaleTimeString([], { minute: '2-digit', second: '2-digit' }); return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); }
}

// ------------------------------------------------------------------ sound
let audioCtx = null;
function beep() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); const t = audioCtx.currentTime; const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(1320, t + 0.08); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.26); } catch {} }

// ------------------------------------------------------------------ shared rows
function linkParts(t) {
  t = String(t).replace(/@\[([^\]]{1,40})\]\([0-9a-f-]{8,40}\)/gi, '@$1');
  const out = []; const re = /https?:\/\/[^\s<>"'\u0060\u201c\u201d]+/g; let last = 0, m;
  while ((m = re.exec(t))) {
    let url = m[0], tail = '';
    for (;;) { const ch = url.slice(-1); if (/[.,;:!?'"\]>\u2019\u201d]/.test(ch) || (ch === ')' && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length)) { tail = ch + tail; url = url.slice(0, -1); } else break; }
    out.push({ text: t.slice(last, m.index) }); out.push({ url }); if (tail) out.push({ text: tail }); last = m.index + m[0].length;
  }
  out.push({ text: t.slice(last) }); return out;
}
function linkLabel(u) { try { const x = new URL(u); let p = x.pathname; try { p = decodeURI(p); } catch {} return x.hostname.replace(/^www\./, '') + (p.length > 1 ? p.slice(0, 18) + (p.length > 18 ? '…' : '') : ''); } catch { return u.slice(0, 30); } }
function thesisHtml(t) {
  if (!t) return '<span style="color:var(--faint)">No thesis</span>';
  return linkParts(t).map(p => { if (p.text != null) return esc(p.text); const u = safeUrl(p.url); return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener nofollow">' + esc(linkLabel(u)) + '</a>' : esc(p.url); }).join('');
}
function thesisText(t) {
  if (!t) return '<span style="color:var(--faint)">No thesis</span>';
  return linkParts(t).map(p => esc(p.text != null ? p.text : linkLabel(p.url))).join('');
}
async function coinFromFeed(mint) {
  const hit = () => Live.items.find(x => x.mint === mint && (x.symbol || x.name));
  if (hit()) return hit();
  try { const j = await api('callouts?chain=solana&take=300'); const x = (j.items || []).find(x => x.mint === mint && (x.symbol || x.name)); if (x) return x; } catch {}
  try { const m = await api('coinmeta/' + mint); if (m && (m.symbol || m.name)) return m; } catch {}
  return null;
}
function coinMini(x) {
  const img = imgUrl(x.image);
  const inner = '<span class="imgor mt-wrap"><span class="mt" style="background:' + colorFor(x.symbol) + '">' + esc((x.symbol || x.name || '?').slice(0, 1)) + '</span>' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '</span>' + esc(x.symbol ? '$' + x.symbol.slice(0, 14) : (x.name ? String(x.name).slice(0, 16) : short(x.mint || '', 4)));
  if (x.chain === 'solana' && B58.test(x.mint)) return '<a class="coin-mini" href="/coin/' + esc(x.mint) + '" data-link>' + inner + '</a>';
  return '<span class="coin-mini">' + inner + ' <span class="chainb">' + esc(x.chain) + '</span></span>';
}
function liveRow(x, flash) {
  const pnl = x.pnl_pct;
  const pnlHtml = pnl == null ? '' : '<span class="pnl ' + (pnl >= 0 ? 'up' : 'dn') + '">PnL ' + usd(x.pnl_usd) + ' · ' + pct(pnl) + '</span>';
  const mc = (x.called_mcap ? 'called at ' + usd(x.called_mcap) : '') + (x.multiple ? ' · <b style="color:' + (x.multiple >= 1 ? 'var(--green)' : 'var(--red)') + '">' + x.multiple.toFixed(2) + 'x</b>' : '');
  return '<div class="co' + (flash ? ' flash' : '') + '" data-id="' + esc(x.id) + '">' + avatar(x.caller, x.avatar) +
    '<div><div class="r1"><span class="who">' + esc(x.caller) + '</span>' + (x.verified ? I.verified : '') +
    '<span class="when" title="' + esc(new Date(x.called_at).toLocaleString()) + '">' + I.clock + clock(x.called_at) + '</span>' +
    '<a class="ext" href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener" title="Open callout on pump.fun">' + I.ext + '</a></div>' +
    '<div class="msg">' + thesisHtml(x.thesis || x.update) + '</div>' +
    '<div class="r3">' + coinMini(x) + (x.value_usd != null ? '<span class="mono">· ' + usd(x.value_usd) + '</span>' : '') + '<span>' + mc + '</span>' + pnlHtml + '</div></div></div>';
}
function demoRow(c, x, flash) {
  if (x.kind === 'cycle') return cycleRow(c, x, flash);
  return '<div class="co' + (flash ? ' flash' : '') + '">' + avatar(x.caller) +
    '<div><div class="r1"><span class="who">' + esc(x.caller) + '</span><span class="seq">#' + x.sequence + '</span><span class="when">' + I.clock + clock(x.at) + '</span></div>' +
    '<div class="msg">' + esc(x.message) + '</div>' +
    '<div class="r3"><span class="coin-mini">' + monoTileMini(c) + compact(x.amount) + ' $' + esc(c.symbol) + '</span><span class="mono">· ' + usd(x.value) + '</span>' +
    '<span class="pnl ' + (x.pnlUsd >= 0 ? 'up' : 'dn') + '">PnL ' + usd(x.pnlUsd) + ' · ' + pct(x.pnlPct) + '</span></div></div></div>';
}
function monoTileMini(c) { return '<span class="mt" style="background:' + colorFor(c.symbol) + '">' + esc(c.symbol.slice(0, 1)) + '</span>'; }
function cycleRow(c, x, flash) {
  return '<div class="cyc-row' + (flash ? ' flash' : '') + '"><div class="l"><div>🔥 ' + compact(x.burned) + ' $' + esc(c.symbol) + ' burned</div><div>🎁 ' + compact(x.distributed) + ' to ' + x.wallets + ' wallets</div></div><div class="r">Cycle #' + x.cycle + '</div></div>';
}
function execRow(c) { return '<div class="cyc-row exec"><div class="l"><div><span class="spin"></span> Executing cycle #' + (c.calls / 5 | 0) + '</div><div style="font-weight:500">Buying back · paying callers · burning</div></div></div>'; }
function skeletonRows(n = 5) { return Array.from({ length: n }, () => '<div class="skel-row"><div class="skel a"></div><div><div class="skel b"></div><div class="skel c"></div></div></div>').join(''); }

// ------------------------------------------------------------------ coin view (terminal + coin pages)
function heroArt(c) {
  if (c.demo && c.root) return '<div class="tok-art">' + pixelArt() + '</div>';
  return imgOr(c.image, c.symbol || '?', 'tok-img');
}
class CoinView {
  constructor(el, spec) {
    this.el = el; this.spec = spec; this.tf = '1m'; this.mode = 'mcap'; this.paused = null; this.muted = true; this.newWhilePaused = 0; this.solOnly = true;
    this.timers = []; this.ticks = [];
    if (spec.demo) { this.c = Demo.coins.get(spec.id); this.feedTab = 'live'; }
    else { const li = Live.items.find(x => x.mint === spec.mint); this.c = { mint: spec.mint, symbol: li ? li.symbol : '', name: li ? li.name : '', image: li ? li.image : null, real: true }; this.feedTab = 'coin'; }
    this.render();
  }
  destroy() { this.timers.forEach(t => clearInterval(t)); demoSimStop(); if (this.chart) this.chart.destroy(); Demo.listeners.delete(this.onDemo); Live.listeners.delete(this.onLive); window.removeEventListener('keydown', this.onKey); }
  render() {
    const c = this.c; const real = !c.demo;
    this.el.innerHTML =
      (real ? '<div class="crumbs"><a href="/coins" data-link>' + I.back + 'Coins</a><span>/</span><span class="mono">' + esc(short(c.mint, 6)) + '</span></div>' : (!c.root ? '<div class="crumbs"><a href="/coins" data-link>' + I.back + 'Coins</a><span>/</span><span>$' + esc(c.symbol) + '</span><span class="tag demo">Demo coin</span></div>' : '')) +
      '<section class="card hero" id="hero"></section>' +
      '<div class="grid-main"><section class="card chart-card" id="chartCard"></section><section class="card feed-card" id="feedCard"></section></div>' +
      '<section class="card cycles" id="cycles"></section>';
    this.renderHero(); this.renderChartShell(); this.renderFeedShell(); this.renderCycles();
    this.onDemo = () => {};
    this.onLive = fresh => { if (this.feedTab !== 'coin' || real) this.renderFeed(fresh); if (fresh.length && !this.muted && this.paused == null && (this.feedTab === 'live' || real)) beep(); };
    Demo.listeners.add(this.onDemo); Live.listeners.add(this.onLive);
    this.onKey = e => { if (e.key === 'Escape' && $('#chartCard').classList.contains('full')) this.toggleFull(); };
    window.addEventListener('keydown', this.onKey);
    this.loadEng(); this.timers.push(setInterval(() => { if (!document.hidden) this.loadEng(); }, 5000));
    if (c.demo) { this.loadChart(); this.timers.push(setInterval(() => this.demoTick(), 1000)); }
    else { this.loadReal(true); this.timers.push(setInterval(() => { if (!document.hidden) this.loadReal(false); }, 3000)); }
    this.timers.push(setInterval(() => this.updateFootAgo(), 15000));
  }
  // ---- hero
  renderHero(flag) {
    const c = this.c, real = !c.demo, h = $('#hero', this.el); if (!h) return;
    const sym = c.symbol ? '$' + c.symbol : (real ? short(c.mint) : '');
    let ca;
    if (real) ca = '<span class="mono">' + esc(short(c.mint, 4)) + '</span><button data-copy="' + esc(c.mint) + '" title="Copy contract address">' + I.copy + '</button>';
    else if (c.root) ca = CA ? '<span class="mono">' + esc(short(CA, 4)) + '</span><button data-copy="' + esc(CA) + '" title="Copy contract address">' + I.copy + '</button>' : '<span class="mono">CA: TBA at launch</span>';
    else ca = '<span>' + esc(c.name) + ' · ' + esc(c.pair) + ' pair</span>';
    const pf = real ? venueUrl(c) : (c.root && CA ? 'https://pump.fun/coin/' + CA : '');
    const pfName = real ? venueName(c) : 'pump.fun';
    const e = this.eng; const k = e ? e.progress : 0; const cnt = e ? e.count : 0;
    const notLaunched = !real && !(e && e.launched); const down = !e && this.engErr;
    let segs = ''; for (let i = 0; i < 5; i++) segs += '<i class="' + (i < k ? 'on' + (flag === 'new' && i === k - 1 ? ' new' : '') : '') + '"></i>';
    const note = real ? '<div class="nl"><b>Not launched on ' + esc(NAME) + '.</b> This is a pump.fun coin ' + esc(NAME) + ' tracks in preview to show when a cycle would trigger. No buy, burn or payout happens for it.</div>'
      : '<div class="dry"><span class="tag demo">Dry run</span> No transactions until ' + esc(TICK) + ' launches with funded wallets.</div>';
    const prog = down ? '<h3>Next buy &amp; burn</h3><div class="unavail"><b>Cycle engine unavailable</b> Can’t load callout counts right now. Retrying…</div>' + note
      : '<h3>' + (real ? 'Callouts toward a cycle <span class="tag demo">preview</span>' : 'Next buy &amp; burn') + ' <button type="button" data-open="how" title="How cycles work" aria-label="How cycles work">' + I.info + '</button><span class="count">' + (e ? k : '–') + '<small>/5</small></span></h3><div class="segs">' + segs + '</div>' +
      '<div class="meta"><span>' + (!e ? 'Loading…' : notLaunched ? '<b>Starts when ' + esc(TICK) + ' launches</b>' : '<b>' + (5 - k) + ' more ' + (5 - k === 1 ? 'callout' : 'callouts') + '</b>') + '</span><span class="mono">' + (e ? (real ? 'Preview cycle #' : 'Cycle #') + (Math.floor(cnt / 5) + 1) : '') + '</span></div>' + note;
    const since = e ? (notLaunched ? 'starts at launch' : 'since ' + whenShort(e.tracking_since)) : '…';
    const na = v => down ? '—' : v;
    h.innerHTML = '<div class="tok">' + heroArt(c) + '<div style="min-width:0"><h1>' + esc(sym || '…') + '<span class="wave">' + '<i></i>'.repeat(7) + '</span></h1>' +
      '<div class="sub">' + ca + '</div>' + (pf ? '<a class="pill-link" href="' + esc(pf) + '" target="_blank" rel="noopener">' + (pfName === 'pump.fun' ? '💊 ' : '📈 ') + pfName + ' ' + I.ext + '</a>' : '<span class="pill-link off" title="Available after launch">💊 pump.fun</span>') + (c.demo ? ' <span class="tag demo">Preview</span>' : '') + '</div></div>' +
      '<div class="sep"></div><div class="progress">' + prog + '</div><div class="sep sep2"></div>' +
      '<div class="totals"><div><div class="lab"><span class="ic">📣</span>Callouts counted</div><strong>' + (down ? '—' : e ? cnt : '…') + '</strong><small>' + (down ? 'engine unavailable' : since) + '</small></div>' +
      '<div><div class="lab"><span class="ic">🔥</span>Bought &amp; burned</div><strong>' + (real ? '—' : na('0')) + '</strong><small>' + (real ? 'not a ' + esc(NAME) + ' launch' : 'nothing burned yet') + '</small></div>' +
      '<div><div class="lab"><span class="ic">◎</span>Paid to holders</div><strong>' + (real ? '—' : na('0 SOL')) + '</strong><small>' + (real ? 'not a ' + esc(NAME) + ' launch' : 'no SOL sent yet') + '</small></div></div>';
  }
  // ---- chart
  renderChartShell() {
    const c = this.c, card = $('#chartCard', this.el);
    const buyUrl = !c.demo ? venueUrl(c) : (c.root && CA ? 'https://pump.fun/coin/' + CA : '');
    card.innerHTML = '<div class="chart-head"><div><div class="k">Market cap' + (c.demo ? ' <span class="tag demo">Demo</span>' : '') + '</div><div class="v" id="hMc">—</div></div><div><div class="k">Price' + (c.demo ? ' <span class="tag demo">Demo</span>' : '') + '</div><div class="v md mono" id="hPx">—</div></div><div><div class="k">24h volume' + (c.demo ? ' <span class="tag demo">Demo</span>' : '') + '</div><div class="v md" id="hVol">—</div></div>' +
      '<div class="buy">' + (buyUrl ? '<a class="btn dark" id="buyBtn" href="' + esc(buyUrl) + '" target="_blank" rel="noopener">' + (c.symbol ? 'Buy $' + esc(c.symbol) : 'Buy on ' + (c.demo ? 'pump.fun' : venueName(c))) + ' ' + I.ext + '</a>' : '<button class="btn dark" disabled title="Trading opens at launch">Buy $' + esc(c.symbol) + ' · soon</button>') + '</div></div>' +
      '<div class="chart-tools"><div class="seg-btns" id="tfBtns">' + Object.keys(TFS).map(t => '<button type="button" data-tf="' + t + '" class="' + (t === this.tf ? 'on' : '') + '">' + t + '</button>').join('') + '</div><span class="spacer"></span>' +
      '<div class="seg-btns sans" id="modeBtns"><button type="button" data-mode="price">Price</button><button type="button" data-mode="mcap" class="on">MCap</button></div><span class="vline"></span>' +
      '<button class="tb" type="button" id="chRefresh" title="Reload chart">' + I.refresh + '</button><button class="tb" type="button" id="chFull" title="Full screen">' + I.full + '</button></div>' +
      '<div class="chart-wrap" id="chartWrap"></div><div class="chart-foot"><span id="chSrc">' + (c.demo ? 'Simulated candles · demo' : 'Loading candles…') + '</span><span>scroll to zoom · drag to pan · double-click to reset</span></div>';
    this.chart = new Chart($('#chartWrap', card));
    this.chart.setState('Loading chart…');
    $('#tfBtns', card).addEventListener('click', e => { const b = e.target.closest('[data-tf]'); if (!b) return; this.tf = b.dataset.tf; $$('#tfBtns button', card).forEach(x => x.classList.toggle('on', x === b)); this.loadChart(); });
    $('#modeBtns', card).addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b || b.disabled) return; this.mode = b.dataset.mode; $$('#modeBtns button', card).forEach(x => x.classList.toggle('on', x === b)); this.pushChart(true); });
    $('#chRefresh', card).addEventListener('click', () => { this.loadChart(true); toast('Chart reloaded'); });
    $('#chFull', card).addEventListener('click', () => this.toggleFull());
    this.updateHead();
  }
  toggleFull() { const card = $('#chartCard', this.el); const on = card.classList.toggle('full'); $('#chFull', card).innerHTML = on ? I.shrink : I.full; document.body.style.overflow = on ? 'hidden' : ''; }
  supply() { return this.c.demo ? SUPPLY : this.c.supply; }
  pushChart(keepView) { const mult = this.mode === 'mcap' && this.supply() ? this.supply() : 1; this.chart.set(this.data || [], { mult, tf: this.tf, keepView }); }
  async loadChart(force) {
    const c = this.c, tf = this.tf;
    if (c.demo) { c._candles = c._candles || {}; if (!c._candles[tf] || force) c._candles[tf] = demoCandles(c, tf); this.data = c._candles[tf]; this.pushChart(); return; }
    this.chart.setState(this.data && this.data.length ? '' : 'Loading chart…');
    try {
      const j = await api('ohlcv/' + c.mint + '?tf=' + tf + (c.pool ? '&pool=' + c.pool : ''));
      if (tf !== this.tf) return;
      if (j.error && !(j.candles || []).length) throw new Error(j.error);
      this.data = fillGaps(j.candles || [], TFS[tf], tf === '1s' ? 300 : 600); this.lastOhlcv = Date.now();
      const src = $('#chSrc', this.el); if (src) src.textContent = (j.source || 'pump.fun') + ' candles' + (j.stale ? ' · cached' : '');
      if (!this.data.length) this.chart.setState('No trades in this range yet');
      else this.chart.setState('');
      this.pushChart(!force && this._keep === tf); this._keep = tf;
    } catch (e) { this.data = []; this.pushChart(); this.chart.setState('Chart unavailable right now (' + e.message + '). Retrying…', true); }
  }
  demoTick() {
    const c = this.c; if (document.hidden) return;
    const jitter = 1 + (Math.random() - 0.5) * 0.004; c.price *= jitter; c.mcap = c.price * SUPPLY;
    const arr = c._candles && c._candles[this.tf]; if (!arr || !arr.length) return;
    const sec = TFS[this.tf]; const now = Math.floor(Date.now() / 1000 / sec) * sec; const last = arr[arr.length - 1];
    if (now > last[0]) { arr.push([now, last[4], Math.max(last[4], c.price), Math.min(last[4], c.price), c.price, c.volume24 / (86400 / sec) * Math.random()]); if (arr.length > 600) arr.shift(); }
    else { last[4] = c.price; last[2] = Math.max(last[2], c.price); last[3] = Math.min(last[3], c.price); last[5] += c.volume24 / 86400 * Math.random(); }
    this.pushChart(true); this.updateHead();
  }
  async loadReal(first) {
    const c = this.c;
    try {
      const j = await api('coin/' + c.mint);
      if (j && j.error) { const er = new Error(j.error); er.status = j.error === 'not_found' ? 404 : 503; er.body = j; throw er; }
      const li0 = Live.items.find(x => x.mint === c.mint);
      if (!j.symbol && !j.name) { const fb = await coinFromFeed(c.mint); if (fb) { j = Object.assign({}, j, { symbol: fb.symbol, name: fb.name, image: j.image || fb.image }); } }
      Object.assign(c, { name: j.name || c.name, symbol: j.symbol || c.symbol, image: j.image || c.image || (li0 && li0.image) || null, price: j.price, mcap: j.mcap, supply: j.supply || (/pump$/.test(c.mint) ? 1e9 : null), volume24: j.volume24, change: j.change24, pool: j.pool, dex: j.dex });
      c.loadErr = null;
      if (first || !this._shown) { this._shown = true; this.renderHero(); const bb = $('#buyBtn', this.el); if (bb) { bb.innerHTML = 'Buy $' + esc(c.symbol || '') + ' ' + I.ext; bb.href = venueUrl(c); } const tb = $('#feedCard [data-tab=coin]', this.el); if (tb) tb.innerHTML = esc(c.symbol ? '$' + c.symbol : (c.name || 'Coin')) + ' calls <span class="tag live">live</span>'; document.title = (c.symbol ? '$' + c.symbol : c.name || short(c.mint, 4)) + ' · ' + NAME; this.loadChart(); if (!c.supply) $('#modeBtns [data-mode=mcap]', this.el).disabled = true; }
      // live ticks for 1s & last-candle updates
      if (c.price) {
        if (false) {}
        else if (this.data && this.data.length) {
          const last = this.data[this.data.length - 1]; last[4] = c.price; last[2] = Math.max(last[2], c.price); last[3] = Math.min(last[3], c.price); this.pushChart(true);
          if (Date.now() - (this.lastOhlcv || 0) > (this.tf === '1s' ? 3000 : TFS[this.tf] <= 300 ? 10000 : 45000)) this.loadChart();
        }
      }
      this.updateHead();
    } catch (e) {
      if (first || !this._shown) {
        this._shown = true;
        c.loadErr = e.status === 404 ? 'DexScreener has no pair for this mint yet.' : 'Market data unavailable (' + e.message + ').';
        let li = Live.items.find(x => x.mint === c.mint);
        if (!li) li = await coinFromFeed(c.mint);
        if (e.status === 404 && !li && !c.symbol && !fb.symbol) { this.destroy(); notFound(this.el, 'Coin not found', 'No market or callouts exist for <span class="mono">' + esc(short(c.mint, 6)) + '</span>. Check the mint address.'); return; }
        const fb = (e.body && e.body.fallback) || {};
        if (li) { c.symbol = c.symbol || li.symbol; c.name = c.name || li.name; c.image = c.image || li.image; c.mcap = li.mcap_now; }
        if (li) c.symbol = c.symbol || li.symbol || '';
        c.symbol = c.symbol || fb.symbol || ''; c.name = c.name || fb.name || ''; c.image = c.image || fb.image || null; if (!c.mcap && fb.mcap) c.mcap = fb.mcap;
        const tb = $('#feedCard [data-tab=coin]', this.el); if (tb) tb.innerHTML = esc(c.symbol ? '$' + c.symbol : (c.name || 'Coin')) + ' calls <span class="tag live">live</span>';
        document.title = (c.symbol ? '$' + c.symbol : c.name || short(c.mint, 4)) + ' · ' + NAME;
        if (/pump$/.test(c.mint)) c.supply = c.supply || 1e9;
        if (c.mcap && c.supply) c.price = c.mcap / c.supply;
        this.renderHero(); this.updateHead(); this.loadChart();
        const bb = $('#buyBtn', this.el); if (bb) bb.innerHTML = (c.symbol ? 'Buy $' + esc(c.symbol) : 'Buy on ' + venueName(c)) + ' ' + I.ext;
      } else if (Date.now() - (this.lastOhlcv || 0) > 15000) this.loadChart();
    }
  }
  updateHead() {
    const c = this.c; const el = this.el; const mc = $('#hMc', el); if (!mc) return;
    mc.innerHTML = usd(c.mcap) + ' ' + (c.change != null ? chgHtml(c.change) : '');
    $('#hPx', el).textContent = c.price ? '$' + fmtPrice(c.price) : '—';
    $('#hVol', el).textContent = usd(c.volume24);
  }
  // ---- feed
  renderFeedShell() {
    const c = this.c, card = $('#feedCard', this.el), real = !c.demo;
    const tabs = real ? [['coin', c.symbol ? '$' + c.symbol + ' calls' : (c.name ? esc(c.name) + ' calls' : 'Coin calls'), '<span class="tag live">live</span>'], ['live', 'All pump.fun', '<span class="tag live">live</span>']]
      : [['coin', TICK, '<span class="tag idle">soon</span>'], ['live', 'pump.fun', '<span class="tag live">live</span>']];
    card.innerHTML = '<div class="feed-head"><h2>' + I.radio + 'Live callouts</h2><span id="liveTag"></span><div class="acts"><button type="button" id="fMute" title="Sound on new callouts">' + I.mute + '</button><button type="button" id="fPause" title="Pause feed">' + I.pause + '</button></div></div>' +
      '<div class="feed-tabs" role="tablist">' + tabs.map(t => '<button type="button" role="tab" data-tab="' + t[0] + '" class="' + (t[0] === this.feedTab ? 'on' : '') + '">' + esc(t[1]) + ' ' + t[2] + '</button>').join('') + '</div>' +
      '<div class="feed-filter" id="fFilter"><label><input type="checkbox" id="fSol" checked> Solana only</label><span id="fCount" style="margin-left:auto"></span></div>' +
      '<div class="feed-list" id="fList">' + skeletonRows() + '</div><div class="feed-foot" id="fFoot"></div>';
    card.querySelector('.feed-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; this.feedTab = b.dataset.tab; $$('.feed-tabs button', card).forEach(x => x.classList.toggle('on', x === b)); this.paused = null; this.newWhilePaused = 0; this.syncPause(); $('#fList', card).scrollTop = 0; this.renderFeed(); });
    $('#fMute', card).addEventListener('click', e => { this.muted = !this.muted; e.currentTarget.innerHTML = this.muted ? I.mute : I.vol; e.currentTarget.classList.toggle('on', !this.muted); e.currentTarget.title = this.muted ? 'Sound on new callouts' : 'Mute'; if (!this.muted) beep(); });
    $('#fPause', card).addEventListener('click', () => { if (this.paused == null) { this.paused = this.currentIds(); } else { this.paused = null; this.newWhilePaused = 0; } this.syncPause(); this.renderFeed(); });
    $('#fSol', card).addEventListener('change', e => { this.solOnly = e.target.checked; this.renderFeed(); });
    this.renderFeed();
  }
  syncPause() { const b = $('#fPause', this.el); if (!b) return; b.innerHTML = this.paused == null ? I.pause : I.play; b.classList.toggle('on', this.paused != null); b.title = this.paused == null ? 'Pause feed' : 'Resume feed'; }
  liveItems() {
    let items = Live.items;
    if (this.c.real && this.feedTab === 'coin') items = items.filter(x => x.mint === this.c.mint);
    else if (this.c.demo && this.feedTab === 'coin') items = CA ? items.filter(x => x.mint === CA) : [];
    else if (this.solOnly) items = items.filter(x => x.chain === 'solana');
    return items;
  }
  currentIds() { return this.isDemoFeed() ? new Set(this.c.feed.map(x => x.id || 'cy' + x.cycle)) : new Set(this.liveItems().map(x => x.id)); }
  isDemoFeed() { return false; }
  renderFeed(fresh = []) {
    const card = $('#feedCard', this.el); if (!card) return; const list = $('#fList', card); const c = this.c;
    $('#fFilter', card).style.display = (this.feedTab === 'coin') ? 'none' : '';
    const freshSet = new Set(fresh);
    let html = '', count = 0;
    if (this.isDemoFeed()) {
      let items = c.feed;
      if (this.paused) { const nw = items.filter(x => !this.paused.has(x.id || 'cy' + x.cycle)).length; this.newWhilePaused = nw; items = items.filter(x => this.paused.has(x.id || 'cy' + x.cycle)); }
      html = (c.executing && !this.paused ? execRow(c) : '') + items.slice(0, 80).map(x => demoRow(c, x, freshSet.has(x.id || 'cy' + x.cycle))).join('');
      count = items.length;
      $('#liveTag', card).innerHTML = '<span class="tag demo">DEMO</span>';
      if (!items.length) html = '<div class="empty"><b>No callouts yet</b>Waiting for the first callout on $' + esc(c.symbol) + '.</div>';
    } else {
      if (!Live.loaded && !(c.demo && this.feedTab === 'coin')) { list.innerHTML = skeletonRows(); $('#liveTag', card).innerHTML = '<span class="tag idle">connecting</span>'; this.renderFoot(); return; }
      let items = this.liveItems();
      if (this.paused) { this.newWhilePaused = items.filter(x => !this.paused.has(x.id)).length; items = items.filter(x => this.paused.has(x.id)); }
      count = items.length;
      html = items.slice(0, 120).map(x => liveRow(x, freshSet.has(x.id))).join('');
      const ok = !Live.failed && Live.live;
      $('#liveTag', card).innerHTML = ok ? '<span class="tag live">LIVE</span>' : (Live.failed || Live.error ? '<span class="tag err">offline</span>' : '<span class="tag idle">idle</span>');
      if (!items.length) {
        if (Live.failed) html = '<div class="empty"><b>Can’t reach the feed</b>We’ll keep retrying in the background.<br><button class="btn ghost sm" data-retry>Retry now</button></div>';
        else if (c.demo && this.feedTab === 'coin') html = '<div class="empty"><b>' + esc(TICK) + ' isn’t launched yet</b>Its pump.fun callouts will show here and count toward each buy &amp; burn.</div>';
        else if (c.real && this.feedTab === 'coin') html = '<div class="empty"><b>No live callouts for this coin yet</b>We list callouts pump.fun surfaces platform-wide. New ones appear here instantly.</div>';
        else html = '<div class="empty"><b>Waiting for the next callout</b>' + (Live.error ? 'pump.fun didn’t answer the last check. Retrying.' : 'Listening to pump.fun…') + '</div>';
      }
    }
    const keep = list.scrollTop; list.innerHTML = html; list.scrollTop = keep;
    const rt = list.querySelector('[data-retry]'); if (rt) rt.addEventListener('click', () => { list.innerHTML = skeletonRows(3); liveRefresh(); });
    $('#fCount', card).textContent = !this.isDemoFeed() && count ? count + ' callouts' : '';
    this.renderFoot();
  }
  renderFoot() {
    const card = $('#feedCard', this.el); const foot = $('#fFoot', card); const c = this.c;
    const src = this.isDemoFeed() ? '<b>🎲 Simulated for the preview</b>' : '<b>💊 pump.fun · public callouts</b>';
    let right;
    if (this.paused) right = '<button class="resume" type="button" id="fResume">Resume feed →' + (this.newWhilePaused ? ' (' + this.newWhilePaused + ' new)' : '') + '</button>';
    else right = '<span id="fAgo">' + this.agoText() + '</span>';
    foot.innerHTML = src + right;
    const r = $('#fResume', foot); if (r) r.addEventListener('click', () => { this.paused = null; this.newWhilePaused = 0; this.syncPause(); this.renderFeed(); });
  }
  agoText() {
    if (this.isDemoFeed()) return this.c.lastCall ? 'Last call ' + ago(this.c.lastCall) : 'No recent calls';
    const items = this.liveItems(); if (!items.length) return Live.ok_at ? 'Checked ' + ago(Live.ok_at * 1000) : '';
    return 'Last call ' + ago(items[0].called_at);
  }
  updateFootAgo() { const a = $('#fAgo', this.el); if (a) a.textContent = this.agoText(); }
  // ---- cycles
  async loadEng() {
    const c = this.c;
    try { const e = await api('engine/coin/' + (c.demo ? 'root' : c.mint));
      const okNum = v => typeof v === 'number' && isFinite(v);
      if (!e || e.error || !okNum(e.count) || !okNum(e.progress) || !Array.isArray(e.cycles)) { const er = new Error('engine unavailable'); er.status = 503; throw er; }
      const prev = this.eng; this.eng = e; this.engErr = false;
      const changed = !prev || prev.count !== e.count || prev.cycles.length !== e.cycles.length;
      if (changed) { this.renderHero(prev && e.count > prev.count ? 'new' : null); this.renderCycles(prev && e.cycles.length > prev.cycles.length); }
      if (!this._extras) { this._extras = true; this.loadExtras(); }
    } catch (err) { this.engErr = true; if (this.eng && err && /engine unavailable/.test(err.message)) this.eng = null; if (!this.eng) { this.renderHero(); this.renderCycles(); const el = $('#cycles', this.el); if (el && !el.innerHTML) el.innerHTML = '<div class="empty"><b>Cycle engine unavailable</b>Retrying…</div>'; } }
  }
  async loadExtras() {
    const c = this.c; const box = () => $('#cycExtras', this.el);
    if (c.demo) { this._ex = '<div class="ex"><h4>◎ Holder SOL payouts</h4><p>The holder snapshot starts when ' + esc(TICK) + ' launches. Until then there are no balances to pay, so no amounts are shown.</p></div>'; if (box()) box().innerHTML = this._ex; return; }
    if (!this.eng || this.eng.tracked === false) { const html0 = '<div class="ex"><h4>◎ Holder SOL payout preview</h4><p>No cycle is tracked for this coin, so there is no holder snapshot. No payout amounts are shown.</p><p class="src">' + defaultsNote() + '</p></div>'; this._ex = html0; if (box()) box().innerHTML = html0; return; }
    const [h, q] = await Promise.all([api('engine/holders/' + c.mint).catch(() => null), isPumpCoin(c) ? api('engine/quote/' + c.mint).catch(() => null) : Promise.resolve(null)]);
    let html = '<div class="ex"><h4>🔥 Buyback preview</h4>';
    if (q && q.ok && q.out_raw) html += '<p>Right now <b>' + q.sol + ' SOL</b> of buyback would buy about <b>' + compact(Number(q.out_raw) / 1e6) + ' ' + esc(c.symbol ? '$' + c.symbol : (c.name || short(c.mint) + ' tokens')) + '</b>, and all of it would be burned if this coin ran the cycle. <span class="src">Jupiter quote · read-only · price impact ' + q.price_impact_pct.toFixed(2) + '% · ' + esc((q.route || []).join(' → ')) + '</span></p>';
    else html += '<p>No live quote available for this coin right now.</p>';
    html += '</div><div class="ex"><h4>◎ Holder SOL payout preview</h4>';
    if (h && h.available) html += '<p>' + h.eligible + ' of ' + h.holders + ' holders would be eligible. Share of each 1 SOL paid out:</p><table class="mini"><tbody>' + h.per_sol.slice(0, 10).map(r => '<tr><td class="mono">' + esc(short(r.owner, 4)) + '</td><td>' + (r.share * 100).toFixed(2) + '%</td><td class="mono">' + (r.lamports_per_sol / 1e9).toFixed(4) + ' SOL</td></tr>').join('') + '</tbody></table>';
    else html += '<p>' + esc((h && h.reason) || 'Holder data unavailable.') + ' No payout amounts are shown.</p>';
    html += '<p class="src">' + defaultsNote() + '</p></div>';
    this._ex = html; if (box()) box().innerHTML = html;
  }
  renderCycles(flash) {
    const c = this.c, el = $('#cycles', this.el); if (!el) return; const e = this.eng; const sym = c.symbol ? '$' + c.symbol : 'the coin';
    const cyc = e ? e.cycles : [];
    const real = !c.demo;
    const head = '<div class="cycles-head"><h2>' + I.box + (real ? 'Preview cycles' : 'Cycle history') + '</h2><span class="count-badge">' + (!e && this.engErr ? '—' : cyc.length) + '</span><span class="tag demo">' + (real ? 'Not a ' + esc(NAME) + ' launch' : 'Dry run') + '</span>' +
      '<div class="wallets"><span>Buyback &amp; burn wallet<span class="addr-chip">set at launch</span></span><span>SOL payout wallet<span class="addr-chip">set at launch</span></span></div></div>';
    const rules = (real ? '<div class="nl wide"><b>Not launched on ' + esc(NAME) + '.</b> These rows show when a cycle <i>would</i> have triggered if this coin had launched here. Nothing was claimed, bought, burned or paid.</div>' : '') +
      '<div class="rules"><div><b>🔥 ' + pctS(RULES.buyback_share) + ' buy &amp; burn</b><span>When live, every 5th callout will use this share of the claimed creator fees to buy ' + esc(sym) + ' on the market, and every token bought will be burned.</span></div>' +
      '<div><b>◎ ' + pctS(RULES.holder_share) + ' to holders in SOL</b><span>When live, this share will be paid in SOL, pro-rata to holders at the snapshot. Nobody will be paid in the token. ' + pctS(RULES.creator_share) + ' goes to the creator.</span></div></div>' +
      '<p class="fine pad">' + defaultsNote() + '</p>';
    let body;
    if (!e) body = this.engErr ? '<div class="empty"><b>Cycle engine unavailable</b>Can’t load cycles right now. Retrying…</div>' : '<div class="empty">Loading cycles…</div>';
    else if (!cyc.length) body = '<div class="empty"><b>No cycles yet</b>' + (c.demo && !e.launched ? 'Cycles start once ' + esc(TICK) + ' launches. ' + splitLine() + '' : (real ? 'A preview row is recorded at every 5th callout counted ' : 'A dry-run cycle is recorded at every 5th callout counted ') + (e.tracking_since ? 'since ' + whenShort(e.tracking_since) : '') + '. ' + (5 - e.progress) + ' to go.') + '</div>';
    else {
      const show = this.cycShow || 10; const rows = cyc.slice(0, show);
      body = '<div class="table-scroll"><table class="tbl stack"><thead><tr><th>Cycle</th><th>Callouts</th><th>Recorded</th><th>Buy &amp; burn</th><th>Holders (SOL)</th><th class="rc">Status</th></tr></thead><tbody>' +
        rows.map((x, i) => '<tr class="' + (flash && i === 0 ? 'flash' : '') + '"><td data-l="Cycle"><b>#' + x.n + '</b></td><td data-l="Callouts" class="num">#' + x.range[0] + '–' + x.range[1] + '</td><td data-l="Recorded" title="' + esc(new Date(x.at * 1000).toLocaleString()) + '">' + ago(x.at * 1000) + '</td><td data-l="Buy &amp; burn" class="num">' + pctS(RULES.buyback_share) + ' of fees · not executed</td><td data-l="Holders (SOL)" class="num">' + pctS(RULES.holder_share) + ' of fees · not paid</td><td class="rc" data-l="Status"><span class="tag demo" title="Dry run: no transaction was built, signed or sent">dry run · no tx</span></td></tr>').join('') +
        '</tbody></table></div>' + (cyc.length > show ? '<div class="more-row"><button class="btn ghost sm" id="cycMore">Show more (' + (cyc.length - show) + ')</button></div>' : '');
    }
    const storeNote = '<p class="fine pad store-note">Counts are kept in free storage: they can reset, and callouts can be missed, while the free instance sleeps or the free Key Value store restarts.</p>';
    el.innerHTML = head + rules + body + storeNote + '<div class="extras" id="cycExtras">' + (this._ex || '') + '</div>';
    const m = $('#cycMore', el); if (m) m.addEventListener('click', () => { this.cycShow = (this.cycShow || 10) + 15; this.renderCycles(); });
  }

}

// ------------------------------------------------------------------ coins page
function sparkSvg(pts, up) {
  if (!pts || pts.length < 2) return '';
  const W = 260, H = 62; const lo = Math.min(...pts), hi = Math.max(...pts); const sp = hi - lo || 1;
  const xy = pts.map((p, i) => [i / (pts.length - 1) * W, 4 + (hi - p) / sp * (H - 8)]);
  const line = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const col = up ? '#12a96a' : '#e0383e'; const id = 'g' + Math.random().toString(36).slice(2, 8);
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".22"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs><path d="' + line + 'L' + W + ' ' + H + 'L0 ' + H + 'Z" fill="url(#' + id + ')"/><path d="' + line + '" fill="none" stroke="' + col + '" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>';
}
function demoCard(c) {
  return '<a class="card coin-card" href="/' + (c.root ? '' : 'coin/' + c.id) + '" data-link><div class="top-row">' + (c.root ? '<div class="ci" style="display:grid;place-items:center;background:#effaf4">' + '<span style="width:34px;height:28px;display:block">' + pixelArt().replace('<svg', '<svg style="width:34px;height:28px"') + '</span></div>' : monoTile(c.symbol, 'ci mono-tile')) +
    '<div style="min-width:0"><h3>$' + esc(c.symbol) + ' <span class="tag demo">demo</span></h3><div class="nm">' + esc(c.name) + ' · ' + esc(c.pair) + ' pair</div></div><span class="arrow">' + I.ext + '</span></div>' +
    '<div class="mc">' + usd(c.mcap) + ' ' + chgHtml(c.change) + '</div>' + sparkSvg(c.spark, c.change >= 0) +
    '<div class="bottom"><div><span>📣 Calls</span><strong>' + c.calls.toLocaleString() + '</strong></div><div><span>🎁 Distributed</span><strong>' + compact(c.distributed) + '</strong></div><div><span>🔥 Burned</span><strong>' + compact(c.burned) + '</strong></div><b class="five" title="Callouts toward next cycle">' + (c.calls % 5) + '/5</b></div></a>';
}
function engPill(m) { const v = ENG_SUM.get(m); return v ? ' <span class="five" title="Preview: callouts counted by ' + esc(NAME) + ' since tracking started, toward a cycle. Not a ' + esc(NAME) + ' launch, so nothing executes.">' + v.progress + '/5 preview</span>' : ''; }
function liveCard(c) {
  const img = imgUrl(c.image);
  const callers = [...new Map(c.calls.map(x => [x.caller, x])).values()].slice(0, 5);
  return '<a class="card coin-card" href="/coin/' + esc(c.mint) + '" data-link><div class="top-row">' + imgOr(c.image, c.symbol || c.name || '?', 'ci') +
    '<div style="min-width:0"><h3>' + esc(c.symbol ? '$' + c.symbol.slice(0, 16) : (c.name ? String(c.name).slice(0, 18) : short(c.mint, 4))) + ' <span class="tag live">live</span></h3><div class="nm">' + esc(c.name || '') + ' · ' + esc(short(c.mint)) + '</div></div><span class="arrow">' + I.ext + '</span></div>' +
    '<div class="mc">' + usd(c.mcap) + engPill(c.mint) + (c.best != null ? ' <span class="chg ' + (c.best >= 1 ? 'up' : 'dn') + '">best call ' + c.best.toFixed(2) + 'x</span>' : '') + '</div>' +
    '<div class="thesis">' + thesisText(c.thesis) + '</div>' +
    '<div class="bottom" style="grid-template-columns:auto 1fr auto"><div><span>📣 ' + (ENG_SUM.get(c.mint) ? 'Calls counted' : 'Calls in feed') + '</span><strong>' + (ENG_SUM.get(c.mint) ? ENG_SUM.get(c.mint).count : c.calls.length) + '</strong></div><div class="callers" style="justify-self:center">' + callers.map(x => avatar(x.caller, x.avatar)).join('') + '</div><div style="text-align:right"><span style="justify-content:flex-end">Last call</span><strong style="font-size:12.5px">' + ago(c.last) + '</strong></div></div></a>';
}
class CoinsView {
  constructor(el) {
    this.el = el; const qs = new URLSearchParams(location.search);
    this.q = qs.get('q') || ''; this.sort = ['Most calls', 'Newest', 'Most cycles'].includes(qs.get('sort')) ? qs.get('sort') : 'Most calls';
    el.innerHTML = '<div class="page-head"><h1>Coins</h1><span class="count-badge" id="cCount"></span><div class="tools"><label class="search' + (this.q ? ' has' : '') + '" id="sBox">' + I.search + '<input id="sIn" type="search" placeholder="Search name, ticker, mint" autocomplete="off" spellcheck="false" value="' + esc(this.q) + '"><button type="button" class="clr" id="sClr" title="Clear">' + I.close + '</button></label>' +
      '<div class="select"><select id="sSort" aria-label="Sort">' + ['Most calls', 'Newest', 'Most cycles'].map(s => '<option' + (s === this.sort ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' + I.chev + '</div></div></div>' +
      '<div class="sec-title">Launched on ' + esc(NAME) + '<small>No coins have launched yet.</small></div><div class="card empty launched-empty"><b>Nothing launched yet</b>' + splitLine() + ' Right now this is a dry run.<br><button class="btn mint sm" type="button" data-open="launch">Launch a coin</button> <button class="btn ghost sm" type="button" data-open="how">How it works</button></div>' +
      '<div class="sec-title">Called on pump.fun right now <span class="tag live">Live</span><small id="liveNote"></small></div><div class="coin-grid" id="gLive"></div>';
    const inp = $('#sIn', el); let deb;
    inp.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { this.q = inp.value; $('#sBox', el).classList.toggle('has', !!this.q); this.sync(); this.draw(); }, 60); });
    $('#sClr', el).addEventListener('click', e => { e.preventDefault(); inp.value = ''; this.q = ''; $('#sBox', el).classList.remove('has'); this.sync(); this.draw(); inp.focus(); });
    $('#sSort', el).addEventListener('change', e => { this.sort = e.target.value; this.sync(); this.draw(); });
    this.onLive = () => this.drawLive(); Live.listeners.add(this.onLive);
    this.draw();
  }
  destroy() { Live.listeners.delete(this.onLive); }
  sync() { const p = new URLSearchParams(); if (this.q) p.set('q', this.q); if (this.sort !== 'Most calls') p.set('sort', this.sort); history.replaceState(history.state, '', '/coins' + (p.toString() ? '?' + p : '')); }
  match(name, sym, mint) { const q = this.q.trim().replace(/^\$/, '').toLowerCase(); if (!q) return true; return [name, sym, mint].some(v => String(v || '').toLowerCase().includes(q)); }
  draw() {
    this.nDemo = 0; this.drawLive();
  }
  drawLive() {
    const g = $('#gLive', this.el); if (!g) return;
    let list = liveCoins().filter(c => this.match(c.name, c.symbol, c.mint));
    const ln = $('#liveNote', this.el); if (ln) ln.textContent = 'pump.fun coins, not launched on ' + NAME + '. “Calls counted” and the x/5 preview pill use the same engine count since tracking started; nothing executes for these coins.';
    const cy = m => (ENG_SUM.get(m) || {}).cycles || 0;
    list.sort((a, b) => this.sort === 'Newest' ? b.last - a.last : this.sort === 'Most cycles' ? (cy(b.mint) - cy(a.mint)) || (b.calls.length - a.calls.length) : (b.calls.length - a.calls.length) || (b.last - a.last));
    this.fetchSum(list.slice(0, 60).map(c => c.mint));
    if (!Live.loaded) g.innerHTML = Array.from({ length: 3 }, () => '<div class="card coin-card"><div class="skel" style="height:40px;width:60%"></div><div class="skel" style="height:24px;width:40%"></div><div class="skel" style="height:60px"></div></div>').join('');
    else if (list.length) g.innerHTML = list.slice(0, 60).map(liveCard).join('');
    else if (this.q) g.innerHTML = this.noMatch();
    else if (Live.failed) g.innerHTML = '<div class="card empty" style="grid-column:1/-1"><b>Live feed unavailable</b>Couldn’t reach pump.fun. Retrying automatically.</div>';
    else g.innerHTML = '<div class="card empty" style="grid-column:1/-1"><b>No Solana callouts right now</b>New ones show up here as soon as pump.fun posts them.</div>';
    $('#cCount', this.el).textContent = (this.nDemo || 0) + list.length;
  }
  fetchSum(mints) {
    if (!mints.length || Date.now() - (this._sumAt || 0) < 8000) return; this._sumAt = Date.now();
    api('engine/summary?mints=' + mints.join(',')).then(j => { if (!j || j.error || !j.coins || typeof j.coins !== 'object') throw new Error('engine unavailable');
      let ch = this._sumErr; this._sumErr = false; for (const [m, v] of Object.entries(j.coins)) { if (!v || typeof v.count !== 'number') continue; const o = ENG_SUM.get(m); if (!o || o.count !== v.count) ch = true; ENG_SUM.set(m, v); } if (ch) { this._sumAt = Date.now(); this.drawLive(); } this.sumNote(); })
      .catch(() => { this._sumErr = true; this.sumNote(); });
  }
  sumNote() { const ln = $('#liveNote', this.el); if (!ln) return; let n = $('#engDown', this.el); if (this._sumErr) { if (!n) ln.insertAdjacentHTML('afterend', '<small id="engDown" class="eng-down" role="status"><b>Cycle engine unavailable.</b> Preview counts (x/5) and “Calls counted” can’t load right now, so cards show calls in the feed. Retrying…</small>'); } else if (n) n.remove(); }
  noMatch() { return '<div class="card empty" style="grid-column:1/-1"><b>No coins match “' + esc(this.q) + '”</b>Try a ticker like $' + esc(NAME) + ' or paste a mint address.' + (B58.test(this.q.trim()) ? '<br><a class="btn ghost sm" href="/coin/' + esc(this.q.trim()) + '" data-link>Open ' + esc(short(this.q.trim())) + '</a>' : '') + '</div>'; }
}

// ------------------------------------------------------------------ modals
let modalClose = null;
function openModal(title, body, onMount, { path } = {}) {
  closeModal(true);
  if (path && location.pathname !== path) history.pushState({ modal: true }, '', path);
  const root = $('#modalRoot'); const prevFocus = document.activeElement;
  root.innerHTML = '<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="modal-h"><h2>' + title + '</h2><button class="close" type="button" aria-label="Close">' + I.close + '</button></div><div class="modal-b">' + body + '</div></div></div>';
  const bg = root.firstChild; document.body.style.overflow = 'hidden';
  const close = silent => { root.innerHTML = ''; document.body.style.overflow = ''; window.removeEventListener('keydown', key); modalClose = null; if (prevFocus && prevFocus.focus && silent !== true) prevFocus.focus(); if (silent !== true && path && location.pathname === path) { if (history.state && history.state.modal) history.back(); else history.replaceState(null, '', '/'); } };
  const key = e => { if (e.key === 'Escape') close(); };
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  $('.close', bg).addEventListener('click', () => close());
  window.addEventListener('keydown', key);
  modalClose = close; if (onMount) onMount(bg); setTimeout(() => { const f = bg.querySelector('input,button.close'); f && f.focus(); }, 30);
}
function closeModal(silent) { if (modalClose) modalClose(silent === true); }
function howModal() {
  openModal('How ' + esc(NAME) + ' will work', '<p>When ' + esc(TICK) + ' is live, every 5th pump.fun callout for a coin launched here will trigger a cycle: the coin’s creator fees will <b>buy the coin back and burn it</b>, and <b>pay holders in SOL</b>.</p>' +
    '<div class="notice" style="margin:0 0 12px"><b>Right now this is a dry run.</b> Callouts are counted and cycles are recorded, but no fees are claimed, nothing is bought or burned, and no SOL is sent.</div>' +
    '<div class="flow"><div class="dots"><i></i><i></i><i></i><i></i><i></i></div><span class="arr">→</span><div class="out"><span>🔥 Buy &amp; burn</span><span>◎ SOL to holders</span></div></div>' +
    '<ol class="steps">' +
    '<li><span class="n">1</span><div><b>Callouts on pump.fun</b><span>Each distinct pump.fun callout for a coin launched on ' + esc(NAME) + ' will count once.</span></div></li>' +
    '<li><span class="n">2</span><div><b>Every 5th call starts a cycle</b><span>The coin’s accrued creator fees will be claimed in SOL. ' + pctS(RULES.creator_share) + ' goes to the creator.</span></div></li>' +
    '<li><span class="n">3</span><div><b>Buy &amp; burn</b><span>' + pctS(RULES.buyback_share) + ' of the fees will buy the coin on the market, and every token bought will be burned.</span></div></li>' +
    '<li><span class="n">4</span><div><b>Holders get SOL</b><span>' + pctS(RULES.holder_share) + ' will be paid in SOL, pro-rata to holders at the snapshot. Nobody will get free tokens, so payouts won’t add sell pressure.</span></div></li>' +
    '<li><span class="n">5</span><div><b>Everything pairs with ' + esc(TICK) + '</b><span>Every coin launched here pairs with ' + esc(TICK) + ' and will run the same five-callout cycle.</span></div></li></ol>' +
    '<div class="fly-box"><b>Launch flywheel: tokens launched on ' + esc(NAME) + '</b><p>When live, 20% of a launched token’s creator fees will go to buying ' + esc(TICK) + ', and the launcher decides what happens to the other 80%. This is separate from the cycle split below. Others can’t launch yet: the Launch form only prepares a coin. Dry run: no ' + esc(TICK) + ' has been bought.</p></div>' +
    '<div><b style="font-size:13px">Cycle split: creator fees at every 5th callout</b>' + splitBar() + '<p class="fine">' + defaultsNote() + '</p></div>' +
    '<div class="notice"><b>Status: dry run.</b> Nothing has been bought, burned or paid. That starts only after ' + esc(TICK) + ' launches with funded wallets and live execution is approved. The terminal chart is simulated.</div>',
    null, { path: '/how-it-works' });
}
function launchModal() {
  const body = '<div class="notice" style="margin:0 0 14px"><b>Launching isn’t live yet.</b> This form checks and prepares your coin. Nothing is signed, sent on-chain or charged.</div>' +
    '<form id="lf" novalidate>' +
    '<div class="field" data-f="image"><label>Image <small>PNG, JPEG or WebP · up to 2 MiB</small></label><div class="drop" id="drop" tabindex="0" role="button" aria-label="Upload image"><div class="pv" id="pv">' + I.upload + '</div><div><b id="dropT">Drop an image or click to upload</b><span id="dropS">Square images look best</span></div></div><input type="file" id="fImg" accept="image/png,image/jpeg,image/webp" hidden><div class="err"></div></div>' +
    '<div class="row2"><div class="field" data-f="name"><label for="fName">Name <small id="nameC">0/32 bytes</small></label><input id="fName" placeholder="Shout Dog" autocomplete="off"><div class="err"></div></div>' +
    '<div class="field" data-f="ticker"><label for="fTick">Ticker <small id="tickC">0/10</small></label><div class="prefix"><i>$</i><input id="fTick" maxlength="11" placeholder="SDOG" autocomplete="off" style="text-transform:uppercase"></div><div class="err"></div></div></div>' +
    '<div class="field" data-f="description"><label for="fDesc">Description <small id="descC">0/500</small></label><textarea id="fDesc" placeholder="What is this coin about?"></textarea><div class="err"></div></div>' +
    '<div class="row2"><div class="field" data-f="x"><label for="fX">X profile <small>optional</small></label><input id="fX" placeholder="https://x.com/handle" autocomplete="off"><div class="err"></div></div>' +
    '<div class="field" data-f="devBuy"><label for="fDev">Dev buy <small>optional</small></label><div class="suffix"><input id="fDev" inputmode="decimal" placeholder="0.0"><i>SOL</i></div><div class="hint" id="devUsd"></div><div class="err"></div></div></div>' +
    '<div class="pair-box"><span class="lock" aria-hidden="true">🔒</span><div><b>Locked pair: ' + esc(TICK) + '</b><br>Every coin launched here pairs with ' + esc(TICK) + '. This can’t be changed.</div></div>' +
    '<div class="fee-box"><b>Cycle split: creator fees at every 5th callout</b>' + splitBar() + '<p>When live, every 5th callout will use your coin’s creator fees to buy it back and burn everything bought, and to pay holders in SOL. No one will be paid in your token.</p><p class="fine">' + defaultsNote() + '</p></div>' +
    '<div class="fly-box"><b>Launch flywheel (separate from the cycle split above)</b><div class="split two fly" role="img" aria-label="Flywheel: 20% of creator fees buys ' + esc(TICK) + ', 80% decided by the launcher"><i style="flex:0.2"></i><i style="flex:0.8"></i></div><div class="split-lab"><span style="flex:0.2">20% buys ' + esc(TICK) + '</span><span style="flex:0.8">80% launcher decides</span></div><p>When live, 20% of a launched token’s creator fees will go to buying ' + esc(TICK) + ', and the launcher decides what happens to the other 80%. Right now this is a dry run: no ' + esc(TICK) + ' has been bought.</p></div>' +
    '<div class="field" data-f="flywheelNote"><label for="fFly">Your plan for the other 80% <small>optional · launcher decides</small></label><textarea id="fFly" maxlength="200" placeholder="Say what you want done with the remaining 80% of your creator fees"></textarea><div class="hint"><span id="flyC">0/200</span> · Saved only with this prepared launch. Nothing is executed.</div><div class="err"></div></div>' +
    '<div class="fund-box"><b>Fund your creator wallet</b><p>When launch opens, the creator wallet needs SOL for your dev buy plus roughly 0.02–0.03 SOL for pump.fun and network fees. Keep a little extra for transaction fees. You’ll sign in your own wallet; ' + esc(NAME) + ' never holds your keys.</p><p class="now">Right now launch is not live: nothing is signed, sent on-chain or charged.</p></div>' +
    '<div id="lfWallet" class="hint" style="margin:-4px 0 12px;font-size:12px;color:var(--mute)"></div>' +
    '<button class="btn mint wide" type="submit" id="lfGo">Prepare launch</button><div id="lfOut"></div></form>';
  openModal('Launch a coin', body, bg => {
    const f = { img: null, imgErr: '' };
    const setErr = (k, m) => { const el = bg.querySelector('[data-f="' + k + '"]'); if (!el) return; el.classList.toggle('bad', !!m); el.querySelector('.err').textContent = m || ''; };
    const bytes = s => new TextEncoder().encode(s).length;
    const nm = $('#fName', bg), tk = $('#fTick', bg), ds = $('#fDesc', bg), xx = $('#fX', bg), dv = $('#fDev', bg);
    const fy = $('#fFly', bg); fy.addEventListener('input', () => { $('#flyC', bg).textContent = fy.value.length + '/200'; setErr('flywheelNote', fy.value.length > 200 ? 'Keep this note to 200 characters or less.' : ''); });
    const wl = $('#lfWallet', bg); wl.innerHTML = Wallet.pk ? 'Creator wallet: <span class="mono">' + esc(short(Wallet.pk, 5)) + '</span>' : 'Tip: connect a wallet to set the creator. Not required to prepare.';
    nm.addEventListener('input', () => { let cut = false; while (bytes(nm.value) > 32) { nm.value = Array.from(nm.value).slice(0, -1).join(''); cut = true; } const b = bytes(nm.value); $('#nameC', bg).textContent = b + '/32 bytes'; setErr('name', cut ? 'Names are limited to 32 bytes, so we trimmed it.' : ''); });
    tk.addEventListener('input', () => { const v = tk.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); if (v !== tk.value) tk.value = v; $('#tickC', bg).textContent = v.length + '/10'; setErr('ticker', ''); });
    ds.addEventListener('input', () => { const n = ds.value.length; $('#descC', bg).textContent = n + '/500'; setErr('description', n > 500 ? 'Description must be 500 characters or less.' : ''); });
    let solPx = null; api('sol-price').then(j => { solPx = j.solPrice; upd(); }).catch(() => {});
    const upd = () => { const v = parseFloat(dv.value); $('#devUsd', bg).textContent = v > 0 && solPx ? '≈ $' + (v * solPx).toFixed(2) + ' at $' + solPx.toFixed(2) + '/SOL' : ''; };
    dv.addEventListener('input', () => { dv.value = dv.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'); setErr('devBuy', ''); upd(); });
    xx.addEventListener('input', () => setErr('x', ''));
    const drop = $('#drop', bg), fi = $('#fImg', bg);
    const pick = async file => {
      if (!file) return; setErr('image', ''); f.imgErr = '';
      const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4E && head[3] === 0x47;
      const isJpg = head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF;
      const isWebp = String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
      const type = isPng ? 'image/png' : isJpg ? 'image/jpeg' : isWebp ? 'image/webp' : null;
      if (!type) { f.img = null; f.imgErr = 'That file isn’t a PNG, JPEG or WebP image.'; setErr('image', f.imgErr); return; }
      if (file.size > 2 * 1024 * 1024) { f.img = null; f.imgErr = 'Image is ' + (file.size / 1048576).toFixed(2) + ' MiB. Max is 2 MiB.'; setErr('image', f.imgErr); return; }
      f.img = { type, size: file.size, name: file.name };
      const url = URL.createObjectURL(file); $('#pv', bg).innerHTML = '<img src="' + url + '" alt="">';
      $('#dropT', bg).textContent = file.name.slice(0, 40); $('#dropS', bg).textContent = fmtSize(file.size) + ' · ' + type.split('/')[1].toUpperCase() + ' · click to change';
    };
    drop.addEventListener('click', () => fi.click());
    drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } });
    fi.addEventListener('change', () => pick(fi.files[0]));
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => pick(e.dataTransfer.files[0]));
    $('#lf', bg).addEventListener('submit', async e => {
      e.preventDefault();
      const d = { brand: NAME, name: nm.value.trim(), ticker: tk.value.trim(), description: ds.value.trim(), x: xx.value.trim(), devBuy: dv.value.trim(), flywheelNote: fy.value.trim(), image: f.img ? { type: f.img.type, size: f.img.size } : null, wallet: Wallet.pk };
      const errs = {};
      if (!f.img) errs.image = f.imgErr || 'Add an image for your coin.';
      if (d.description.length > 500) errs.description = 'Description must be 500 characters or less.';
      if (!d.name) errs.name = 'Name is required.'; else if (bytes(d.name) > 32) errs.name = 'Name must be 32 bytes or less.';
      if (!d.ticker) errs.ticker = 'Ticker is required.';
      if (d.x && !/^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/?$|^@?[A-Za-z0-9_]{1,15}$/.test(d.x)) errs.x = 'Use an X profile link like https://x.com/handle.';
      if (d.devBuy && !(parseFloat(d.devBuy) >= 0 && parseFloat(d.devBuy) <= 50)) errs.devBuy = 'Dev buy must be between 0 and 50 SOL.';
      if (d.flywheelNote.length > 200) errs.flywheelNote = 'Keep this note to 200 characters or less.';
      ['image', 'name', 'ticker', 'description', 'x', 'devBuy', 'flywheelNote'].forEach(k => setErr(k, errs[k]));
      if (Object.keys(errs).length) { const first = bg.querySelector('.field.bad'); first && first.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      const go = $('#lfGo', bg); go.disabled = true; go.innerHTML = '<span class="spin"></span> Preparing…';
      try {
        const j = await api('launch/prepare', { method: 'POST', body: JSON.stringify(d) });
        const p = j.prepared;
        $('#lfOut', bg).innerHTML = '<div class="result" style="margin-top:14px"><h4>' + I.check + ' Ready, not submitted</h4><div style="font-size:12.5px;color:var(--ink2)">' + esc(j.message) + '</div><dl><dt>Coin</dt><dd>' + esc(p.name) + ' ($' + esc(p.ticker) + ')</dd><dt>Pair</dt><dd>' + esc(p.pairWith) + '</dd><dt>Image</dt><dd>' + esc(p.image.type) + ' · ' + fmtSize(p.image.size) + '</dd>' + (p.x ? '<dt>X</dt><dd>' + esc(p.x) + '</dd>' : '') + '<dt>Dev buy</dt><dd>' + (p.devBuySol ? p.devBuySol + ' SOL' : 'none') + '</dd><dt>Flywheel</dt><dd>20% of creator fees will buy ' + esc(TICK) + ' · 80% launcher decides (dry run)</dd><dt>Your 80% plan</dt><dd>' + esc((p.flywheel && p.flywheel.launcherNote) || 'Launcher decides (no note)') + '</dd><dt>Cycle</dt><dd>every 5th call → ' + pctS(RULES.creator_share) + ' creator · ' + pctS(RULES.buyback_share) + ' buy &amp; burn · ' + pctS(RULES.holder_share) + ' to holders in SOL (dry run)</dd><dt>Creator</dt><dd>' + (p.wallet ? esc(short(p.wallet, 5)) : 'not connected') + '</dd><dt>Status</dt><dd style="color:#8a5a00">Not launched · no SOL spent</dd></dl></div>';
        go.innerHTML = 'Prepared ' + I.check; setTimeout(() => { go.disabled = false; go.textContent = 'Prepare again'; }, 1200);
        $('#lfOut', bg).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (err) {
        const es = (err.body && err.body.errors) || {}; Object.entries(es).forEach(([k, m]) => setErr(k, m));
        if (!Object.keys(es).length) toast('Couldn’t prepare: ' + err.message, 1);
        go.disabled = false; go.textContent = 'Prepare launch';
      }
    });
  }, { path: '/launch' });
}

// ------------------------------------------------------------------ wallet
const Wallet = { pk: null, p: null, name: null };
const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
function providers() {
  const out = [];
  const ph = window.phantom && window.phantom.solana && window.phantom.solana.isPhantom ? window.phantom.solana : (window.solana && window.solana.isPhantom ? window.solana : null);
  out.push({ id: 'phantom', name: 'Phantom', color: '#ab9ff2', p: ph, install: 'https://phantom.com/download' });
  const sf = window.solflare && window.solflare.isSolflare ? window.solflare : null;
  out.push({ id: 'solflare', name: 'Solflare', color: '#fc7227', p: sf, install: 'https://solflare.com/download' });
  return out;
}
const bound = new WeakSet();
function bindProvider(p) {
  if (!p || bound.has(p) || !p.on) return; bound.add(p);
  p.on('disconnect', () => { if (Wallet.p === p) { Wallet.pk = null; renderWalletBtn(); } });
  p.on('accountChanged', pk2 => { if (Wallet.p !== p) return; Wallet.pk = pk2 ? pk2.toString() : null; renderWalletBtn(); });
}
async function connectWith(w) {
  try {
    const r = await w.p.connect(); const pk = (r && r.publicKey) || w.p.publicKey;
    Wallet.pk = pk.toString(); Wallet.p = w.p; Wallet.name = w.name;
    try { localStorage.setItem('wallet', w.id); } catch {}
    bindProvider(w.p);
    closeModal(); renderWalletBtn(); toast(w.name + ' connected');
  } catch (e) { toast(e && e.code === 4001 ? 'Connection cancelled' : 'Couldn’t connect: ' + (e.message || e), 1); }
}
function walletModal() {
  const ws = providers(); const here = encodeURIComponent(location.href);
  const body = '<p>Connect a Solana wallet to set the creator when you prepare a launch.</p><div class="wallet-opts">' + ws.map(w => w.p
    ? '<button class="wallet-opt" data-w="' + w.id + '"><span class="wi" style="background:' + w.color + '">' + w.name[0] + '</span><span>' + w.name + '<small>Detected</small></span><span class="st" style="color:var(--green)">Connect →</span></button>'
    : '<a class="wallet-opt" href="' + (isMobile() && w.id === 'phantom' ? 'https://phantom.app/ul/browse/' + here + '?ref=' + encodeURIComponent(location.origin) : isMobile() && w.id === 'solflare' ? 'https://solflare.com/ul/v1/browse/' + here + '?ref=' + encodeURIComponent(location.origin) : w.install) + '" target="_blank" rel="noopener"><span class="wi" style="background:' + w.color + '">' + w.name[0] + '</span><span>' + w.name + '<small>' + (isMobile() ? 'Open this site in the ' + w.name + ' app' : 'Not installed') + '</small></span><span class="st">' + (isMobile() ? 'Open →' : 'Install ↗') + '</span></a>').join('') + '</div>' +
    '<div class="notice">' + esc(NAME) + ' never asks for your seed phrase or private key, and connecting doesn’t move funds.</div>';
  openModal('Connect wallet', body, bg => { $$('[data-w]', bg).forEach(b => b.addEventListener('click', () => { const w = ws.find(x => x.id === b.dataset.w); b.querySelector('.st').innerHTML = '<span class="spin"></span>'; connectWith(w); })); });
}
function renderWalletBtn() {
  const b = $('#walletBtn');
  if (Wallet.pk) { b.classList.add('connected'); b.innerHTML = '<span class="wallet-dot"></span><span class="addr">' + esc(short(Wallet.pk)) + '</span>'; b.title = Wallet.name + ' connected'; b.setAttribute('aria-label', 'Wallet ' + Wallet.pk + ' connected'); }
  else { b.classList.remove('connected'); b.innerHTML = I.wallet + '<span class="lbl">Connect wallet</span>'; b.title = 'Connect wallet'; b.setAttribute('aria-label', 'Connect wallet'); }
}
function walletMenu() {
  const ex = $('#walletMenu'); if (ex) { ex.remove(); return; }
  const m = document.createElement('div'); m.className = 'menu'; m.id = 'walletMenu';
  m.innerHTML = '<div class="hd">' + esc(Wallet.name) + ' · ' + esc(short(Wallet.pk, 6)) + '</div><button data-a="copy">' + I.copy + 'Copy address</button><a href="https://solscan.io/account/' + esc(Wallet.pk) + '" target="_blank" rel="noopener">' + I.ext + 'View on Solscan</a><button data-a="dc" style="color:var(--red)">' + I.close + 'Disconnect</button>';
  const host = $('.top-actions'); host.style.position = 'relative'; host.appendChild(m);
  m.addEventListener('click', async e => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'copy') copy(Wallet.pk, 'Address copied'); if (a.dataset.a === 'dc') { try { await Wallet.p.disconnect(); } catch {} Wallet.pk = null; try { localStorage.removeItem('wallet'); } catch {} renderWalletBtn(); toast('Disconnected'); } m.remove(); });
  setTimeout(() => document.addEventListener('click', function h(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', h); } }), 0);
}
async function eagerConnect() {
  let saved = null; try { saved = localStorage.getItem('wallet'); } catch {}
  if (!saved) return; const w = providers().find(x => x.id === saved && x.p); if (!w) return;
  try { const r = await w.p.connect({ onlyIfTrusted: true }); const pk = (r && r.publicKey) || w.p.publicKey; if (pk) { Wallet.pk = pk.toString(); Wallet.p = w.p; Wallet.name = w.name; bindProvider(w.p); renderWalletBtn(); } } catch {}
}

// ------------------------------------------------------------------ router
function notFound(app, title, msg) {
  document.title = (title || 'Page not found') + ' · ' + NAME;
  app.innerHTML = '<div class="card empty nf"><b>' + esc(title || 'Page not found') + '</b>' + (msg || 'There’s nothing at <span class="mono">' + esc(location.pathname.slice(0, 80)) + '</span>.') + '<br><a class="btn mint sm" href="/" data-link>Back to the terminal</a> <a class="btn ghost sm" href="/coins" data-link>Browse coins</a></div>';
}
let current = null, viewKey = null;
const keyOf = p => { p = p.replace(/\/+$/, '') || '/'; return p === '/launch' || p === '/how-it-works' ? '/' : p; };
function openForPath(p) { p = p.replace(/\/+$/, '') || '/'; if (p === '/launch') launchModal(); else if (p === '/how-it-works') howModal(); }
function route() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  viewKey = keyOf(path);
  const app = $('#app');
  if (current && current.destroy) current.destroy(); current = null;
  document.body.style.overflow = '';
  let nav = 'terminal';
  const m = path.match(/^\/coin\/([^/]{1,80})$/);
  const rootId = DEMO_DEFS[0].id;
  if (path === '/coins') { nav = 'coins'; document.title = 'Coins · ' + NAME; current = new CoinsView(app); }
  else if (m) {
    nav = 'coins'; let id = m[1]; try { id = decodeURIComponent(id); } catch {}
    if (id === rootId) { history.replaceState(null, '', '/'); return route(); }
    else if (Demo.coins.has(id)) { notFound(app); }
    else if (false) { document.title = '$' + Demo.coins.get(id).symbol + ' · ' + NAME; current = new CoinView(app, { demo: true, id }); }
    else if (COIN_MINT.test(id)) current = new CoinView(app, { mint: id });
    else notFound(app, 'Not a coin address', 'That doesn’t look like a valid Solana mint address. Check it and try again.');
  }
  else if (path === '/' || path === '/launch' || path === '/how-it-works') {
    document.title = TICK + ' · Pump.fun callout terminal';
    current = new CoinView(app, { demo: true, id: rootId });
    if (path !== '/') setTimeout(() => openForPath(path), 0);
  }
  else { nav = ''; notFound(app); }
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === nav));
}
function go(href) { const u = new URL(href, location.href); if (u.origin !== location.origin) { location.href = href; return; } const wasModal = !!(modalClose && history.state && history.state.modal); closeModal(true); if (!wasModal && u.pathname + u.search === location.pathname + location.search) return; if (wasModal) history.replaceState(null, '', u.pathname + u.search); else history.pushState(null, '', u.pathname + u.search); route(); window.scrollTo(0, 0); }

// ------------------------------------------------------------------ boot
function boot() {
  demoInit();
  api('engine').then(j => { if (j && j.rules) RULES = Object.assign(RULES, j.rules); }).catch(() => {});
  $$('[data-brand]').forEach(e => e.textContent = NAME);
  $('#caChip').innerHTML = '<b>' + esc(TICK) + ' CA</b><span class="mono">' + (CA ? esc(short(CA, 4)) : 'TBA') + '</span>' + (CA ? '<button type="button" data-copy="' + esc(CA) + '">Copy</button>' : '<span class="soon" title="Contract address is published at launch">At launch</span>');
  const xl = $('#xLink'); if (XURL) { xl.href = XURL; xl.setAttribute('aria-label', NAME + ' on X'); } else xl.hidden = true;
  if (!sessionStorage.getItem('pvHide')) {
    $('#previewBar').innerHTML = '<div class="in">🧪 <span><b>Preview.</b> ' + esc(TICK) + ' isn’t launched yet. The chart is simulated, and cycles run as a dry run: callouts are counted for real, but nothing is bought, burned or paid. The pump.fun callout feed is live.</span><button class="x" type="button" aria-label="Dismiss">' + I.close + '</button></div>';
    $('#previewBar .x').addEventListener('click', () => { $('#previewBar').innerHTML = ''; try { sessionStorage.setItem('pvHide', 1); } catch {} });
  }
  $('#footNote').textContent = 'Preview build · no token launched · no funds handled';
  renderWalletBtn();
  $('#walletBtn').addEventListener('click', e => { e.stopPropagation(); if (Wallet.pk) walletMenu(); else walletModal(); });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-link]');
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); go(a.getAttribute('href')); return; }
    const o = e.target.closest('[data-open]');
    if (o) { e.preventDefault(); const k = o.dataset.open; if (k === 'how') howModal(); else if (k === 'launch') launchModal(); return; }
    const c = e.target.closest('[data-copy]');
    if (c) { e.preventDefault(); copy(c.dataset.copy, 'Contract address copied'); }
  });
  window.addEventListener('popstate', () => { closeModal(true); if (keyOf(location.pathname) !== viewKey) route(); else openForPath(location.pathname); });
  liveStart();
  route();
  if (document.readyState === 'complete') eagerConnect(); else window.addEventListener('load', eagerConnect, { once: true });
}
boot();
})();
