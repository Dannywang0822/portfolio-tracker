#!/usr/bin/env node
"use strict";

const assert = require("assert");
const tq = require("../tencent-quotes.js");

const cases = [
  ["PDD", "USD", "usPDD"],
  ["COIN", "USD", "usCOIN"],
  ["NVO", "USD", "usNVO"],
  ["CAG", "USD", "usCAG"],
  ["TSLA", "USD", "usTSLA"],
  ["SPCX", "USD", "usSPCX"],
  ["SPY", "USD", "usSPY"],
  ["0700.HK", "HKD", "r_hk00700"],
  ["0981.HK", "HKD", "r_hk00981"],
  ["1519.HK", "HKD", "r_hk01519"],
  ["9992.HK", "HKD", "r_hk09992"],
  ["1119.HK", "HKD", "r_hk01119"],
  ["700", "HKD", "r_hk00700"],
  ["000009.SZ", "CNY", "sz000009"],
  ["002501.SZ", "CNY", "sz002501"],
  ["002828.SZ", "CNY", "sz002828"],
  ["161033.SZ", "CNY", "sz161033"],
  ["300405.SZ", "CNY", "sz300405"],
  ["300629.SZ", "CNY", "sz300629"],
  ["510150.SS", "CNY", "sh510150"],
  ["513500.SS", "CNY", "sh513500"],
  ["515000.SS", "CNY", "sh515000"],
  ["515030.SS", "CNY", "sh515030"],
  ["515710.SS", "CNY", "sh515710"],
  ["600519.SS", "CNY", "sh600519"],
  ["601012.SS", "CNY", "sh601012"],
  ["USDHKD=X", null, "fxUSDHKD"],
  ["USDCNY=X", null, "fxUSDCNY"],
];

for (const [raw, ccy, expect] of cases) {
  assert.strictEqual(tq.tencentCode(raw, ccy), expect, raw);
}

assert.strictEqual(tq.tencentCode("0700.HK", "HKD").startsWith("hk"), false);
assert.ok(tq.tencentCode("0700.HK", "HKD").startsWith("r_hk"));
assert.strictEqual(tq.tencentCode("EURUSD=X", null), null);

function row(fields) {
  const a = [];
  Object.keys(fields).forEach((k) => {
    a[Number(k)] = fields[k];
  });
  return a;
}

const aShare = tq.parseEquity(row({
  1: "新劲刚",
  3: "16.01",
  4: "15.69",
  30: "20261202152345",
  32: "2.04",
  80: "CNY",
}));
assert.strictEqual(aShare.price, 16.01);
assert.strictEqual(aShare.previousClose, 15.69);
assert.strictEqual(aShare.changePct, 2.04);
assert.strictEqual(aShare.currency, "CNY");
assert.strictEqual(aShare.quoteTime, "20261202152345");

const hk = tq.parseEquity(row({
  1: "腾讯控股",
  3: "342.800",
  4: "350.000",
  30: "2026/12/02 15:24:06",
  32: "-2.06",
  75: "HKD",
}));
assert.strictEqual(hk.price, 342.8);
assert.strictEqual(hk.changePct, -2.06);
assert.strictEqual(hk.currency, "HKD");

const us = tq.parseEquity(row({
  1: "拼多多",
  3: "88.70",
  4: "88.16",
  30: "2026-12-01 16:00:01",
  32: "0.61",
  35: "USD",
}));
assert.strictEqual(us.price, 88.7);
assert.strictEqual(us.previousClose, 88.16);
assert.strictEqual(us.currency, "USD");

const computed = tq.parseEquity(row({ 1: "X", 3: "10", 4: "8", 32: "" }));
assert.ok(Math.abs(computed.changePct - 25) < 1e-9);

assert.strictEqual(tq.parseEquity(["1"]), null);
assert.strictEqual(tq.parseEquity(row({ 1: "", 3: "0", 4: "1" })), null);

const fx = tq.parseFx(row({ 1: "美元港币", 3: "7.8364", 4: "0", 5: "20261202152347" }));
assert.strictEqual(fx.price, 7.8364);
assert.strictEqual(fx.quoteTime, "20261202152347");
assert.strictEqual(tq.parseFx(row({ 3: "0", 4: "0" })), null);

const url = tq.quoteUrl(["sz300629", "r_hk00700", "usPDD", "fxUSDHKD"]);
assert.ok(url.startsWith("https://qt.gtimg.cn/q="));
assert.ok(url.endsWith("&fmt=json"));
assert.ok(url.includes("r_hk00700"));
assert.ok(!/(^|[,=/])hk00700([,=&]|$)/.test(url));

assert.strictEqual(tq.POLL_OPEN_MS, 3000);
assert.strictEqual(tq.POLL_CLOSED_MS, 60000);

console.log("tencent-quotes: PASS");
