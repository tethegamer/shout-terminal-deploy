"""Live executor for SHOUT cycles: DISABLED in this build.

What is implemented (pure Python, no keys, no network writes):
  * Solana PDA / ATA derivation (sha256 + ed25519 off-curve check).
  * Instruction builders:
      - pump.fun bonding curve  collect_creator_fee      (claim creator fees, SOL)
      - PumpSwap AMM            collect_coin_creator_fee (claim creator fees after migration, WSOL)
      - SPL Token / Token-2022  BurnChecked              (burn exactly the tokens bought)
      - System program          Transfer                 (SOL payouts to holders, batched)
  * Jupiter swap request payload (POST /swap/v1/swap-instructions) for the buyback.
  * plan_cycle(): the full ordered plan for one cycle.

What is intentionally NOT implemented / not enabled:
  * Loading a signer. load_signer() always raises. No key is read from env, disk or anywhere.
  * Building a signed transaction, simulating it, or sending it. send() always raises.
  * LIVE_BUILD_ENABLED is a code constant (False), not an env flag, so config alone cannot turn it on.

The pump.fun / PumpSwap account layouts follow their published Anchor IDLs and are UNTESTED on-chain.
"""
import hashlib, struct

LIVE_BUILD_ENABLED = False

ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P"
PUMP_AMM_PROGRAM = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA"
TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
SYSTEM_PROGRAM = "11111111111111111111111111111111"
WSOL = "So11111111111111111111111111111111111111112"
JUPITER_SWAP_INSTRUCTIONS = "https://lite-api.jup.ag/swap/v1/swap-instructions"
PAYOUTS_PER_TX = 18


class LiveDisabled(RuntimeError):
    pass


