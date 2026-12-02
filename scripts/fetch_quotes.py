#!/usr/bin/env python3
"""Write data/quotes.json from the free Tencent Finance quote endpoint.

No API key. Same interface the page uses:

    https://qt.gtimg.cn/q=<codes>&fmt=json

The body is GBK JSON. Keys in the output file stay Yahoo-style
(PDD, 0700.HK, 300629.SZ, USDHKD=X) so the page can fall back to this
snapshot when a symbol is missing from Tencent.

Hong Kong codes use the r_hk prefix. On 2026-12-02, during the HK
session, r_hk timestamps were within a few seconds of the wall clock;
the unprefixed hk series was about 15 minutes behind.
"""
import json
import re
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

# Built-in holdings + FX. Manual adds go into data/extra-symbols.json (or via watchlist issue).
# SPCX is SpaceX on Nasdaq (Yahoo chart symbol SPCX, Tencent usSPCX, currency USD).
BASE_SYMBOLS = [
    "PDD", "COIN", "NVO", "CAG", "TSLA", "SPCX", "SPY",
    "0700.HK", "0981.HK", "1519.HK", "9992.HK", "1119.HK",
    "000009.SZ", "002501.SZ", "002828.SZ", "161033.SZ", "300405.SZ", "300629.SZ",
    "510150.SS", "513500.SS", "515000.SS", "515030.SS", "515710.SS",
    "600519.SS", "601012.SS",
    "USDHKD=X", "USDCNY=X",
]
UA = "Mozilla/5.0 (compatible; PortfolioTracker/1.0)"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "quotes.json"
EXTRA = ROOT / "data" / "extra-symbols.json"
QUOTE_URL = "https://qt.gtimg.cn/q="


def load_symbols() -> list:
    seen = set()
    out = []
    extras = []
    if EXTRA.exists():
        try:
            raw = json.loads(EXTRA.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                extras = [str(x).strip() for x in raw if str(x).strip()]
            elif isinstance(raw, dict) and isinstance(raw.get("symbols"), list):
                extras = [str(x).strip() for x in raw["symbols"] if str(x).strip()]
        except Exception as e:
            print(f"warn: could not read {EXTRA}: {e}")
    for sym in BASE_SYMBOLS + extras:
        if sym not in seen:
            seen.add(sym)
            out.append(sym)
    return out


def tencent_code(symbol: str) -> str | None:
    s = str(symbol or "").strip().upper()
    if not s:
        return None
    if s in ("USDHKD=X", "USDHKD"):
        return "fxUSDHKD"
    if s in ("USDCNY=X", "USDCNY"):
        return "fxUSDCNY"
    if "=" in s:
        return None
    m = re.fullmatch(r"(\d{6})\.(SS|SH)", s)
    if m:
        return "sh" + m.group(1)
    m = re.fullmatch(r"(\d{6})\.SZ", s)
    if m:
        return "sz" + m.group(1)
    m = re.fullmatch(r"(\d{1,5})\.HK", s)
    if m:
        return "r_hk" + m.group(1).zfill(5)
    if re.fullmatch(r"\d{6}", s):
        return ("sh" if s[0] in "569" else "sz") + s
    if re.fullmatch(r"[A-Z][A-Z0-9.\-]{0,15}", s):
        return "us" + s
    return None


def _num(v):
    if v is None or v == "":
        return None
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    if n != n:  # NaN
        return None
    return n


def _currency(fields: list, symbol: str) -> str | None:
    for idx in (35, 75):
        if idx < len(fields) and fields[idx] in ("USD", "HKD", "CNY"):
            return fields[idx]
    for item in reversed(fields[30:]):
        if item in ("USD", "HKD", "CNY"):
            return item
    s = symbol.upper()
    if s.endswith(".HK") or s in ("USDHKD=X", "USDHKD"):
        return "HKD"
    if s.endswith(".SZ") or s.endswith(".SS") or s.endswith(".SH") or s in ("USDCNY=X", "USDCNY"):
        return "CNY"
    if tencent_code(symbol) and tencent_code(symbol).startswith("us"):
        return "USD"
    return None


def parse_fields(symbol: str, fields) -> dict:
    if not isinstance(fields, list) or len(fields) < 4:
        raise ValueError("empty quote")
    code = tencent_code(symbol) or ""
    price = _num(fields[3])
    if price is None or price <= 0:
        raise ValueError("no price")
    if code.startswith("fx"):
        return {
            "price": price,
            "previousClose": None,
            "changePct": None,
            "currency": _currency(fields, symbol),
            "quoteTime": fields[5] if len(fields) > 5 else "",
            "source": "tencent",
        }
    prev = _num(fields[4]) if len(fields) > 4 else None
    if prev is not None and prev <= 0:
        prev = None
    chg = _num(fields[32]) if len(fields) > 32 else None
    if chg is None and prev not in (None, 0):
        chg = (price - prev) / prev * 100
    return {
        "price": price,
        "previousClose": prev,
        "changePct": chg,
        "currency": _currency(fields, symbol),
        "quoteTime": fields[30] if len(fields) > 30 else "",
        "source": "tencent",
    }


def fetch_batch(codes: list[str]) -> dict:
    url = QUOTE_URL + ",".join(codes) + "&fmt=json"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "application/json,text/plain,*/*",
            "Origin": "https://dannywang0822.github.io",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read()
    text = raw.decode("gbk")
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("unexpected payload")
    return data


def main() -> None:
    symbols = load_symbols()
    by_code = {}
    quotes = {}
    for sym in symbols:
        code = tencent_code(sym)
        if not code:
            quotes[sym] = {"error": "unsupported symbol"}
            continue
        by_code.setdefault(code, []).append(sym)
    codes = list(by_code)
    payload = {}
    try:
        for i in range(0, len(codes), 50):
            payload.update(fetch_batch(codes[i:i + 50]))
    except Exception as e:
        for sym in symbols:
            quotes.setdefault(sym, {"error": str(e)})
        payload = {}
    for code, owners in by_code.items():
        fields = payload.get(code)
        for sym in owners:
            if sym in quotes and quotes[sym].get("error") and "unsupported" in quotes[sym]["error"]:
                continue
            try:
                if fields is None:
                    raise ValueError("missing from tencent response")
                quotes[sym] = parse_fields(sym, fields)
            except Exception as e:
                quotes[sym] = {"error": str(e)}
    out = {
        "updatedAt": datetime.now(ZoneInfo("Asia/Shanghai")).isoformat(),
        "source": "tencent:qt.gtimg.cn",
        "quotes": quotes,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    ok = sum(1 for row in quotes.values() if row.get("price") is not None)
    print(json.dumps({
        "symbolCount": len(symbols),
        "priced": ok,
        "updatedAt": out["updatedAt"],
        "endpoint": QUOTE_URL + "<codes>&fmt=json",
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
