#!/usr/bin/env node
"use strict";

const VC = require("../voice-command.js");
const assert = require("assert");

const HOLDINGS = [
  { id: "pdd", name: "拼多多", ticker: "PDD", yahoo: "PDD", shares: 1671, avgCost: 71.868, currency: "USD", account: "futu" },
  { id: "tencent", name: "腾讯控股", ticker: "0700.HK", yahoo: "0700.HK", shares: 100, avgCost: 611.7, currency: "HKD", account: "futu" },
  { id: "smic", name: "中芯国际", ticker: "0981.HK", yahoo: "0981.HK", shares: 5000, avgCost: 109.4, currency: "HKD", account: "futu" },
  { id: "jt", name: "极兔速递", ticker: "1519.HK", yahoo: "1519.HK", shares: 57400, avgCost: 10.821, currency: "HKD", account: "futu" },
  { id: "popmart", name: "泡泡玛特", ticker: "9992.HK", yahoo: "9992.HK", shares: 2400, avgCost: 154.5, currency: "HKD", account: "futu" },
  { id: "coinbase", name: "Coinbase", ticker: "COIN", yahoo: "COIN", shares: 800, avgCost: 244.47, currency: "USD", account: "winglung" },
  { id: "novo", name: "Novo Nordisk", ticker: "NVO", yahoo: "NVO", shares: 5000, avgCost: 38.83, currency: "USD", account: "winglung" },
  { id: "pdd-winglung", name: "拼多多", ticker: "PDD", yahoo: "PDD", shares: 2000, avgCost: 81.58, currency: "USD", account: "winglung" },
  { id: "novo-citic", name: "Novo Nordisk", ticker: "NVO", yahoo: "NVO", shares: 5000, avgCost: 47.7797, currency: "USD", account: "citic" },
  { id: "tsla-citic", name: "Tesla", ticker: "TSLA", yahoo: "TSLA", shares: 1089, avgCost: 322.08, currency: "USD", account: "citic" },
  { id: "xinjingang", name: "新劲刚", ticker: "300629.SZ", yahoo: "300629.SZ", shares: 29100, avgCost: 31.3016, currency: "CNY", account: "pingan" },
  { id: "xinjingang-winglung", name: "新劲刚", ticker: "300629.SZ", yahoo: "300629.SZ", shares: 92800, avgCost: 27.96, currency: "CNY", account: "winglung" },
  { id: "moutai", name: "贵州茅台", ticker: "600519.SS", yahoo: "600519.SS", shares: 800, avgCost: 1618.4172, currency: "CNY", account: "pingan" },
];

let failed = 0;
function check(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error("FAIL", msg);
  } else {
    console.log("ok", msg);
  }
}
function parse(text) {
  return VC.parseVoiceCommand(text, HOLDINGS);
}
function one(text) {
  const r = parse(text);
  assert.strictEqual(r.ok, true, text + " => " + (r.message || "") + " / " + (r.hint || ""));
  assert.strictEqual(r.changes.length, 1, text);
  return r.changes[0];
}

check(VC.parseSpokenNumber("一百") === 100, "一百=100");
check(VC.parseSpokenNumber("两千") === 2000, "两千=2000");
check(VC.parseSpokenNumber("一万") === 10000, "一万=10000");
check(VC.parseSpokenNumber("一千六百") === 1600, "一千六百=1600");
check(VC.parseSpokenNumber("四百一十") === 410, "四百一十=410");
check(VC.parseSpokenNumber("一百零五") === 105, "一百零五=105");
check(VC.parseSpokenNumber("十五") === 15, "十五=15");
check(VC.parseSpokenNumber("两千五百") === 2500, "两千五百=2500");
check(VC.parseSpokenNumber("一点五") === 1.5, "一点五=1.5");
check(VC.parseSpokenNumber("1,671") === 1671, "1,671");

const tsla = one("中信 TSLA 加仓 100 股 成本 410");
check(tsla.action === "买入" && tsla.id === "tsla-citic", "TSLA 加仓命中中信");
check(tsla.sharesBefore === 1089 && tsla.sharesAfter === 1189, "TSLA 股数 1089 -> 1189");
const expectAvg = VC.weightedAvg(1089, 322.08, 100, 410);
check(Math.abs(tsla.avgCostAfter - expectAvg) < 1e-6, "TSLA 加权成本 " + tsla.avgCostAfter);
check(tsla.avgCostBefore === 322.08 && tsla.price === 410, "TSLA 成本前与成交价");
check(tsla.payload.shares === 1189 && tsla.payload.account === "citic", "TSLA payload");

