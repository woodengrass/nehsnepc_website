# ESLint 透過 TypeScript 6 編譯器 API 執行

Date: 2026-11-29
Source: agent

## Need
使用 Next.js 官方 ESLint 設定，並保留既有的 TypeScript 7 正式建置。

## Tried
- Next.js 16.4.5 的 `eslint-config-next` 載入 typescript-eslint 8.74.0 時，直接拒絕 TypeScript 7.0.2。
- pnpm 10.15.1 的 peer override 只更改版本要求，實際載入的仍是專案的 TypeScript 7.0.2。

## Decision
用 `.pnpmfile.cjs` 將 lint 套件的 TypeScript peer 改為 TypeScript 6 直接依賴，正式建置繼續使用 TypeScript 7。

## Revisit when
Next.js 的 ESLint 設定支援專案使用的 TypeScript 7 版本。
