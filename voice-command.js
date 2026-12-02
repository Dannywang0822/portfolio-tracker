/* 口令改仓 · 本地规则解析（无网络、无密钥、无模型）
 * 浏览器：window.VoiceCommand
 * 测试：require("./voice-command.js")
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.VoiceCommand = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var ACCOUNTS = [
    { id: "futu", label: "富途" },
    { id: "pingan", label: "平安" },
    { id: "winglung", label: "招商永隆" },
    { id: "citic", label: "中信国际" },
  ];
  var ACCOUNT_ALIASES = [
    ["招商永隆", "winglung"],
    ["永隆银行", "winglung"],
    ["永隆", "winglung"],
    ["wing lung", "winglung"],
    ["winglung", "winglung"],
    ["中信国际", "citic"],
    ["中信", "citic"],
    ["citic", "citic"],
    ["平安证券", "pingan"],
    ["平安", "pingan"],
    ["pingan", "pingan"],
    ["富途牛牛", "futu"],
    ["富途", "futu"],
    ["futu", "futu"],
  ].sort(function (a, b) { return b[0].length - a[0].length; });

  var CURRENCIES = [
    ["美元", "USD"], ["美金", "USD"], ["usd", "USD"],
    ["港币", "HKD"], ["港元", "HKD"], ["hkd", "HKD"],
    ["人民币", "CNY"], ["人民币元", "CNY"], ["rmb", "CNY"], ["cny", "CNY"],
  ].sort(function (a, b) { return b[0].length - a[0].length; });

  var ACTIONS = [
    ["全部卖掉", "clear"], ["全部卖出", "clear"], ["全部清掉", "clear"],
    ["清仓", "clear"], ["卖光", "clear"], ["清空", "clear"], ["全卖", "clear"],
    ["新增", "create"], ["新建", "create"], ["开仓", "create"], ["建仓", "create"],
    ["加仓", "buy"], ["买入", "buy"], ["增持", "buy"], ["补仓", "buy"], ["买进", "buy"], ["购买", "buy"],
    ["减仓", "sell"], ["减持", "sell"], ["卖出", "sell"], ["卖掉", "sell"], ["售出", "sell"], ["减半", "sell"],
    ["买", "buy"], ["卖", "sell"],
  ].sort(function (a, b) { return b[0].length - a[0].length; });

  var ACTION_LABEL = { buy: "买入", sell: "卖出", clear: "清仓", create: "新增" };

  var NAME_ALIASES = [
    { re: /特斯拉|tesla/i, tickers: ["TSLA"] },
    { re: /拼多多|pinduoduo/i, tickers: ["PDD"] },
    { re: /中芯国际|中芯/, tickers: ["0981.HK"] },
    { re: /极兔速递|极兔/, tickers: ["1519.HK"] },
    { re: /腾讯控股|腾讯/, tickers: ["0700.HK"] },
    { re: /泡泡玛特/, tickers: ["9992.HK"] },
    { re: /新劲刚/, tickers: ["300629.SZ"] },
    { re: /贵州茅台|茅台/, tickers: ["600519.SS"] },
    { re: /诺和诺德|novo\s*nordisk|novo/i, tickers: ["NVO"] },
    { re: /coinbase/i, tickers: ["COIN"] },
  ];

  var CCY_RULE_MSG = {
    CNY: "A股代码只能选人民币 CNY",
    HKD: "港股代码只能选港币 HKD",
    USD: "美股代码只能选美元 USD",
  };
  var MARKET_FROM_CURRENCY = { USD: "us", HKD: "hk", CNY: "cn" };
  var CN_DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  var CN_UNIT = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 };
  var CN_BIG = { 万: 10000, 萬: 10000, 亿: 100000000, 億: 100000000 };
  var STOP_TICKER = { USD: 1, HKD: 1, CNY: 1, RMB: 1, HK: 1, SZ: 1, SH: 1, SS: 1, US: 1 };
  var STOP_NAME = { 一下: 1, 这个: 1, 那个: 1, 大约: 1, 大概: 1, 左右: 1, 持仓: 1, 股票: 1 };

  var EXAMPLES = [
    "中信 TSLA 加仓 100股 成本 410",
    "卖出 0981 1000股",
    "减仓 泡泡玛特 500",
    "清仓 COIN",
    "新增 招商永隆 AAPL 100股 成本 230 美元",
  ];

  function accountLabel(id) {
    for (var i = 0; i < ACCOUNTS.length; i++) if (ACCOUNTS[i].id === id) return ACCOUNTS[i].label;
    return id || "";
  }

  function fail(message, hint) {
    return { ok: false, message: message, hint: hint || message };
  }

  function round4(n) { return Math.round((n + Number.EPSILON) * 1e4) / 1e4; }
  function round6(n) { return Math.round((n + Number.EPSILON) * 1e6) / 1e6; }

  function readNumberAt(s, i) {
    if (i >= s.length) return null;
    var sub = s.slice(i);
    var m = sub.match(/^(?:\d{1,3}(?:[,，]\d{3})+|\d+)(?:\.\d+)?/);
    if (m) {
      return { value: Number(m[0].replace(/[,，]/g, "")), end: i + m[0].length };
    }
    var ch0 = s[i];
    if (!(ch0 in CN_DIGIT || ch0 in CN_UNIT || ch0 in CN_BIG)) return null;
    var total = 0, section = 0, current = 0, k = i, saw = false;
    while (k < s.length) {
      var ch = s[k];
      if (ch in CN_DIGIT) { current = CN_DIGIT[ch]; saw = true; k++; }
      else if (ch in CN_UNIT) { section += (current || 1) * CN_UNIT[ch]; current = 0; saw = true; k++; }
      else if (ch in CN_BIG) {
        section += current;
        total += section * CN_BIG[ch];
        section = 0;
        current = 0;
        saw = true;
        k++;
      } else break;
    }
    if (!saw) return null;
    var value = total + section + current;
    if (s[k] === "点" || s[k] === "點") {
      k++;
      var dec = "";
      while (k < s.length && (s[k] in CN_DIGIT || /[0-9]/.test(s[k]))) {
        dec += (s[k] in CN_DIGIT) ? String(CN_DIGIT[s[k]]) : s[k];
        k++;
      }
      if (dec) value += Number("0." + dec);
    }
    return { value: value, end: k };
  }

  function readNumberFromEnd(s) {
    var m = String(s || "").match(/(?:\d{1,3}(?:[,，]\d{3})+|\d+)(?:\.\d+)?$/);
    if (m) {
      var start = s.length - m[0].length;
      return { value: Number(m[0].replace(/[,，]/g, "")), start: start, end: s.length };
    }
    for (var i = 0; i < s.length; i++) {
      var n = readNumberAt(s, i);
      if (n && n.end === s.length) return { value: n.value, start: i, end: n.end };
    }
    return null;
  }

  function parseSpokenNumber(s) {
    var t = String(s || "").trim().normalize("NFKC");
    var n = readNumberAt(t, 0);
    if (!n || n.end !== t.length || !isFinite(n.value)) return null;
    return n.value;
  }

  function consume(text, dict) {
    var found = [];
    var rest = "";
    var lower = text.toLowerCase();
    var i = 0;
    while (i < text.length) {
      var hit = null;
      for (var d = 0; d < dict.length; d++) {
        var word = dict[d][0];
        if (lower.startsWith(word.toLowerCase(), i)) { hit = dict[d]; break; }
      }
      if (hit) {
        found.push(hit[1]);
        i += hit[0].length;
        rest += " ";
      } else {
        rest += text[i];
        i++;
      }
    }
    return { found: found, rest: rest };
  }

  function unique(arr) {
    var out = [];
    var seen = {};
    for (var i = 0; i < arr.length; i++) {
      if (seen[arr[i]]) continue;
      seen[arr[i]] = 1;
      out.push(arr[i]);
    }
    return out;
  }

  function inferCurrencyFromCode(raw) {
    var u = String(raw || "").trim().toUpperCase();
    if (!u) return null;
    if (/\.(SZ|SS|SH)$/.test(u) || /^(?:SZ|SH)?\d{6}$/.test(u)) return "CNY";
    if (/\.HK$/.test(u) || /^\d{4,5}$/.test(u)) return "HKD";
    if (/^[A-Z][A-Z.\-]{0,9}$/.test(u)) return "USD";
    return null;
  }

  function normalizeYahooSymbol(raw, currency) {
    var s = String(raw || "").trim().toUpperCase();
    if (!s) return s;
    if (currency === "USD") s = s.replace(/\.US$/, "");
    s = s.replace(/^SH(\d{6})$/, "$1.SS").replace(/^SZ(\d{6})$/, "$1.SZ");
    s = s.replace(/^(\d{6})\.(SH|SS)$/, "$1.SS").replace(/^(\d{6})\.SZ$/, "$1.SZ");
    if (s.includes("=") || /\.(HK|SS|SZ|NY|TO|L|T|AX|KQ|KS)$/i.test(s)) return s;
    if (/^\d{1,6}$/.test(s)) {
      if (currency === "HKD") return s.padStart(4, "0") + ".HK";
      if ((currency === "CNY" || !currency || currency === "USD") && s.length === 6) {
        if ("569".includes(s[0])) return s + ".SS";
        return s + ".SZ";
      }
    }
    return s;
  }

  function tickerKeys(raw) {
    var s = String(raw || "").trim().toUpperCase();
    var keys = {};
    if (!s) return keys;
    keys[s] = 1;
    var bare = s.replace(/\.(HK|SZ|SS|SH|US)$/i, "");
    keys[bare] = 1;
    if (/^\d+$/.test(bare)) {
      var stripped = bare.replace(/^0+/, "") || "0";
      if (stripped.length >= 3) keys[stripped] = 1;
      if (bare.length <= 5) {
        keys[bare.padStart(4, "0")] = 1;
        keys[bare.padStart(5, "0")] = 1;
      }
    }
    return keys;
  }

  function sameTicker(a, b) {
    var A = tickerKeys(a);
    var B = tickerKeys(b);
    var k;
    for (k in A) {
      if (!Object.prototype.hasOwnProperty.call(A, k)) continue;
      if (/^\d+$/.test(k) && k.length < 3) continue;
      if (B[k]) return true;
    }
    var al = String(a || "").toUpperCase().replace(/\.(HK|SZ|SS|SH|US)$/i, "");
    var bl = String(b || "").toUpperCase().replace(/\.(HK|SZ|SS|SH|US)$/i, "");
    return /^[A-Z]/.test(al) && al === bl && al.length > 0;
  }

  function holdingTicker(h) {
    return h.yahoo || h.ticker || "";
  }

  function matchByTicker(holdings, raw) {
    var out = [];
    for (var i = 0; i < holdings.length; i++) {
      var h = holdings[i];
      if (sameTicker(raw, holdingTicker(h)) || sameTicker(raw, h.ticker) || sameTicker(raw, h.name)) out.push(h);
    }
    return out;
  }

  function matchByName(holdings, query) {
    var q = String(query || "").replace(/\s/g, "");
    if (q.length < 2) return [];
    var out = [];
    var seen = {};
    function add(h) {
      if (!h || seen[h.id]) return;
      seen[h.id] = 1;
      out.push(h);
    }
    for (var a = 0; a < NAME_ALIASES.length; a++) {
      if (!NAME_ALIASES[a].re.test(q)) continue;
      var tickers = NAME_ALIASES[a].tickers;
      for (var i = 0; i < holdings.length; i++) {
        var h = holdings[i];
        for (var t = 0; t < tickers.length; t++) {
          if (sameTicker(tickers[t], holdingTicker(h))) { add(h); break; }
        }
      }
    }
    var ql = q.toLowerCase();
    for (var j = 0; j < holdings.length; j++) {
      var name = String(holdings[j].name || "").replace(/\s/g, "");
      var nl = name.toLowerCase();
      if (!name) continue;
      if (nl === ql || nl.indexOf(ql) >= 0 || ql.indexOf(nl) >= 0) add(holdings[j]);
    }
    return out;
  }

  function intersect(a, b) {
    var ids = {};
    for (var i = 0; i < b.length; i++) ids[b[i].id] = 1;
    return a.filter(function (h) { return ids[h.id]; });
  }

  function extractFraction(text) {
    var rest = text;
    if (/一半|半仓/.test(rest)) {
      return { frac: 0.5, rest: rest.replace(/一半仓|半仓|一半/g, " ") };
    }
    var p = rest.indexOf("百分之");
    if (p >= 0) {
      var num = readNumberAt(rest, p + 3);
      if (!num) return { error: "「百分之」后面要写数字，例如百分之二十" };
      return { frac: num.value / 100, rest: rest.slice(0, p) + " " + rest.slice(num.end) };
    }
    var pm = rest.match(/(\d+(?:\.\d+)?)\s*[%％]/);
    if (pm) {
      return { frac: Number(pm[1]) / 100, rest: rest.replace(pm[0], " ") };
    }
    var idx = rest.indexOf("分之");
    if (idx >= 0) {
      var left = rest.slice(0, idx).replace(/\s+$/, "");
      var right = rest.slice(idx + 2);
      var den = readNumberFromEnd(left);
      var numer = readNumberAt(right, 0);
      if (!den || !numer || !(den.value > 0)) return { error: "分数没看懂。可以说「一半」或「三分之一」" };
      return { frac: numer.value / den.value, rest: left.slice(0, den.start) + " " + right.slice(numer.end) };
    }
    return { frac: null, rest: rest };
  }

  function extractPrice(text) {
    var keys = ["成本价", "买入价", "成交价", "均价", "单价", "价格", "成本", "@", "＠"];
    var lower = text.toLowerCase();
    var best = -1;
    var key = "";
    for (var i = 0; i < keys.length; i++) {
      var at = lower.indexOf(keys[i].toLowerCase());
      if (at >= 0 && (best < 0 || at < best || (at === best && keys[i].length > key.length))) {
        best = at;
        key = keys[i];
      }
    }
    if (best < 0) return { price: null, rest: text };
    var from = best + key.length;
    while (from < text.length && /[\s:：]/.test(text[from])) from++;
    var n = readNumberAt(text, from);
    if (!n) return { error: "请在「" + key + "」后面写上价格，例如「成本 410」" };
    if (!(n.value > 0)) return { error: "价格要大于 0" };
    return { price: n.value, rest: text.slice(0, best) + " " + text.slice(n.end) };
  }

  function extractQty(text) {
    var qty = null;
    var guard = 0;
    while (guard++ < 8) {
      var foundAt = -1;
      var num = null;
      for (var i = 0; i < text.length; i++) {
        if (text[i] !== "股" && text[i] !== "手") continue;
        var prefix = text.slice(0, i).replace(/\s+$/, "");
        var n = readNumberFromEnd(prefix);
        if (!n) continue;
        if (!/^\s*$/.test(text.slice(n.end, i))) continue;
        foundAt = i;
        num = n;
        break;
      }
      if (foundAt < 0) break;
      if (text[foundAt] === "手") {
        return { error: "「手」的股数每只股票不一样，请改说多少股", hint: "例如把「10手」改成「1000股」" };
      }
      if (qty != null) return { error: "只写一处股数就好" };
      qty = num.value;
      text = text.slice(0, num.start) + " " + text.slice(foundAt + 1);
    }
    return { qty: qty, rest: text };
  }

  function extractSpokenNumbers(text) {
    var values = [];
    var rest = "";
    var i = 0;
    while (i < text.length) {
      var ch = text[i];
      var n = (ch in CN_DIGIT || ch in CN_UNIT || ch in CN_BIG) ? readNumberAt(text, i) : null;
      if (n && n.end > i) {
        values.push(n.value);
        rest += " ";
        i = n.end;
      } else {
        rest += text[i];
        i++;
      }
    }
    return { values: values, rest: rest };
  }

  function classifyTokens(text, holdings, op) {
    var re = /[A-Za-z]{1,6}(?:\.[A-Za-z]{1,4})?|\d{1,6}(?:\.(?:HK|SZ|SS|SH))?/gi;
    var tokens = [];
    var m;
    while ((m = re.exec(text))) tokens.push({ raw: m[0], index: m.index, end: m.index + m[0].length });
    var tickers = [];
    var numbers = [];
    for (var i = 0; i < tokens.length; i++) {
      var raw = tokens[i].raw;
      var up = raw.toUpperCase();
      if (/^[A-Z]/.test(up)) {
        if (STOP_TICKER[up]) continue;
        tickers.push(up);
        continue;
      }
      var isTicker = false;
      if (/\.(HK|SZ|SS|SH)$/.test(up)) isTicker = true;
      else if (matchByTicker(holdings, up).length) isTicker = true;
      else if (/^\d{6}$/.test(up)) {
        var listed = /^[0356]/.test(up);
        var roundLot = /000$/.test(up) && !listed && !matchByTicker(holdings, up).length && op !== "create";
        isTicker = !roundLot;
      } else if (/^\d{4,5}$/.test(up) && op === "create") isTicker = true;
      if (isTicker) tickers.push(up);
      else numbers.push(Number(up));
    }
    var names = [];
    var stripped = text.replace(re, " ");
    var runs = stripped.match(/[\u4e00-\u9fff]{2,}/g) || [];
    for (var r = 0; r < runs.length; r++) if (!STOP_NAME[runs[r]]) names.push(runs[r]);
    return { tickers: unique(tickers), numbers: numbers, names: names };
  }

  function accountHint(list) {
    var labels = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var id = list[i].account;
      if (seen[id]) continue;
      seen[id] = 1;
      labels.push(accountLabel(id));
    }
    return "请说明账户：" + labels.join(" / ");
  }

  function weightedAvg(oldShares, oldAvg, addShares, price) {
    var next = oldShares + addShares;
    if (!(next > 0)) return oldAvg;
    if (!(oldShares > 0)) return price;
    return (oldShares * oldAvg + addShares * price) / next;
  }

  function buildUpdate(h, op, qty, price) {
    var beforeS = Number(h.shares) || 0;
    var beforeA = Number(h.avgCost) || 0;
    var afterS = beforeS;
    var afterA = beforeA;
    var quantity = qty;
    if (op === "clear") {
      if (!(beforeS > 0)) return { error: "「" + (h.name || h.ticker) + "」已经是 0 股", hint: "不用再清仓" };
      quantity = beforeS;
      afterS = 0;
      afterA = beforeA;
    } else if (op === "sell") {
      if (!(quantity > 0)) return { error: "请补充卖出股数", hint: "可以说「1000股」「一半」「三分之一」或「百分之二十」" };
      if (quantity > beforeS + 1e-6) {
        return {
          error: "股数不足：现有 " + beforeS + " 股，要卖 " + quantity + " 股",
          hint: "请把股数改到 " + beforeS + " 以内，或直接说清仓",
        };
      }
      afterS = round4(beforeS - quantity);
      if (afterS < 0) afterS = 0;
      afterA = beforeA;
    } else if (op === "buy") {
      if (!(quantity > 0)) return { error: "请补充买入股数", hint: "例如「100股」或「一百股」" };
      if (!(price > 0)) return { error: "买入还缺价格", hint: "请补充成本，例如「成本 410」" };
      afterS = round4(beforeS + quantity);
      afterA = round6(weightedAvg(beforeS, beforeA, quantity, price));
    }
    var yahoo = holdingTicker(h);
    return {
      change: {
        op: op,
        action: ACTION_LABEL[op],
        id: h.id,
        account: h.account,
        accountLabel: accountLabel(h.account),
        name: h.name,
        ticker: h.ticker || yahoo,
        yahoo: yahoo,
        currency: h.currency,
        sharesBefore: beforeS,
        sharesAfter: afterS,
        avgCostBefore: beforeA,
        avgCostAfter: afterA,
        quantity: quantity,
        price: op === "buy" ? price : null,
        payload: {
          id: h.id,
          name: h.name,
          ticker: yahoo,
          yahoo: yahoo,
          shares: afterS,
          avgCost: afterA,
          currency: h.currency,
          account: h.account,
          market: h.market || MARKET_FROM_CURRENCY[h.currency] || "us",
          custom: true,
        },
      },
    };
  }

  function aliasYahoos(query) {
    var found = [];
    var q = String(query || "").replace(/\s/g, "");
    if (!q) return found;
    for (var a = 0; a < NAME_ALIASES.length; a++) {
      if (!NAME_ALIASES[a].re.test(q)) continue;
      var tickers = NAME_ALIASES[a].tickers;
      for (var t = 0; t < tickers.length; t++) {
        if (found.indexOf(tickers[t]) < 0) found.push(tickers[t]);
      }
    }
    return found;
  }

  /** 这个账户还没有这只股票时，确认后的买入 / 新增直接建仓，不先写 0 股占位。 */
  function buildOpenChange(opts) {
    var account = opts.account;
    var ticker = opts.ticker;
    var names = opts.names || [];
    var qty = opts.qty;
    var price = opts.price;
    var explicitCcy = opts.explicitCcy;
    var softYuan = opts.softYuan;
    var holdings = opts.holdings || [];
    var action = opts.action || "新增";
    var needWord = action === "新增" ? "新增" : "新开仓";
    if (!ticker) return { error: needWord + "要写代码", hint: "例如「中信 AAPL 加仓 100股 成本 230」" };
    if (!account) return { error: needWord + "要写账户", hint: "请说明账户：富途 / 平安 / 招商永隆 / 中信" };
    if (!(qty > 0)) return { error: needWord + "要写股数", hint: "例如「100股」" };
    if (!(price > 0)) return { error: needWord + "要写成本", hint: "例如「成本 230」" };
    var inferred = inferCurrencyFromCode(ticker);
    var currency = explicitCcy || inferred;
    if (!currency) return { error: "请写明币种", hint: "美元、港币或人民币，并且要和市场一致" };
    if (inferred && explicitCcy && inferred !== explicitCcy) {
      return { error: CCY_RULE_MSG[inferred], hint: "请改成" + (inferred === "CNY" ? "人民币" : inferred === "HKD" ? "港币" : "美元") };
    }
    if (softYuan && inferred && inferred !== "CNY" && !explicitCcy) {
      return { error: "「元」可能是人民币，和代码市场不一致", hint: "请写明美元、港币或人民币" };
    }
    var yahoo = normalizeYahooSymbol(ticker, currency);
    var existed = holdings.filter(function (h) {
      return h.account === account && (sameTicker(yahoo, holdingTicker(h)) || sameTicker(ticker, holdingTicker(h)));
    });
    if (existed.length) {
      return {
        error: accountLabel(account) + "已经有 " + (existed[0].ticker || yahoo),
        hint: "请改用加仓，不要再新增一行",
      };
    }
    var siblings = matchByTicker(holdings, ticker);
    var displayName = names[0] || (siblings[0] && siblings[0].name) || yahoo;
    return {
      change: {
        op: "create",
        action: action,
        id: null,
        account: account,
        accountLabel: accountLabel(account),
        name: displayName,
        ticker: yahoo,
        yahoo: yahoo,
        currency: currency,
        sharesBefore: 0,
        sharesAfter: round4(qty),
        avgCostBefore: null,
        avgCostAfter: round6(price),
        quantity: round4(qty),
        price: price,
        payload: {
          id: null,
          name: displayName,
          ticker: yahoo,
          yahoo: yahoo,
          shares: round4(qty),
          avgCost: round6(price),
          currency: currency,
          account: account,
          market: MARKET_FROM_CURRENCY[currency] || "us",
          custom: true,
        },
      },
    };
  }

  function parseClause(raw, holdings) {
    var text = String(raw || "").replace(/\s+/g, " ").trim();
    if (!text) return { skip: true };

    var accounts = consume(text, ACCOUNT_ALIASES);
    var accountIds = unique(accounts.found);
    if (accountIds.length > 1) {
      return { error: "一句话里有多个账户", hint: "请拆成两句，或只留一个账户" };
    }
    var account = accountIds[0] || null;
    text = accounts.rest;

    var currencies = consume(text, CURRENCIES);
    var ccyList = unique(currencies.found);
    if (ccyList.length > 1) return { error: "币种互相矛盾", hint: "只保留一个：美元、港币或人民币" };
    var explicitCcy = ccyList[0] || null;
    text = currencies.rest;
    var softYuan = false;
    if (/元/.test(text)) {
      softYuan = !explicitCcy;
      text = text.replace(/元/g, " ");
    }

    var actions = consume(text, ACTIONS);
    var ops = unique(actions.found);
    if (!ops.length) {
      return { error: "请说明是买入、卖出、清仓还是新增", hint: "例如「加仓」「卖出」「清仓」「新增」" };
    }
    if (ops.length > 1) return { error: "一句话里有多个动作", hint: "请用逗号拆开，例如「清仓 COIN，卖出 0981 1000股」" };
    var op = ops[0];
    var saidHalf = /减半/.test(String(raw || ""));
    text = actions.rest;

    var frac = extractFraction(text);
    if (frac.error) return { error: frac.error, hint: frac.hint || "可以说「一半」「三分之一」或「百分之二十」" };
    if (saidHalf) frac.frac = 0.5;
    text = frac.rest;
    if (frac.frac != null && !(frac.frac > 0 && frac.frac <= 1)) {
      return { error: "比例要在 0 和 100% 之间", hint: "例如「一半」或「百分之二十」" };
    }

    var priceR = extractPrice(text);
    if (priceR.error) return { error: priceR.error, hint: priceR.hint || "例如「成本 410」或「价格 120」" };
    text = priceR.rest;

    var qtyR = extractQty(text);
    if (qtyR.error) return { error: qtyR.error, hint: qtyR.hint || "请改用股数" };
    text = qtyR.rest;
    var spoken = extractSpokenNumbers(text);
    text = spoken.rest;

    if ((op === "sell" || op === "clear") && priceR.price != null) {
      return { error: "卖出不改成本均价", hint: "请去掉价格。成本会保持不变" };
    }
    if (op === "clear" && (qtyR.qty != null || frac.frac != null)) {
      return { error: "清仓会卖掉全部", hint: "若只卖一部分，请改说卖出，并写股数或「一半」" };
    }
    if ((op === "buy" || op === "create") && frac.frac != null) {
      return { error: "买入请写具体股数", hint: "「一半」只用于卖出，例如「卖掉一半 PDD」" };
    }

    var tok = classifyTokens(text, holdings, op);
    if (tok.tickers.length > 1) {
      return { error: "这句话里有多个代码：" + tok.tickers.join("、"), hint: "一次只改一个代码，或用逗号拆开" };
    }
    var ticker = tok.tickers[0] || null;
    var names = tok.names;
    var loose = tok.numbers.concat(spoken.values);
    var qty = qtyR.qty;
    if (qty == null && loose.length === 1) qty = loose[0];
    else if (qty == null && loose.length > 1) {
      return { error: "有多个数字，分不清股数和价格", hint: "股数后面加「股」，价格前面加「成本」" };
    } else if (qty != null && loose.length) {
      return { error: "多出来的数字：" + loose.join("、"), hint: "如果这是价格，请写成「成本 " + loose[0] + "」" };
    }
    if (qty != null && !(qty > 0)) return { error: "股数要大于 0", hint: "例如「100股」" };

    var byTicker = ticker ? matchByTicker(holdings, ticker) : null;
    var byName = [];
    for (var n = 0; n < names.length; n++) byName = byName.concat(matchByName(holdings, names[n]));
    byName = uniqueById(byName);

    var hits = [];
    if (byTicker && byName.length) hits = intersect(byTicker, byName);
    else if (byTicker) hits = byTicker;
    else hits = byName;

    if (ticker && byName.length && !hits.length) {
      return { error: "名称和代码对不上", hint: "请只留代码，或改成和持仓一致的名称" };
    }
    if (account) hits = hits.filter(function (h) { return h.account === account; });

    if (op === "create") {
      return buildOpenChange({
        account: account, ticker: ticker, names: names, qty: qty, price: priceR.price,
        explicitCcy: explicitCcy, softYuan: softYuan, holdings: holdings, action: "新增",
      });
    }

    if (!ticker && !names.length) {
      return { error: "请说明股票代码或名称", hint: "例如 TSLA、0981、泡泡玛特、特斯拉" };
    }
    if (!hits.length) {
      if (op === "buy") {
        var code = ticker;
        if (!code) {
          var aliased = [];
          for (var ni = 0; ni < names.length; ni++) {
            var ys = aliasYahoos(names[ni]);
            for (var yi = 0; yi < ys.length; yi++) if (aliased.indexOf(ys[yi]) < 0) aliased.push(ys[yi]);
          }
          if (aliased.length === 1) code = aliased[0];
          else if (aliased.length > 1) return { error: "这个名称对上了多只股票", hint: "请写明代码" };
        }
        if (!code) {
          return {
            error: "没有找到「" + (names.join("") || "这只股票") + "」",
            hint: "新开仓请写账户、代码、股数和成本，例如「中信 AAPL 加仓 100股 成本 230」",
          };
        }
        return buildOpenChange({
          account: account, ticker: code, names: names, qty: qty, price: priceR.price,
          explicitCcy: explicitCcy, softYuan: softYuan, holdings: holdings, action: "买入",
        });
      }
      var what = ticker || names.join("");
      if (account) {
        return {
          error: accountLabel(account) + "里没有「" + what + "」",
          hint: "卖出和清仓只能改这个账户里已有的股票",
        };
      }
      return {
        error: "没有找到「" + what + "」",
        hint: "请核对代码或名称，并写明账户",
      };
    }
    if (hits.length > 1) {
      return { error: (ticker || names[0] || "这只股票") + " 在多个账户里都有", hint: accountHint(hits) };
    }
    var h = hits[0];
    if (op === "sell" && frac.frac != null) {
      if (qty != null) return { error: "不要同时写比例和股数", hint: "留「一半」或留具体股数，二选一" };
      qty = round4((Number(h.shares) || 0) * frac.frac);
      if (!(qty > 0)) return { error: "按这个比例卖出不足 1 股的零头", hint: "请改说具体股数" };
    }
    if (op === "sell" && frac.frac == null && qty == null) {
      return { error: "请补充卖出股数", hint: "可以说「1000股」「一半」「三分之一」或「百分之二十」" };
    }
    return buildUpdate(h, op, qty, priceR.price);
  }

  function uniqueById(list) {
    var out = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      if (!list[i] || seen[list[i].id]) continue;
      seen[list[i].id] = 1;
      out.push(list[i]);
    }
    return out;
  }

  function splitClauses(text) {
    var t = String(text || "").normalize("NFKC").trim();
    if (!t) return [];
    return t.split(/[，,；;。\n]+|然后|并且|同时/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function applyMemory(holdings, change) {
    if (change.op === "create") {
      return holdings.concat([{
        id: "pending-" + holdings.length,
        name: change.name,
        ticker: change.yahoo,
        yahoo: change.yahoo,
        shares: change.sharesAfter,
        avgCost: change.avgCostAfter,
        currency: change.currency,
        account: change.account,
        custom: true,
      }]);
    }
    return holdings.map(function (h) {
      if (h.id !== change.id) return h;
      return {
        id: h.id, name: h.name, ticker: h.ticker, yahoo: h.yahoo,
        shares: change.sharesAfter, avgCost: change.avgCostAfter,
        currency: h.currency, account: h.account, market: h.market, custom: h.custom, override: h.override,
      };
    });
  }

  function parseVoiceCommand(text, holdings) {
    var clauses = splitClauses(text);
    if (!clauses.length) {
      return fail("请先输入或说出指令", "例如「中信 TSLA 加仓 100股 成本 410」");
    }
    var book = (holdings || []).filter(function (h) { return h && !h.deleted; }).map(function (h) {
      return {
        id: h.id, name: h.name, ticker: h.ticker, yahoo: h.yahoo || h.ticker,
        shares: Number(h.shares) || 0, avgCost: Number(h.avgCost) || 0,
        currency: h.currency, account: h.account, market: h.market,
        custom: !!h.custom, override: !!h.override,
      };
    });
    var changes = [];
    for (var i = 0; i < clauses.length; i++) {
      var parsed = parseClause(clauses[i], book);
      if (parsed.skip) continue;
      if (parsed.error) {
        var prefix = clauses.length > 1 ? ("第" + (i + 1) + "句「" + clauses[i] + "」：") : "";
        return fail(prefix + parsed.error, parsed.hint || parsed.error);
      }
      changes.push(parsed.change);
      book = applyMemory(book, parsed.change);
    }
    if (!changes.length) return fail("没有解析出持仓变动", "请写账户、股票、买入或卖出、股数");
    return { ok: true, changes: changes };
  }

  function shanghaiStamp(date) {
    var d = date instanceof Date ? date : new Date(date);
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(d);
    var m = {};
    for (var i = 0; i < parts.length; i++) m[parts[i].type] = parts[i].value;
    var hh = m.hour === "24" ? "00" : m.hour;
    return m.year + "-" + m.month + "-" + m.day + " " + hh + ":" + m.minute + ":" + m.second;
  }

  function snapshotHolding(h) {
    if (!h) return null;
    var yahoo = String(h.yahoo || h.ticker || "");
    return {
      id: String(h.id),
      name: String(h.name || yahoo),
      ticker: yahoo,
      yahoo: yahoo,
      shares: Number(h.shares) || 0,
      avgCost: Number(h.avgCost) || 0,
      currency: h.currency || "USD",
      account: h.account || "futu",
      market: h.market || MARKET_FROM_CURRENCY[h.currency] || "us",
      custom: true,
    };
  }

  function planUndo(before, after, action) {
    var holdingId = (after && after.id) || (before && before.id) || "";
    if (action === "新增" || (!before && after)) return { kind: "delete-custom", holdingId: holdingId };
    if (action === "删除" || (before && !after)) {
      if (before && (before.custom || before.override)) {
        return { kind: "restore", holdingId: before.id, holding: snapshotHolding(before) };
      }
      return { kind: "undelete", holdingId: before ? before.id : holdingId };
    }
    if (before && !before.custom && !before.override) return { kind: "drop-override", holdingId: before.id };
    return { kind: "restore", holdingId: before.id, holding: snapshotHolding(before) };
  }

  function makeTxn(input) {
    var now = input.at ? new Date(input.at) : new Date();
    var id = input.id || ("txn-" + now.getTime().toString(36) + "-" + Math.random().toString(36).slice(2, 6));
    return {
      id: id,
      at: now.toISOString(),
      atShanghai: shanghaiStamp(now),
      account: input.account || "",
      accountLabel: input.accountLabel || accountLabel(input.account),
      ticker: input.ticker || "",
      name: input.name || "",
      yahoo: input.yahoo || "",
      action: input.action,
      shares: input.shares,
      price: input.price == null ? null : input.price,
      currency: input.currency || "",
      sharesBefore: input.sharesBefore,
      sharesAfter: input.sharesAfter,
      avgCostBefore: input.avgCostBefore == null ? null : input.avgCostBefore,
      avgCostAfter: input.avgCostAfter == null ? null : input.avgCostAfter,
      inputText: input.inputText || "",
      holdingId: input.holdingId || "",
      undo: input.undo || null,
      undone: false,
    };
  }

  function appendTxn(list, txn) {
    var next = (list || []).concat([txn]);
    return next.length > 200 ? next.slice(next.length - 200) : next;
  }

  function markUndone(list, id) {
    return (list || []).map(function (t) { return t && t.id === id ? Object.assign({}, t, { undone: true }) : t; });
  }

  function filterTxns(list, opts) {
    var account = (opts && opts.account) || "all";
    var q = String((opts && opts.q) || "").trim().toLowerCase();
    var rows = (list || []).filter(function (t) {
      if (!t) return false;
      if (account !== "all" && t.account !== account) return false;
      if (!q) return true;
      var blob = [t.ticker, t.name, t.yahoo, t.inputText, t.action, t.accountLabel].join(" ").toLowerCase();
      return blob.indexOf(q) >= 0;
    });
    rows.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    return rows;
  }

  function latestTxn(list) {
    var rows = (list || []).slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    return rows[0] || null;
  }

  /** 交易表单只拼一句口令，再交给 parseVoiceCommand。不直接改持仓。 */
  function buildTradeCommand(input) {
    input = input || {};
    var acct = String(input.accountLabel || "").trim();
    var ticker = String(input.ticker || "").trim();
    var cname = String(input.name || "").trim();
    var sym = ticker || cname;
    if (cname && ticker && cname.toUpperCase() !== ticker.toUpperCase()) sym = cname + " " + ticker;
    var side = input.side || "buy";
    var shares = input.shares == null ? "" : String(input.shares).trim();
    var fraction = input.fraction ? String(input.fraction).trim() : "";
    var price = input.price == null || input.price === "" ? "" : String(input.price).trim();
    var bits = [];
    if (acct) bits.push(acct);
    if (side === "clear") {
      bits.push("清仓");
      if (sym) bits.push(sym);
      return bits.join(" ");
    }
    if (side === "sell") {
      if (fraction) bits.push("卖掉" + fraction);
      else bits.push("卖出");
      if (sym) bits.push(sym);
      if (!fraction && shares) bits.push(shares + "股");
      return bits.join(" ");
    }
    if (sym) bits.push(sym);
    bits.push("加仓");
    if (shares) bits.push(shares + "股");
    if (price) bits.push("成本 " + price);
    return bits.join(" ");
  }

  return {
    ACCOUNTS: ACCOUNTS,
    EXAMPLES: EXAMPLES,
    parseSpokenNumber: parseSpokenNumber,
    parseVoiceCommand: parseVoiceCommand,
    weightedAvg: weightedAvg,
    inferCurrencyFromCode: inferCurrencyFromCode,
    normalizeYahooSymbol: normalizeYahooSymbol,
    shanghaiStamp: shanghaiStamp,
    planUndo: planUndo,
    makeTxn: makeTxn,
    appendTxn: appendTxn,
    markUndone: markUndone,
    filterTxns: filterTxns,
    latestTxn: latestTxn,
    accountLabel: accountLabel,
    buildTradeCommand: buildTradeCommand,
  };
});