const tslaCn = one("中信 特斯拉 加仓 一百股 成本 四百一十");
check(tslaCn.sharesAfter === 1189 && Math.abs(tslaCn.avgCostAfter - expectAvg) < 1e-6, "中文数字特斯拉");

const amb = parse("买入 PDD 200股 价格 120");
check(!amb.ok && /多个账户/.test(amb.message) && /富途/.test(amb.hint) && /招商永隆/.test(amb.hint), "PDD 买入要求账户: " + amb.hint);

const halfAmb = parse("卖掉一半 PDD");
check(!halfAmb.ok && /多个账户/.test(halfAmb.message), "一半 PDD 要求账户");

const half = one("富途 卖掉一半 PDD");
check(half.action === "卖出" && half.id === "pdd", "富途一半 PDD");
check(half.sharesBefore === 1671 && half.sharesAfter === 835.5 && half.avgCostAfter === 71.868, "1671 -> 835.5 成本不变");

const smic = one("卖出 0981 1000股");
check(smic.id === "smic" && smic.sharesBefore === 5000 && smic.sharesAfter === 4000 && smic.avgCostAfter === 109.4, "卖出 0981");
check(one("卖出 0981.HK 1000股").id === "smic", "0981.HK");
check(one("卖出 981 1000股").id === "smic", "981");

const pop = one("减仓 泡泡玛特 500");
check(pop.id === "popmart" && pop.sharesAfter === 1900 && pop.avgCostAfter === 154.5 && pop.price == null, "减仓泡泡玛特");

const coin = one("清仓 COIN");
check(coin.action === "清仓" && coin.sharesBefore === 800 && coin.sharesAfter === 0 && coin.avgCostAfter === 244.47, "清仓 COIN");

const third = one("卖掉三分之一 泡泡玛特");
check(third.quantity === 800 && third.sharesAfter === 1600, "三分之一");
const pct = one("卖出 中芯 百分之二十");
check(pct.id === "smic" && pct.quantity === 1000 && pct.sharesAfter === 4000, "百分之二十");

const jt = one("富途 极兔 减仓 两千");
check(jt.id === "jt" && jt.quantity === 2000 && jt.sharesAfter === 55400 && jt.avgCostAfter === 10.821, "极兔两千");
check(one("腾讯 卖出 10股").id === "tencent", "腾讯名称");

const moutai = one("平安 茅台 加仓 一万股 成本 一千六百");
check(moutai.id === "moutai" && moutai.quantity === 10000 && moutai.sharesAfter === 10800, "茅台一万股");
check(Math.abs(moutai.avgCostAfter - VC.weightedAvg(800, 1618.4172, 10000, 1600)) < 1e-6, "茅台加权成本");

const created = one("新增 招商永隆 AAPL 100股 成本 230 美元");
check(created.action === "新增" && created.account === "winglung" && created.yahoo === "AAPL", "新增 AAPL");
check(created.currency === "USD" && created.sharesBefore === 0 && created.sharesAfter === 100 && created.avgCostAfter === 230, "新增股数成本币种");
check(created.payload.id == null && created.payload.market === "us", "新增 payload");

const aShare = one("新增 富途 300001 100股 成本 10");
check(aShare.currency === "CNY" && aShare.yahoo === "300001.SZ", "6位代码推断 CNY");
const hkNew = one("新增 平安 1810 200股 成本 12");
check(hkNew.currency === "HKD" && hkNew.yahoo === "1810.HK", "4位代码推断 HKD");

const badCcy = parse("新增 平安 600519 100股 成本 10 美元");
check(!badCcy.ok && /人民币/.test(badCcy.message), "A股不能用美元: " + badCcy.message);

const dup = parse("新增 富途 PDD 1股 成本 1 美元");
check(!dup.ok && /加仓/.test(dup.hint), "已有持仓不要新增");

const missPrice = parse("中信 TSLA 加仓 100股");
check(!missPrice.ok && /价格/.test(missPrice.message) && /成本/.test(missPrice.hint), "买入缺价格");

const unknown = parse("买入 XYZ 10股 成本 1");
check(!unknown.ok && /账户/.test(unknown.message + unknown.hint), "新代码缺账户: " + unknown.message);
const opened = one("中信 苹果 AAPL 加仓 100股 成本 230");
check(opened.op === "create" && opened.action === "买入" && opened.account === "citic", "买入新股票会建仓");
check(opened.name === "苹果" && opened.yahoo === "AAPL" && opened.currency === "USD", "新股票名称代码币种");
check(opened.sharesBefore === 0 && opened.sharesAfter === 100 && opened.avgCostAfter === 230, "新股票按成交股数和成本入池");
const otherAcct = one("平安 PDD 加仓 10股 成本 90");
check(otherAcct.op === "create" && otherAcct.account === "pingan" && otherAcct.name === "拼多多" && otherAcct.sharesAfter === 10, "别的账户已有的代码在本账户是新行");
const noSellNew = parse("平安 PDD 卖出 10股");
check(!noSellNew.ok && /没有/.test(noSellNew.message), "没有持仓不能卖: " + noSellNew.message);
const badNewCcy = parse("平安 600000 加仓 10股 成本 10 美元");
check(!badNewCcy.ok && /人民币/.test(badNewCcy.message), "新股票也要币种对市场");

