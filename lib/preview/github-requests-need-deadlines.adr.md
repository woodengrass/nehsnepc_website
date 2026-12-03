# 預覽的 GitHub 請求需要逾時期限

Date: 2026-12-03
Source: agent
From: docs/adr/0006-client-preview-renderer.md

## Need
GitHub 連線停滯時，瀏覽器預覽仍須結束等待並顯示結果。

## Tried
未設期限的 `api.github.com` 請求曾讓一次預覽測試停滯約十分鐘，期間沒有輸出。

## Decision
每個預覽請求（包括 GitHub 與同源圖片清單）都須有期限，且涵蓋回應內容讀取。

## Revisit when
底層請求機制能保證連線和回應內容讀取皆會在期限內結束。