# ---------------------------------------------------------------- base58
def b58decode(s):
    n = 0
    for ch in s:
        n = n * 58 + ALPHABET.index(ch)
    full = n.to_bytes((n.bit_length() + 7) // 8, "big") if n else b""
    pad = len(s) - len(s.lstrip("1"))
    return b"\x00" * pad + full


def b58encode(b):
    n = int.from_bytes(b, "big")
    out = ""
    while n:
        n, r = divmod(n, 58)
        out = ALPHABET[r] + out
    pad = len(b) - len(b.lstrip(b"\x00"))
    return "1" * pad + out


# ---------------------------------------------------------------- ed25519 on-curve check
_P = 2 ** 255 - 19
_D = (-121665 * pow(121666, _P - 2, _P)) % _P
_I = pow(2, (_P - 1) // 4, _P)


def is_on_curve(b32):
    y = int.from_bytes(b32, "little") & ((1 << 255) - 1)
    if y >= _P:
        return False
    y2 = y * y % _P
    u = (y2 - 1) % _P
    v = (_D * y2 + 1) % _P
    x2 = u * pow(v, _P - 2, _P) % _P
    if x2 == 0:
        return True
    x = pow(x2, (_P + 3) // 8, _P)
    if (x * x - x2) % _P != 0:
        x = x * _I % _P
    return (x * x - x2) % _P == 0


def find_program_address(seeds, program_id):
    pid = b58decode(program_id)
    for bump in range(255, -1, -1):
        h = hashlib.sha256(b"".join(seeds) + bytes([bump]) + pid + b"ProgramDerivedAddress").digest()
        if not is_on_curve(h):
            return b58encode(h), bump
    raise ValueError("no PDA")


def ata(owner, mint, token_program=TOKEN_PROGRAM):
    return find_program_address([b58decode(owner), b58decode(token_program), b58decode(mint)], ATA_PROGRAM)[0]


def anchor_disc(name):
    return hashlib.sha256(("global:" + name).encode()).digest()[:8]


def _acct(pubkey, signer=False, writable=False):
    return {"pubkey": pubkey, "is_signer": signer, "is_writable": writable}


def _ix(program, accounts, data):
    return {"program_id": program, "accounts": accounts, "data_hex": data.hex()}


# ---------------------------------------------------------------- instruction builders
def ix_collect_creator_fee_bonding_curve(creator):
    vault = find_program_address([b"creator-vault", b58decode(creator)], PUMP_PROGRAM)[0]
    event_auth = find_program_address([b"__event_authority"], PUMP_PROGRAM)[0]
    return _ix(PUMP_PROGRAM, [_acct(creator, True, True), _acct(vault, False, True), _acct(SYSTEM_PROGRAM),
                              _acct(event_auth), _acct(PUMP_PROGRAM)], anchor_disc("collect_creator_fee"))


def ix_collect_creator_fee_amm(creator):
    vault_auth = find_program_address([b"creator_vault", b58decode(creator)], PUMP_AMM_PROGRAM)[0]
    vault_ata = ata(vault_auth, WSOL, TOKEN_PROGRAM)
    creator_wsol = ata(creator, WSOL, TOKEN_PROGRAM)
    event_auth = find_program_address([b"__event_authority"], PUMP_AMM_PROGRAM)[0]
    return _ix(PUMP_AMM_PROGRAM, [_acct(WSOL), _acct(TOKEN_PROGRAM), _acct(creator, True, False), _acct(vault_auth),
                                  _acct(vault_ata, False, True), _acct(creator_wsol, False, True), _acct(event_auth), _acct(PUMP_AMM_PROGRAM)],
               anchor_disc("collect_coin_creator_fee"))


def ix_burn_checked(owner, mint, amount_raw, decimals, token_program=TOKEN_PROGRAM):
    acct = ata(owner, mint, token_program)
    return _ix(token_program, [_acct(acct, False, True), _acct(mint, False, True), _acct(owner, True, False)],
               bytes([15]) + struct.pack("<QB", int(amount_raw), int(decimals)))


def ix_transfer_sol(src, dst, lamports):
    return _ix(SYSTEM_PROGRAM, [_acct(src, True, True), _acct(dst, False, True)], struct.pack("<IQ", 2, int(lamports)))


def jupiter_swap_request(quote_response, user_pubkey, destination_token_account=None):
    """Payload for Jupiter /swap-instructions. Returned only; never POSTed in this build."""
    body = {"quoteResponse": quote_response, "userPublicKey": user_pubkey, "wrapAndUnwrapSol": True,
            "dynamicComputeUnitLimit": True, "prioritizationFeeLamports": "auto"}
    if destination_token_account:
        body["destinationTokenAccount"] = destination_token_account
    return {"method": "POST", "url": JUPITER_SWAP_INSTRUCTIONS, "json": body}


# ---------------------------------------------------------------- cycle plan
def plan_cycle(mint, creator, fee_wallet, burn_wallet, payout_wallet, claimed_lamports, buyback_lamports,
               quote, decimals, payouts, migrated=False, token_program=TOKEN_PROGRAM):
    """Ordered steps for one cycle. Pure data; nothing is signed or sent."""
    steps = []
    steps.append({"step": "claim_creator_fees", "signer": creator,
                  "ix": [ix_collect_creator_fee_amm(creator) if migrated else ix_collect_creator_fee_bonding_curve(creator)],
                  "expect_lamports": claimed_lamports})
    steps.append({"step": "creator_share", "share": 0.10, "note": "10% of the claimed fees stays with the creator (owner-chosen split 10/45/45). No transfer when the fee wallet is the creator."})
    steps.append({"step": "buyback_swap", "signer": burn_wallet, "lamports_in": buyback_lamports,
                  "jupiter": jupiter_swap_request(quote, burn_wallet, ata(burn_wallet, mint, token_program)) if quote else None})
    out_raw = int((quote or {}).get("outAmount") or 0)
    steps.append({"step": "burn", "signer": burn_wallet, "ix": [ix_burn_checked(burn_wallet, mint, out_raw, decimals, token_program)] if out_raw else [],
                  "note": "Burns the exact amount received from the swap (read from the confirmed swap, not the quote, when live)."})
    batches = [payouts[i:i + PAYOUTS_PER_TX] for i in range(0, len(payouts), PAYOUTS_PER_TX)]
    steps.append({"step": "pay_holders_sol", "signer": payout_wallet,
                  "txs": [[ix_transfer_sol(payout_wallet, p["owner"], p["lamports"]) for p in b] for b in batches]})
    return {"mint": mint, "steps": steps, "signed": False, "sent": False}


# ---------------------------------------------------------------- disabled boundary
def load_signer(*_a, **_k):
    raise LiveDisabled("No signer can be loaded in this build. Keys are never read from env, disk or the request.")


class LiveExecutor:
    name = "live (disabled)"

    def __init__(self):
        if not LIVE_BUILD_ENABLED:
            raise LiveDisabled("Live execution is disabled in this build.")

    def send(self, *_a, **_k):
        raise LiveDisabled("Sending transactions is not implemented in this build.")


def status():
    return {
        "enabled": False,
        "implemented": ["PDA/ATA derivation", "pump.fun collect_creator_fee ix", "PumpSwap collect_coin_creator_fee ix",
                        "Jupiter swap-instructions request", "SPL BurnChecked ix (Token and Token-2022)", "batched SOL transfer ixs",
                        "cycle plan builder"],
        "missing": ["signer loading (needs a key in a secrets manager/KMS with spend limits)",
                    "transaction assembly, blockhash, priority fees, simulation, signing and sending (needs solders/solana-py + RPC)",
                    "confirmation tracking, retries and idempotency keys per cycle step",
                    "reading the actual swap output before burning",
                    "on-chain testing of the pump.fun/PumpSwap fee-claim layouts with tiny amounts"],
        "blocked_by": ["$SHOUT not launched", "no funded fee/burn/payout wallets", "no indexed RPC", "no owner approval to go live"],
    }
