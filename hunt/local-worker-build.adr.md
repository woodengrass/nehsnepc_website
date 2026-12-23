# 在子目錄建置 Worker 並共用網站的 Sharp

Date: 2026-12-23
Source: agent

## Need
在 Next.js 專案中獨立建置並離線測試 Worker。

## Tried
- macOS、pnpm 10.15.1：在 `hunt/` 執行 `pnpm exec cf build` 時，工作目錄回到儲存庫根目錄，cf 1.3.0 嘗試設定 Next.js 與 vinext。
- Miniflare 5.20261217.1 自帶 Sharp 0.35.5，與網站的 0.35.6 同時載入時，macOS 回報兩份 libvips 重複定義 `GNotificationCenterDelegate`。

## Decision
明確指定 Vite 的根目錄，使用建置好的 Worker。透過 pnpm override 共用網站的 Sharp。

## Revisit when
Worker 拆成獨立套件，或 Miniflare 與網站的 Sharp 版本一致時。
