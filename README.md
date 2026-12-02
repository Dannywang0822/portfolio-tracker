# 持仓跟踪（H5 / PWA）

在线面板：**https://dannywang0822.github.io/portfolio-tracker/**

仓库：**https://github.com/Dannywang0822/portfolio-tracker**

## 项目背景

这是一个个人持仓跟踪面板，用来盯关心的标的，并按持仓股数和成本价估算盈亏，而不是接券商账户。

持仓可按券商账户分组（如富途、平安证券、招商永隆、中信国际等），同一标的可在不同账户各记一行、不合并。支持美股、港股、A 股；港股与 A 股报价会按汇率折算成美元，与美股在同一套汇总里查看。

一开始是单页 HTML，后来做成手机友好的 H5，并加上 PWA（可「添加到主屏幕」）。现价由页面直接请求腾讯财经的免密钥接口（见下方「行情频率」）。GitHub Actions 仍约每 15 分钟把同一接口的快照写入 `data/quotes.json`，只在腾讯请求失败、或某个代码腾讯没有报价时作备用。

页面有轻量登录门禁，仅保存在本机浏览器，不构成真实服务端鉴权。GitHub Pages 上的本机账号是 **danny / 123**。

## 四套主题（北京时间自动切换）

生产只上线 4 套配色（Shopify 文章气质取样），其它预览配色不进页面。涨跌始终是**红涨绿跌**。

时钟、日历日、日出日落都用 **北京时间 `Asia/Shanghai`**。太阳高度用 NOAA 公式，坐标固定在北京（约 39.9042N, 116.4074E），不再读取浏览器定位。

每个北京日历日只有一套浅色和一套深色：

| 北京日 | 日出之后（浅色） | 日落之后（深色） |
|---|---|---|
| 单日（北京日期为奇数） | 01 秋季色调 | 12 大胆黑与金 |
| 双日（北京日期为偶数） | 03 节日而现代 | 02 鲜艳霓虹 |

- 日出那一刻起用浅色，日落那一刻起用深色；午夜后、日出前仍是**当天**的深色
- 顶栏切换按钮可在自动 / 强制夜间 / 强制日间之间循环（记在本机 `localStorage` 的 `dn-mode`）

测试时可以在地址后加查询参数（可组合）：

- `?force=day` 或 `?force=night`：固定白天或夜间，仍按北京日历的单双选配色
- `?now=2026-11-05T12:00:00+08:00`：把“现在”钉在某个时刻（建议带 `+08:00`，否则按 UTC 解析）
- `?theme=01`、`02`、`03` 或 `12`：强制某一套配色，并使用这套自己的明暗

线上页面：**https://dannywang0822.github.io/portfolio-tracker/**

## 手动新增持仓

登录后，顶栏点 **＋新增**（在「刷新」旁边），填写名称、Yahoo 代码、股数、成本、币种、账户即可。

- 币种自动对应市场：USD→美股、HKD→港股、CNY→A股（与现有市场筛选一致）
- 手动持仓只保存在本机浏览器 `localStorage`，不会写入 GitHub 仓库
- 仅手动条目可编辑 / 删除；内置持仓仍由仓库维护
- **行情来源**：页面批量请求腾讯财经 `https://qt.gtimg.cn/q=<codes>&fmt=json`。持仓里仍保存原来的代码（`PDD`、`0700.HK`、`300629.SZ`、`600519.SS`），请求前再换成腾讯代码。浏览器读不到你的 localStorage，所以**新代码默认不在备用快照列表里**，但只要腾讯认这个代码，页面自己就能报价
- 腾讯没有的代码会改读 `data/quotes.json`，手动刷新时再试 Yahoo。若仍无现价，展开该卡片点 **「加入定时行情」**（会打开 GitHub Issue，标题形如 `watchlist: AAPL`），合并进 `extra-symbols.json` 后，备用快照约 15 分钟内开始带上它
- 也可以直接把代码发给看板管理员，代为写入 `data/extra-symbols.json`
- **SPCX（SpaceX）**：定时行情键就是 Yahoo `SPCX`（Nasdaq，报价币种 USD）。chart 接口对 `SPACE` 和 `SPACEX` 返回 404，不能拿来替代。中信国际这行用 `SPCX`，和券商代码一致，卡片会正常出报价。
- **SPY**：标准 Yahoo 键 `SPY`（NYSE Arca 的 SPDR S&P 500 ETF，报价币种 USD）。

