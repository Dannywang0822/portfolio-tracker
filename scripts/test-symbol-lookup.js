#!/usr/bin/env node
"use strict";

const L = require("../symbol-lookup.js");
const TQ = require("../tencent-quotes.js");

let failed = 0;
function check(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error("FAIL", msg);
  } else {
    console.log("ok", msg);
  }
}

const HOLDINGS = [
  { id: "pdd", name: "拼多多", ticker: "PDD", yahoo: "PDD", currency: "USD", account: "futu" },
  { id: "pdd-w", name: "拼多多", ticker: "PDD", yahoo: "PDD", currency: "USD", account: "winglung" },
  { id: "tsla", name: "Tesla", ticker: "TSLA", yahoo: "TSLA", currency: "USD", account: "citic" },
  { id: "smic", name: "中芯国际", ticker: "0981.HK", yahoo: "0981.HK", currency: "HKD", account: "futu" },
  { id: "xj1", name: "新劲刚", ticker: "300629.SZ", yahoo: "300629.SZ", currency: "CNY", account: "pingan" },
  { id: "xj2", name: "新劲刚", ticker: "300629.SZ", yahoo: "300629.SZ", currency: "CNY", account: "winglung" },
  { id: "etf1", name: "消费ETF招商", ticker: "510150.SS", yahoo: "510150.SS", currency: "CNY", account: "pingan" },
  { id: "etf2", name: "科技ETF华宝", ticker: "515000.SS", yahoo: "515000.SS", currency: "CNY", account: "pingan" },
  { id: "aapl-none", name: "不应被 A 命中", ticker: "A", yahoo: "A", currency: "USD", account: "futu" },
];

const tesla = L.lookupSymbols("特斯拉", HOLDINGS);
check(tesla.status === "one" && tesla.matches[0].yahoo === "TSLA", "名称 特斯拉 → TSLA");
check(tesla.matches[0].currency === "USD", "特斯拉币种 USD");

const tsla = L.lookupSymbols("tsla", HOLDINGS);
check(tsla.status === "one" && tsla.matches[0].yahoo === "TSLA" && tsla.matches[0].name === "Tesla", "代码 TSLA → 持仓名 Tesla");

const pdd = L.lookupSymbols("拼多多", HOLDINGS);
check(pdd.status === "one" && pdd.matches[0].yahoo === "PDD", "两个账户的拼多多只算一只股票");

const code981 = L.lookupSymbols("981", HOLDINGS);
check(code981.status === "one" && code981.matches[0].yahoo === "0981.HK" && code981.matches[0].name === "中芯国际", "981 → 中芯国际");

const xj = L.lookupSymbols("新劲刚", HOLDINGS);
check(xj.status === "one" && xj.matches[0].yahoo === "300629.SZ", "两个账户的新劲刚只算一只");

const etf = L.lookupSymbols("ETF", HOLDINGS);
check(etf.status === "many" && etf.matches.length === 2, "多个名称匹配要给选择");

const none = L.lookupSymbols("不存在的股票ZZZ", HOLDINGS);
check(none.status === "none" && none.matches.length === 0, "没有匹配");

const aapl = L.lookupSymbols("AAPL", HOLDINGS);
check(aapl.status === "none", "本地没有 AAPL");

const fields = [];
fields[1] = "苹果";
fields[3] = "230";
fields[4] = "228";
fields[32] = "1";
fields[35] = "USD";
const parsed = TQ.parseEquity(fields);
check(parsed && parsed.name === "苹果", "腾讯行情字段 1 是名称");
const fromQuote = L.matchFromParsedQuote("AAPL", parsed);
check(fromQuote && fromQuote.name === "苹果" && fromQuote.yahoo === "AAPL" && fromQuote.currency === "USD" && fromQuote.source === "tencent", "代码查行情补名称");

const hk = L.matchFromParsedQuote("700", { name: "腾讯控股", currency: "HKD", price: 400 });
check(hk && hk.yahoo === "0700.HK" && hk.name === "腾讯控股", "港股代码补成 0700.HK");

check(L.lookupSymbols("", HOLDINGS).status === "empty", "空查询");
check(L.lookupSymbols("中", HOLDINGS).status === "none", "单字不乱匹配");

const agree = L.validatePair("特斯拉", "TSLA", HOLDINGS, null);
check(agree.ok && /TSLA/.test(agree.message), "特斯拉和 TSLA 是同一只");
const clash = L.validatePair("特斯拉", "PDD", HOLDINGS, null);
check(!clash.ok && /TSLA/.test(clash.message) && /PDD/.test(clash.message), "特斯拉和 PDD 对不上: " + clash.message);
const maotai = L.validatePair("茅台", "600519", HOLDINGS.concat([
  { id: "mt", name: "贵州茅台", yahoo: "600519.SS", ticker: "600519.SS", currency: "CNY", account: "pingan" },
]), null);
check(maotai.ok, "茅台和 600519 是同一只: " + (maotai.message || maotai.kind));
const apple = L.validatePair("苹果", "AAPL", HOLDINGS, { name: "苹果", yahoo: "AAPL", ticker: "AAPL", currency: "USD", source: "tencent" });
check(apple.ok, "腾讯名称苹果和 AAPL 一致");
const wrong = L.validatePair("特斯拉", "AAPL", HOLDINGS, { name: "苹果", yahoo: "AAPL", ticker: "AAPL", currency: "USD", source: "tencent" });
check(!wrong.ok && /TSLA/.test(wrong.message) && /AAPL/.test(wrong.message), "特斯拉和 AAPL 拒绝预览: " + wrong.message);
const need = L.validatePair("一家没听说过的公司", "", HOLDINGS, null);
check(!need.ok && /请再填代码/.test(need.message), "未知中文名要求填代码");

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("ALL PASS");
