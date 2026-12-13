# 突變測試僅手動執行

Date: 2026-12-13
Source: agent

## Need
Stryker 用來檢查測試能否抓到錯誤，但不能拖慢每個 PR 的檢查。

## Tried
`pnpm exec stryker run --mutate lib/exposure/exposure.ts`（Stryker 10.1.1）：單一檔案產生 404 個變異，其中 9 個逾時；全部設定的模組加起來執行時間更長。

## Decision
Stryker 只手動執行，不納入 `pnpm check` 或 CI。

## Revisit when
執行時間縮短到可以放進 CI，或需要在 PR 上強制分數門檻。
