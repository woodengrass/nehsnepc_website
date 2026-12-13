# Keystatic 的本機 GitHub 模式需允許 loopback 開發來源

Date: 2026-12-13
Source: agent

## Need
一般開發模式也要能載入 Keystatic 的 GitHub 登入畫面。

## Tried
- Next.js 16.5.0、Keystatic 0.6.10：`pnpm dev` 時，Keystatic 將 `localhost` 換成 `127.0.0.1`。Next.js 阻擋該來源的 `/_next/hmr`，編輯器畫面在 30 秒內仍空白。
- 同一伺服器設定加入 `DEV_ALLOWED_ORIGINS=127.0.0.1` 後，WebSocket 連線及登入畫面皆正常；未設機密的 API 仍回傳 503。

## Decision
在 Next.js 開發來源清單固定允許 `127.0.0.1`，保留原本 Keystatic OAuth 行為。

## Revisit when
Next.js 預設允許 loopback 來源，或 Keystatic 不再切換到 loopback。
