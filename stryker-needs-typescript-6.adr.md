# Stryker 透過 TypeScript 6 編譯器 API 準備沙箱

Date: 2026-12-13
Source: agent

## Need
Stryker 必須能準備測試沙箱，網站仍使用 TypeScript 7 建置。

## Tried
Stryker 10.1.1 載入專案的 TypeScript 7.0.2 時，在改寫沙箱的 `tsconfig.json` 時回報 `ts.parseConfigFileTextToJson is not a function`。

## Decision
由 `.pnpmfile.cjs` 為 `@stryker-mutator/core` 指定 TypeScript 6 直接依賴。

## Revisit when
Stryker 支援 TypeScript 7 的編譯器 API。