const hand = parse("卖出 0981 10手");
check(!hand.ok && /手/.test(hand.message) && /股/.test(hand.hint), "手要改成股");

const xj = parse("减仓 300629 100");
check(!xj.ok && /平安/.test(xj.hint) && /招商永隆/.test(xj.hint), "300629 两个账户");
check(one("平安 新劲刚 减仓 100").id === "xinjingang", "平安新劲刚");
check(one("永隆 300629.SZ 减仓 100").id === "xinjingang-winglung", "永隆 300629");

const nvo = parse("卖出 NVO 100股");
check(!nvo.ok && /招商永隆/.test(nvo.hint) && /中信/.test(nvo.hint), "NVO 两个账户");
check(one("citic NVO 卖出 100股").id === "novo-citic", "citic 别名");
check(one("winglung 清仓 COIN").id === "coinbase", "winglung 别名");
check(one("futu 减仓 泡泡玛特 500").id === "popmart", "futu 别名");
check(one("pingan 茅台 卖出 10股").sharesAfter === 790, "pingan 别名");

const multi = parse("清仓 COIN，卖出 0981 1000股");
check(multi.ok && multi.changes.length === 2, "逗号两句");
check(multi.changes[0].id === "coinbase" && multi.changes[0].sharesAfter === 0, "第一句清仓");
check(multi.changes[1].id === "smic" && multi.changes[1].sharesAfter === 4000, "第二句卖出");

const semi = parse("清仓 COIN；减仓 泡泡玛特 500");
check(semi.ok && semi.changes.length === 2 && semi.changes[1].id === "popmart", "分号两句");

const tooMany = parse("卖出 0981 9000股");
check(!tooMany.ok && /股数不足/.test(tooMany.message), "卖超");

const noAcct = parse("新增 AAPL 100股 成本 230 美元");
check(!noAcct.ok && /账户/.test(noAcct.message), "新增缺账户");

check(VC.EXAMPLES.every((ex) => parse(ex).ok), "示例短语都能解析");

const pure = { id: "tsla-citic", shares: 1089, avgCost: 322.08, custom: false, override: false, currency: "USD", account: "citic", yahoo: "TSLA", name: "Tesla" };
const afterBuy = Object.assign({}, pure, { shares: 1189, avgCost: 329, custom: true });
check(VC.planUndo(pure, afterBuy, "买入").kind === "drop-override", "撤销内置加仓=去掉覆盖");
const custom = Object.assign({}, pure, { custom: true, override: true, shares: 500 });
check(VC.planUndo(custom, afterBuy, "买入").kind === "restore", "撤销已有覆盖=还原快照");
check(VC.planUndo(custom, afterBuy, "买入").holding.shares === 500, "还原股数");
check(VC.planUndo(null, { id: "custom-1", shares: 100 }, "新增").kind === "delete-custom", "撤销新增=删除");
check(VC.planUndo(pure, null, "删除").kind === "undelete", "撤销删除内置=去掉墓碑");
check(VC.planUndo(custom, null, "删除").kind === "restore", "撤销删除手动行=写回");

const t1 = VC.makeTxn({
  id: "a", at: "2026-12-02T07:00:00Z", action: "买入", account: "citic", accountLabel: "中信国际",
  ticker: "TSLA", name: "Tesla", yahoo: "TSLA", shares: 100, price: 410, currency: "USD",
  sharesBefore: 1089, sharesAfter: 1189, avgCostBefore: 322.08, avgCostAfter: 329.47,
  inputText: "中信 TSLA 加仓 100股 成本 410", holdingId: "tsla-citic", undo: { kind: "drop-override", holdingId: "tsla-citic" },
});
const t2 = VC.makeTxn({
  id: "b", at: "2026-12-02T08:00:00Z", action: "卖出", account: "futu", accountLabel: "富途",
  ticker: "0981.HK", name: "中芯国际", yahoo: "0981.HK", shares: 1000, price: null, currency: "HKD",
  sharesBefore: 5000, sharesAfter: 4000, avgCostBefore: 109.4, avgCostAfter: 109.4,
  inputText: "卖出 0981 1000股", holdingId: "smic", undo: { kind: "drop-override", holdingId: "smic" },
});
check(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(t1.atShanghai), "上海时间 " + t1.atShanghai);
let log = VC.appendTxn([], t1);
log = VC.appendTxn(log, t2);
const newest = VC.filterTxns(log, {});
check(newest[0].id === "b" && newest[1].id === "a", "明细最新在前");
check(VC.filterTxns(log, { account: "citic" }).length === 1, "按账户筛选");
check(VC.filterTxns(log, { q: "0981" })[0].id === "b", "按代码筛选");
check(VC.filterTxns(log, { q: "泡泡" }).length === 0, "筛选无结果");
check(VC.latestTxn(log).id === "b", "最近一笔");
log = VC.markUndone(log, "b");
check(log.find((t) => t.id === "b").undone === true && log.find((t) => t.id === "a").undone === false, "只标记最近一笔撤销");
const many = [];
for (let i = 0; i < 205; i++) many.push({ id: "n" + i });
check(VC.appendTxn(many.slice(0, 200), { id: "last" }).length === 200, "明细最多 200 条");
check(VC.appendTxn(many.slice(0, 200), { id: "last" })[199].id === "last", "超出时丢掉最旧");

