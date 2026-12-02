/* 名称 ↔ 代码。只用本地别名、当前持仓，以及腾讯行情里已经解析出的名称。
 * 不访问网络；报价由页面拿 qt.gtimg.cn 之后把 parseEquity 的结果传进来。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SymbolLookup = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var ALIASES = [
    { re: /特斯拉|tesla/i, name: "特斯拉", yahoo: "TSLA", tickers: ["TSLA"], currency: "USD" },
    { re: /拼多多|pinduoduo/i, name: "拼多多", yahoo: "PDD", tickers: ["PDD"], currency: "USD" },
    { re: /中芯国际|中芯/, name: "中芯国际", yahoo: "0981.HK", tickers: ["0981.HK"], currency: "HKD" },
    { re: /极兔速递|极兔/, name: "极兔速递", yahoo: "1519.HK", tickers: ["1519.HK"], currency: "HKD" },
    { re: /腾讯控股|腾讯/, name: "腾讯控股", yahoo: "0700.HK", tickers: ["0700.HK"], currency: "HKD" },
    { re: /泡泡玛特/, name: "泡泡玛特", yahoo: "9992.HK", tickers: ["9992.HK"], currency: "HKD" },
    { re: /新劲刚/, name: "新劲刚", yahoo: "300629.SZ", tickers: ["300629.SZ"], currency: "CNY" },
    { re: /贵州茅台|茅台/, name: "贵州茅台", yahoo: "600519.SS", tickers: ["600519.SS"], currency: "CNY" },
    { re: /诺和诺德|novo\s*nordisk|novo/i, name: "Novo Nordisk", yahoo: "NVO", tickers: ["NVO"], currency: "USD" },
    { re: /coinbase/i, name: "Coinbase", yahoo: "COIN", tickers: ["COIN"], currency: "USD" },
  ];

  function inferCurrency(raw) {
    var u = String(raw || "").trim().toUpperCase();
    if (!u) return "";
    if (/\.(SZ|SS|SH)$/.test(u) || /^(?:SZ|SH)?\d{6}$/.test(u)) return "CNY";
    if (/\.HK$/.test(u) || /^\d{4,5}$/.test(u)) return "HKD";
    if (/^[A-Z][A-Z.\-]{0,9}$/.test(u)) return "USD";
    return "";
  }

  function normalizeSymbol(raw, currency) {
    var s = String(raw || "").trim().toUpperCase().replace(/\.US$/, "");
    if (!s) return "";
    s = s.replace(/^SH(\d{6})$/, "$1.SS").replace(/^SZ(\d{6})$/, "$1.SZ");
    s = s.replace(/^(\d{6})\.SH$/, "$1.SS");
    if (/^\d{1,5}$/.test(s) && (currency === "HKD" || (!currency && s.length >= 4 && s.length <= 5))) {
      return s.padStart(4, "0") + ".HK";
    }
    if (/^\d{6}$/.test(s)) return s + ("569".indexOf(s.charAt(0)) >= 0 ? ".SS" : ".SZ");
    return s;
  }

  function bareDigits(raw) {
    return String(raw || "").toUpperCase().replace(/\.(HK|SZ|SS|SH|US)$/i, "").replace(/^0+/, "");
  }

  function sameTicker(a, b) {
    var A = String(a || "").trim().toUpperCase();
    var B = String(b || "").trim().toUpperCase();
    if (!A || !B) return false;
    if (A === B) return true;
    var aBare = A.replace(/\.(HK|SZ|SS|SH|US)$/i, "");
    var bBare = B.replace(/\.(HK|SZ|SS|SH|US)$/i, "");
    if (/^[A-Z]/.test(aBare) && aBare === bBare) return true;
    if (/^\d+$/.test(aBare) && /^\d+$/.test(bBare)) {
      var as = bareDigits(aBare);
      var bs = bareDigits(bBare);
      if (as.length >= 3 && as === bs) return true;
    }
    return false;
  }

  function yahooKey(raw, currency) {
    return normalizeSymbol(raw, currency || inferCurrency(raw));
  }

  function nameHit(name, query) {
    var n = String(name || "").replace(/\s/g, "");
    var q = String(query || "").replace(/\s/g, "");
    if (!n || !q) return false;
    if (n.toLowerCase() === q.toLowerCase()) return true;
    if (q.length < 2) return false;
    var nl = n.toLowerCase();
    var ql = q.toLowerCase();
    if (nl.indexOf(ql) >= 0) return true;
    return n.length >= 2 && ql.indexOf(nl) >= 0;
  }

  function pack(name, yahoo, currency, source) {
    var ccy = currency || inferCurrency(yahoo) || "";
    var y = yahooKey(yahoo, ccy);
    return { name: String(name || y), yahoo: y, ticker: y, currency: ccy, source: source };
  }

  function lookupSymbols(query, holdings) {
    var q = String(query || "").trim();
    if (!q) return { status: "empty", matches: [] };
    if (/^[\u4e00-\u9fff]$/.test(q)) return { status: "none", matches: [] };
    var matches = [];
    var seen = {};
    function add(row) {
      if (!row || !row.yahoo) return;
      var key = row.yahoo.toUpperCase();
      if (seen[key]) return;
      seen[key] = 1;
      matches.push(row);
    }
    var list = holdings || [];
    var i;
    for (i = 0; i < list.length; i++) {
      var h = list[i];
      if (!h || h.deleted) continue;
      var y = h.yahoo || h.ticker || "";
      if (!y) continue;
      if (nameHit(h.name, q) || sameTicker(q, y) || sameTicker(q, h.ticker)) {
        add(pack(h.name, y, h.currency, "holding"));
      }
    }
    for (i = 0; i < ALIASES.length; i++) {
      var alias = ALIASES[i];
      var tickerHit = alias.tickers.some(function (t) { return sameTicker(q, t); });
      if (alias.re.test(q) || tickerHit) add(pack(alias.name, alias.yahoo, alias.currency, "alias"));
    }
    var status = matches.length === 0 ? "none" : matches.length === 1 ? "one" : "many";
    return { status: status, matches: matches.slice(0, 8) };
  }

  function matchFromParsedQuote(raw, parsed) {
    if (!parsed || !parsed.name) return null;
    var inferred = inferCurrency(raw);
    var currency = parsed.currency || inferred || "";
    if (inferred && parsed.currency && inferred !== parsed.currency) currency = inferred;
    var yahoo = normalizeSymbol(raw, currency);
    if (!yahoo) return null;
    return { name: String(parsed.name), yahoo: yahoo, ticker: yahoo, currency: currency, source: "tencent" };
  }

  function namesLooselyMatch(typed, resolved) {
    var a = String(typed || "").replace(/\s/g, "").toLowerCase();
    var b = String(resolved || "").replace(/\s/g, "").toLowerCase();
    if (!a || !b) return false;
    if (a === b) return true;
    return a.length >= 2 && b.length >= 2 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0);
  }

  /**
   * 填表两边都写了时，必须指向同一只证券。
   * tencentMatch 是用代码向腾讯行情问到的名称；中文名不在持仓和别名里时，无法反查全市场。
   */
  function validatePair(name, code, holdings, tencentMatch) {
    var n = String(name || "").trim();
    var c = String(code || "").trim();
    if (!n && !c) return { ok: true, kind: "empty" };
    var byName = n ? lookupSymbols(n, holdings) : { status: "empty", matches: [] };
    if (n && !c) {
      if (byName.status === "none") {
        return {
          ok: false,
          kind: "need-code",
          message: "「" + n + "」不在持仓和别名里，单靠中文名查不到全市场。请再填代码。",
        };
      }
      return { ok: true, kind: "name-only", matches: byName.matches };
    }
    if (!n && c) return { ok: true, kind: "code-only" };

    var byCode = lookupSymbols(c, holdings);
    var codeMatches = byCode.matches.slice();
    if (tencentMatch && tencentMatch.yahoo) {
      var seen = false;
      for (var s = 0; s < codeMatches.length; s++) {
        if (sameTicker(codeMatches[s].yahoo, tencentMatch.yahoo)) seen = true;
      }
      if (!seen) codeMatches.push(tencentMatch);
    }
    var i, j;
    for (i = 0; i < byName.matches.length; i++) {
      for (j = 0; j < codeMatches.length; j++) {
        if (sameTicker(byName.matches[i].yahoo, codeMatches[j].yahoo)) {
          return {
            ok: true,
            kind: "agree",
            match: codeMatches[j],
            message: "名称和代码是同一只：" + byName.matches[i].name + " · " + codeMatches[j].yahoo,
          };
        }
      }
    }
    if (!byName.matches.length && codeMatches.length === 1 && namesLooselyMatch(n, codeMatches[0].name)) {
      return {
        ok: true,
        kind: "agree",
        match: codeMatches[0],
        message: "名称和代码是同一只：" + codeMatches[0].name + " · " + codeMatches[0].yahoo,
      };
    }
    if (!byName.matches.length && !codeMatches.length) {
      return {
        ok: false,
        kind: "unknown",
        message: "名称「" + n + "」不在持仓和别名里，代码「" + c + "」也没有查到。请改成能对上的名称和代码。",
      };
    }
    if (!byName.matches.length) {
      return {
        ok: false,
        kind: "mismatch",
        message: "名称「" + n + "」和代码「" + c + "」（" + codeMatches[0].name + "）不是同一只股票。",
      };
    }
    if (!codeMatches.length) {
      return {
        ok: false,
        kind: "mismatch",
        message: "名称「" + n + "」对应 " + byName.matches[0].yahoo + "，代码「" + c + "」对不上。",
      };
    }
    return {
      ok: false,
      kind: "mismatch",
      message: "名称「" + n + "」对应 " + byName.matches.map(function (m) { return m.yahoo; }).join("、")
        + "，代码「" + c + "」对应 " + codeMatches.map(function (m) { return m.yahoo; }).join("、")
        + "。两边要是同一只才能预览。",
    };
  }

  return {
    ALIASES: ALIASES,
    lookupSymbols: lookupSymbols,
    matchFromParsedQuote: matchFromParsedQuote,
    validatePair: validatePair,
    inferCurrency: inferCurrency,
    normalizeSymbol: normalizeSymbol,
    sameTicker: sameTicker,
  };
});
