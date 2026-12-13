# 分開執行套件，保留 Project checks 合併門檻

Date: 2026-12-13
Source: user

GitHub 的 `main` 分支保護要求名為 `Project checks` 的檢查。拆分 CI 工作時，這個檢查必須仍彙整所有必要工作；任何必要工作失敗都應阻擋合併。