const stamped = VC.shanghaiStamp(new Date("2026-12-02T07:30:00Z"));
check(stamped === "2026-12-02 15:30:00", "UTC 07:30 = 上海 15:30，得到 " + stamped);

const page = require("fs").readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8");
check(/const TXN_KEY = "pt-trade-log"/.test(page), "明细 key 不叫 portfolio，避免被当成持仓捡回");
check(/h\.atShanghai \|\| h\.undo/.test(page), "恢复逻辑会跳过交易记录");
check(/function scrubIdFromBackups/.test(page), "撤销内置覆盖时清掉备份，避免立刻被恢复");
check(!page.includes('id="tradeBtn"') && !page.includes('id="tradeModal"'), "口令和填表不是两个入口");
check(!page.includes('id="addHoldingBtn"'), "没有单独的＋新增按钮");
check(page.includes(">新增交易<"), "入口文案是新增交易");
const panel = page.slice(page.indexOf('id="vcModal"'), page.indexOf('id="txnModal"'));
check(panel.includes('id="vcInput"') && panel.includes('id="trSide"') && panel.includes('id="vcPreview"'), "口令、填表、预览在同一个面板");
check(panel.includes('id="vcConfirm"'), "同一个确认按钮");

const buyCmd = VC.buildTradeCommand({ accountLabel: "中信", ticker: "TSLA", side: "buy", shares: 100, price: 410 });
check(buyCmd === "中信 TSLA 加仓 100股 成本 410", "交易表单买入口令 " + buyCmd);
const buyParsed = VC.parseVoiceCommand(buyCmd, HOLDINGS);
check(buyParsed.ok && buyParsed.changes[0].id === "tsla-citic" && buyParsed.changes[0].sharesAfter === 1189, "买入口令走解析");

const sellCmd = VC.buildTradeCommand({ accountLabel: "富途", ticker: "0981", side: "sell", shares: 1000 });
check(sellCmd === "富途 卖出 0981 1000股", "交易表单卖出口令");
const sellParsed = VC.parseVoiceCommand(sellCmd, HOLDINGS);
check(sellParsed.ok && sellParsed.changes[0].sharesAfter === 4000 && sellParsed.changes[0].avgCostAfter === 109.4, "卖出口令走解析");

const clearCmd = VC.buildTradeCommand({ ticker: "COIN", side: "clear" });
check(clearCmd === "清仓 COIN" && VC.parseVoiceCommand(clearCmd, HOLDINGS).ok, "清仓口令走解析");

const halfCmd = VC.buildTradeCommand({ accountLabel: "富途", ticker: "PDD", side: "sell", fraction: "一半" });
check(halfCmd === "富途 卖掉一半 PDD", "比例口令 " + halfCmd);
check(VC.parseVoiceCommand(halfCmd, HOLDINGS).changes[0].sharesAfter === 835.5, "一半走解析");

const noPrice = VC.buildTradeCommand({ accountLabel: "中信", ticker: "TSLA", side: "buy", shares: 100 });
const noPriceParsed = VC.parseVoiceCommand(noPrice, HOLDINGS);
check(!noPriceParsed.ok && /成本|价格/.test(noPriceParsed.hint || noPriceParsed.message), "缺价格用解析提示");

const ambCmd = VC.buildTradeCommand({ ticker: "PDD", side: "buy", shares: 200, price: 120 });
const ambParsed = VC.parseVoiceCommand(ambCmd, HOLDINGS);
check(!ambParsed.ok && /账户/.test(ambParsed.hint || ""), "缺账户用解析提示 " + ambParsed.hint);

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("ALL PASS");
