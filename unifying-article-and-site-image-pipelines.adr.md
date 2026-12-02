# 文章圖片與站點圖片保留不同的產生流程

Date: 2026-12-03
Source: agent
From: docs\/adr/0001-commit-generated-image-variants.md
From: docs\/adr/0004-build-article-image-derivatives.md

## Need
幹部在瀏覽器儲存文章圖片後，不必另請維護者處理就能隨文章發布。

## Tried
評估沿用站點圖片的流程：正式 Keystatic 編輯器儲存時沒有本機工作副本可執行 Sharp 並提交衍生檔。

## Decision
文章衍生檔由建置與開發流程產生；人工維護的站點圖片仍預先產生並提交，避免每次部署重做這批工作。

## Revisit when
編輯器儲存流程能自動產生並提交衍生檔，或站點圖片的重做成本不再是考量。