## 在线地址

- **网页（GitHub Pages）**：https://dannywang0822.github.io/portfolio-tracker/
- **源码仓库**：https://github.com/Dannywang0822/portfolio-tracker

行情更新后，打开页面即可看到报价。开市时页面大约每 3 秒自己拉一次，不必手刷。

## 行情频率

接口没有密钥，也没有腾讯公布的 SLA。下面把「源本身多久出一笔新快照」和「这个页面多久去拉一次」分开。

页面用的地址（浏览器可直连，响应头含 `Access-Control-Allow-Origin: *`，正文是 GBK 的 JSON）：

```text
https://qt.gtimg.cn/q=sz300629,r_hk01519,usPDD,fxUSDHKD&fmt=json
```

| 市场 | 腾讯代码 | 源的刷新 / 延迟 | 依据 |
|---|---|---|---|
| A 股、沪深 ETF | `sh` / `sz` + 6 位 | 交易时段大约每 **3 秒** 一笔 Level-1 快照。这个 HTTP 接口是拉取最新快照（`Cache-Control: max-age=0`），不是推送 | 沪深 Level-1 快照周期为 3 秒；公开说明把该接口称作秒级、约 3 秒粒度（[Cavno，2026-07-27](https://www.cavno.org/investing/research/stock-data-sources/)、[股票查询技能，2026-05-11](https://skillhub.360.com/skills/tjefferson/stock-price-query)） |
| 港股 | `r_hk` + 5 位（本页使用） | 2026-12-02 港股下午盘实测，`r_hk00700` 的时间戳距北京时间 **1–3 秒**，价格与无前缀系列不同 | 同一次请求里的无前缀 `hk00700` 滞后约 **15 分 6 秒–15 分 12 秒**。这与港交所基础行情「对外展示至少延迟 15 分钟」的说法一致（[Cavno 2026-07-27 实测滞后 15 分 03 秒](https://www.cavno.org/investing/research/stock-data-sources/)、[jetz，2023](https://www.cnblogs.com/jetz/p/17367498.html)） |
| 美股 | `us` + 代码 | **没有**一份腾讯官方延迟说明。二手资料有的写免费美股约 15 分钟；2026-07-10 常规交易时段对照 Nasdaq 公开报价，`qt.gtimg.cn` 的 `us` 快照滞后约 **0–40 秒**，不是 15 分钟 | [盘中交叉验证，2026-07-10](https://github.com/chenyanchong321/us-stock-notes/blob/main/%E7%9B%98%E4%B8%AD%E8%A1%8C%E6%83%85%E6%BA%90%E5%AE%9E%E6%B5%8B%E7%BB%93%E8%AE%BA.md)。2026-12-02 15:24（北京，美股已收）本仓库抽样：`usPDD` / `usTSLA` / `usSPY` / `usSPCX` 的时间戳停在美东 `2026-12-01 16:00:01`，`usNVO` / `usCAG` 为 `16:04:44`，只能说明休市后字段 3 是常规收盘价 |
| 汇率 | `fxUSDHKD`、`fxUSDCNY` | 同一接口，字段 3 为价格、字段 5 为时间。2026-12-02 15:23 时间戳仍在走 | 现价够把港股、A 股折成美元。腾讯没有单独的 `USDHKD=X` 这种 Yahoo 键 |

字段（`~` 或 `fmt=json` 数组，下标从 0 起）：现价 `3`，昨收 `4`，行情时间 `30`，涨跌幅% `32`。返回里没有单独的序号字段，时间戳就是快照标记。A 股时间是 `YYYYMMDDHHMMSS`（北京时间，收盘后仍会往前走，所以它是快照生成时间，不是最后一笔成交时间）。港股是 `YYYY/MM/DD HH:MM:SS`（香港时间）。美股是 `YYYY-MM-DD HH:MM:SS`（美东时间）。

页面自己的轮询（`tencent-quotes.js` 的 `POLL_OPEN_MS` / `POLL_CLOSED_MS`）：

- 任一市场处于常规交易或盘前：每 **3 秒**
- 三市都不是常规交易、也不是盘前（含午休、收盘、周末）：每 **60 秒**

原先的 15 分钟是 `index.html` 里的 `REFRESH_MS = 15 * 60 * 1000`，和 Actions 的 `*/15 * * * *` 对齐，不是 Yahoo 或腾讯的刷新周期。Actions 现在仍每 15 分钟跑 `scripts/fetch_quotes.py`，但只更新备用的 `data/quotes.json`。

当前持仓里的 A 股、沪深 ETF、港股、美股（含 `SPCX`）以及两对汇率，这次抽样都能从该接口拿到价格。备用的 Yahoo 路径只留给腾讯没有的代码。

## 本地预览

页面在浏览器里直接请求腾讯财经，不依赖本机代理：

```bash
python3 serve.py
```

浏览器打开 `http://127.0.0.1:8765/`（不要用 `file://`）。

## 手动刷新行情文件

```bash
python3 scripts/fetch_quotes.py
```

会用腾讯财经更新 `data/quotes.json`。线上由工作流 `.github/workflows/update-quotes.yml` 定时跑同样的脚本，作为备用快照。

## 日盈亏（T0·三市收盘后）

**T0 定义**：美股常规交易时段收盘日（美东 16:00 后）。此时 A 股、港股对应日历交易日早已收盘，三市均结束，记为一笔官方日终市值。

- GitHub Actions（`.github/workflows/daily-pnl.yml`）工作日 **UTC 22:00 ≈ 上海 06:00** 拉行情并写入 `data/daily-pnl.json`
- 页面汇总区展示「日盈亏」三币种（USD/HKD/CNY），红涨绿跌
- 有连续两日 T0 快照时：日盈亏 = 当日 T0 总市值 − 上一 T0 总市值
- 仅有一日快照时：显示相对该 T0（或昨收估算）的市值变化，并标明引导/估算

手动生成快照：

```bash
python3 scripts/fetch_quotes.py
python3 scripts/snapshot_daily_pnl.py
```

## 腾讯云开发（CloudBase）部署 · 国内云端登录/同步

- 环境：`english-little-steps-d0a2b84764b`（ap-shanghai），配置见 `cloudbase-config.js`（只含公开 envId，无密钥）。
- SDK：已本地化为 `vendor/cloudbase.full.js`（来自 static.cloudbase.net），仅在云模式下按需加载。
- **云模式检测**：`location.hostname` 以 `tcloudbaseapp.com` 结尾时启用；也可用 `?cloud=tcb` 强制开启（存于 localStorage `portfolio-cloud-mode`，`?cloud=off` 关闭）。
  GitHub Pages 等其他域名保持原本机门禁（danny / 123），行为不变。
- 登录：用户名 + 密码（控制台需开启「用户名密码登录」）。注册需邮箱验证码（需开启邮箱登录）；也可在 控制台 → 身份认证 → 用户管理 直接新建用户。
  云开发密码至少 8 位，且同时含字母和数字。
- 数据：集合 **`portfolio_holdings`**，每个用户一个文档，`_id = 用户 uid`，字段 `{ holdings: [...], updatedAt }`。
  localStorage 仍是主数据/离线缓存：登录时拉取云端（云端为空则用本机数据初始化），每次增删改后整表推送，并用 `watch` 实时接收其他设备的修改。

### 安全规则（推荐，在 控制台 → 文档型数据库 → portfolio_holdings → 权限设置 → 自定义安全规则）

```json
{
  "read": "doc._openid == auth.openid || doc._id == auth.uid",
  "write": "doc._openid == auth.openid || doc._id == auth.uid"
}
```

即仅文档所有者可读写（Web SDK 写入时会自动带 `_openid` = 当前用户）。简单起见也可选预设「仅创建者可读写」。

### 发布到静态网站托管

- 控制台上传：云开发控制台 → 静态网站托管 → 文件管理 → 上传 `portfolio-tracker-cloudbase.zip` 解压后的全部文件到根目录。
- CLI：`npm i -g @cloudbase/cli`，`tcb login --apiKeyId <SecretId> --apiKey <SecretKey>`（或浏览器扫码 `tcb login`），
  然后 `tcb hosting deploy ./ -e english-little-steps-d0a2b84764b`。
- 访问：`https://english-little-steps-d0a2b84764b-1408940790.tcloudbaseapp.com/`
