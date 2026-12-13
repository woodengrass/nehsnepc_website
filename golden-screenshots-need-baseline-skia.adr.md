# 截圖比對固定使用 Skia 的基準 CPU 路徑

Date: 2026-12-13
Source: agent

## Need
本機與 GitHub Actions 必須對同一組參考截圖做逐像素比對。

## Tried
- 同一個 Linux/amd64 Playwright 1.65.2 容器：本機通過；GitHub Actions 在 SVG 顆粒圖層出現每 420px 重複的單階色差。隱藏顆粒的管理頁通過。

## Decision
截圖用的 Chromium 停用 Skia 的執行期 CPU 最佳化。保留顆粒與原有參考截圖。

## Revisit when
升級 Chromium 或更換顆粒的繪製方式時，重新比對兩個環境。
