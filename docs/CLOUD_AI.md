# 云端 AI 和账号额度（2026-11-29 上线）

老大要求：AI 接口放到 Cloudflare，做法和 学会儿吧 (GGSDDUP) 一样。用 Apple（iCloud）登录，没开会员的账号送一份免费 AI 试用额度（默认 US$1）。不登录、额度用完，App 其他功能照样随便用。

## 用户看到什么

- 「我」页面的「账号和 AI 额度」卡片：没登录时显示「通过 Apple 登录」；登录后**只显示进度条和剩余百分比，不显示金额**（老大 11-29 定），下面是「退出登录」。
- 共用账号额度的功能有 Boomi 聊天（`/api/ai/chat`）、当天 AI 推荐（`/api/recommendations/day`）和酒店／餐厅实时搜索（`/api/decisions/search`）。没登录或额度用完时，聊天里 Boomi 直接说原因，推荐面板显示原因并照样给本地推荐。行程、地图、清单、记账、AI 模板导入都不需要账号。
- Apple 登录要用 iPhone App 的原生桥（`webkit.messageHandlers.account`，由 `ios/App/App/AppDelegate.swift` 的 `AppleSignIn` 提供，回调 `window.xbCloud.apple`）。网页版没有这个桥，卡片会说明「要在 iPhone App 里用」。
- 本地开发（localhost）AI 仍然走本地 `npm run server`，不走云端。

## Worker：`cloud/`

- 名字 `boomvoy-ai`，地址 `https://boomvoy-ai.pawnote-app.workers.dev`，Cloudflare 账号 baricy827（和 GGSDDUP 同一个）。
- `src/index.js` 负责路由：`POST /auth/apple`（验证 Apple identity token，audience `com.baricy.boomvoy`）、`GET /me`、三个付费接口、`/admin`。请求校验和发给 OpenAI 的内容直接复用 `server/decision-server.mjs`，和本地服务器完全一致。
- `src/ledger.js` 是 Durable Object（SQLite）账本，用微美元整数记账。它记三样东西：每个用户的额度和已用额度，本月总花费，以及设置（`userLimit`、`monthlyCap`、`tier`）。用户表有 `plan` 列，以后开会员把它设成 `member`，这样就不受个人额度限制，但仍受每月总上限约束。
- `src/pricing.js`：每个模型的单价，不在表里的模型不让调用。按 OpenAI 返回的 `usage` 算实际花费。
- 失败码：401 = 没登录（`signed-out`）；402 = `used-up`（个人额度用完）、`paused`（本月总上限到了）、`disabled`（后台停用）。消息分中英文，看 `Accept-Language`。
- 模型档位（老大 11-29：「本身也不需要太高的模型」）：后台切「省钱」（`MODEL_LOW`，gpt-4o-mini，默认）或「正常」（`MODEL_NORMAL`，gpt-4.1-mini）。

## 实时地点搜索

iPhone 和发布的网页使用内置的 Worker 地址。本机开发通过 Vite 代理访问 Node 服务。同步地址单独保存在个人设置中。

管理员在 `cloud/` 下运行 `npx wrangler secret put GOOGLE_PLACES_API_KEY`，在交互提示中输入已启用 Places API (New) 的服务器密钥。成功搜索一次按 BOOMVOY 的固定额度 US$0.035 记账（含零条匹配）。账本先预留额度，并发请求共用个人余额和月度限额。Google 请求失败释放预留，缺密钥返回 503，App 仍可使用收藏和本地目录。账本金额是应用设定的费用，Google 账单按实际字段计价。

## 后台

`https://boomvoy-ai.pawnote-app.workers.dev/admin`，密码就是 `ADMIN_TOKEN`，本机存在 `~/.config/boomvoy/admin-token`（不进 git，不进 iCloud）。后台能做这些事：
- 看本月花费和每月上限；
- 改新用户默认额度；
- 切换模型档位；
- 对单个用户改额度、清零、写备注、停用；
- 「自检」：用服务器的 OpenAI 密钥发一个很小的请求，不算在任何人的额度里。

## Secrets

`wrangler secret put …`，值不要打印、不要提交：
- `OPENAI_API_KEY`：老大自己放（11-29 换过一次新密钥，自检通过）。
- `SESSION_SECRET`：沿用，换掉会让所有人重新登录。
- `ADMIN_TOKEN`：后台密码。
- `OWNER_EMAIL`：旧版「只有老大能用」留下的，新代码不用了，可以删。

## 部署和本地测试

```bash
cd cloud && npx wrangler deploy
```

本地测试用 `cloud/.dev.vars`（已被 gitignore）：设 `DEV_LOGIN=1`（开放 `POST /auth/dev {"id":"a"}` 随便登录）、`OPENAI_BASE` 指向一个假的 OpenAI 服务、`DEFAULT_USER_LIMIT=0.001`，然后 `npx wrangler dev`。线上不要设 `DEV_LOGIN`。

## App 端代码

| 文件 | 作用 |
| --- | --- |
| `src/cloudAi.ts` | 地址、会话（localStorage `boomvoy-ai-session`）、`signInWithApple`、`cloudStatus`、`aiFetch`、`CloudAiError` |
| `src/AccountCard.tsx` | 「我」页面的账号和额度卡片 |
| `src/llm.ts`、`src/suggestions.ts` | 原来的 `fetch` 换成 `aiFetch` |
| `src/GuideCat.tsx`、`src/DaySuggest.tsx` | 把 `CloudAiError` 的原因直接显示给用户 |

## 以后

- 付费会员：App Store 内购验证后把 `plan` 设成 `member`。
- 网页版用 Apple 登录：需要先在 Apple 开发者后台配置 Services ID 和网站域名。
