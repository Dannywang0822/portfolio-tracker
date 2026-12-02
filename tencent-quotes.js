/* 腾讯财经免密钥行情。浏览器直连 qt.gtimg.cn（CORS: *，正文 GBK）。
 * 文档与实测频率见 README「行情频率」。这里只做代码映射和字段解析。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TencentQuotes = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /** 批量现价。fmt=json 仍是 GBK；响应带 Access-Control-Allow-Origin: *。 */
  var QUOTE_ENDPOINT = "https://qt.gtimg.cn/q=";
  /** 任一市场处于常规交易或盘前时的页面轮询。对齐沪深 Level-1 约 3 秒快照。 */
  var POLL_OPEN_MS = 3000;
  /** 三市常规时段都未开时的页面轮询。行情源本身在休市后仍会刷新时间戳，价格通常不动。 */
  var POLL_CLOSED_MS = 60000;

  function num(v) {
    if (v == null || v === "") return null;
    var n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /**
   * 持仓里存的是 Yahoo 风格代码（PDD、0700.HK、300629.SZ、600519.SS）。
   * 港股用 r_hk：2026-12-02 港股下午盘，r_hk 时间戳距墙钟 1–3 秒，无前缀 hk 约滞后 15 分钟。
   * 返回 null 表示这个代码不应拿去问腾讯（交给备用源）。
   */
  function tencentCode(raw, currency) {
    var s = String(raw || "").trim().toUpperCase();
    if (!s) return null;
    if (s === "USDHKD=X" || s === "USDHKD") return "fxUSDHKD";
    if (s === "USDCNY=X" || s === "USDCNY") return "fxUSDCNY";
    if (s.indexOf("=") >= 0) return null;

    var m = s.match(/^(\d{6})\.(SS|SH)$/);
    if (m) return "sh" + m[1];
    m = s.match(/^(\d{6})\.SZ$/);
    if (m) return "sz" + m[1];
    m = s.match(/^(\d{1,5})\.HK$/);
    if (m) return "r_hk" + m[1].padStart(5, "0");

    if (/^\d{1,5}$/.test(s) && currency === "HKD") return "r_hk" + s.padStart(5, "0");
    if (/^\d{6}$/.test(s)) {
      return ("569".indexOf(s.charAt(0)) >= 0 ? "sh" : "sz") + s;
    }
    if (/^[A-Z][A-Z0-9.\-]{0,15}$/.test(s)) return "us" + s;
    return null;
  }

  function currencyOf(fields) {
    var i;
    if (!fields) return null;
    if (fields[35] === "USD" || fields[35] === "HKD" || fields[35] === "CNY") return fields[35];
    if (fields[75] === "USD" || fields[75] === "HKD" || fields[75] === "CNY") return fields[75];
    for (i = fields.length - 1; i >= 30; i--) {
      if (fields[i] === "USD" || fields[i] === "HKD" || fields[i] === "CNY") return fields[i];
    }
    return null;
  }

  /** 股票 / ETF。下标与 qt.gtimg.cn 的 ~ 字段一致：3 现价，4 昨收，30 时间，32 涨跌幅%。 */
  function parseEquity(fields) {
    if (!Array.isArray(fields) || fields.length < 5) return null;
    var price = num(fields[3]);
    if (price == null || price <= 0) return null;
    var prev = num(fields[4]);
    var previousClose = prev != null && prev > 0 ? prev : null;
    var changePct = num(fields[32]);
    if (changePct == null && previousClose) {
      changePct = ((price - previousClose) / previousClose) * 100;
    }
    return {
      price: price,
      previousClose: previousClose,
      changePct: changePct,
      currency: currencyOf(fields),
      quoteTime: fields[30] ? String(fields[30]) : "",
      name: fields[1] ? String(fields[1]) : "",
    };
  }

  /** 外汇布局不同：3 是价格，4 常为 0，5 是时间戳。 */
  function parseFx(fields) {
    if (!Array.isArray(fields) || fields.length < 4) return null;
    var price = num(fields[3]);
    if (price == null || price <= 0) return null;
    return {
      price: price,
      quoteTime: fields[5] ? String(fields[5]) : (fields[30] ? String(fields[30]) : ""),
      name: fields[1] ? String(fields[1]) : "",
    };
  }

  function quoteUrl(codes) {
    return QUOTE_ENDPOINT + codes.map(encodeURIComponent).join(",") + "&fmt=json";
  }

  function decodeGbk(buffer) {
    return new TextDecoder("gbk").decode(buffer);
  }

  async function fetchOnce(codes) {
    var res = await fetch(quoteUrl(codes), {
      cache: "no-store",
      mode: "cors",
      credentials: "omit",
      headers: { Accept: "application/json,text/plain,*/*" },
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    var text = decodeGbk(await res.arrayBuffer());
    var data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("unexpected quote payload");
    }
    return data;
  }

  async function fetchBatch(codes) {
    var seen = Object.create(null);
    var uniq = [];
    var i;
    for (i = 0; i < codes.length; i++) {
      var c = codes[i];
      if (!c || seen[c]) continue;
      seen[c] = 1;
      uniq.push(c);
    }
    var out = {};
    for (i = 0; i < uniq.length; i += 50) {
      var slice = uniq.slice(i, i + 50);
      var part = await fetchOnce(slice);
      var k;
      for (k in part) {
        if (Object.prototype.hasOwnProperty.call(part, k)) out[k] = part[k];
      }
    }
    return out;
  }

  return {
    QUOTE_ENDPOINT: QUOTE_ENDPOINT,
    POLL_OPEN_MS: POLL_OPEN_MS,
    POLL_CLOSED_MS: POLL_CLOSED_MS,
    tencentCode: tencentCode,
    parseEquity: parseEquity,
    parseFx: parseFx,
    quoteUrl: quoteUrl,
    decodeGbk: decodeGbk,
    fetchBatch: fetchBatch,
  };
});
