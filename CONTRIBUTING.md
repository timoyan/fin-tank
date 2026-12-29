# 貢獻指南（Contributing to fin-tank）

感謝你對 `fin-tank` 的興趣！提交 Issue 或 Pull Request 前，請先閱讀以下本機開發流程與專案規範。

若你是第一次接觸本專案，建議先看 [docs/onboarding.md](docs/onboarding.md)（約 60 分鐘快速上手概念、資料流與目錄結構）。

---

## 🧰 前置需求

- **Node.js**（建議最新 LTS）與 **Yarn v4**（若未全域安裝，請統一使用 `npx yarn`）
- **uv**（Windows 環境執行 Python 腳本時請使用 `uv run python ...`，避免呼叫到系統空 stub）

---

## 🚀 本機開發快速步驟

1. **安裝依賴**：

   ```bash
   npx yarn install
   ```

2. **初始化本地 D1 資料庫與示範資料**：

   ```bash
   npx yarn db:local:smoke:reset
   ```

   示範帳號：`test@example.com` / `password123`。

3. **複製本地環境變數**：

   將 [`apps/web/.dev.vars.example`](apps/web/.dev.vars.example) 複製為 `apps/web/.dev.vars`（已 gitignore）。

4. **啟動開發伺服器**（需先啟動 `dev:presence`）：

   ```bash
   # 終端機 1：UserPresence Durable Object worker（port 8790）
   npx yarn dev:presence

   # 終端機 2：Pages Functions + Vite proxy（port 8788）
   npx yarn dev
   ```

   請開啟 **`http://127.0.0.1:8788`**（不要只開 Vite 的 `:5173`，該埠沒有 `/api/*`）。

---

## 🏗️ 架構與 UI 規範

- **前端目錄（FSD 六層）**：遵循 `app → pages → widgets → features → entities → shared` 單向依賴，同層 slice 不得互相 import，詳見 [docs/fsd.md](docs/fsd.md)。
- **匯入路徑別名**：前端使用 `@/`（`apps/web/src/`），Pages Functions 使用 `#fn/`（`apps/web/functions/lib/`），避免深層相對路徑。
- **Design tokens 與 UI 複用**：統一使用 `--ft-*` tokens、Panda CSS recipes 與既有元件（詳見 [docs/ui-kit.md](docs/ui-kit.md)）。禁止硬編碼 hex / rgba 色碼，**本專案不使用 Tailwind**。
- **狀態管理**：維持單一 Zustand store（`apps/web/src/shared/model/finance/`），詳見 [docs/store.md](docs/store.md)。
- **新功能開發流程（Spec Kit）**：實質新功能或重大架構變更請先走 Spec Kit（[`.specify/memory/constitution.md`](.specify/memory/constitution.md)、`specs/`）。

---

## 🧪 品質檢查與 Pull Request 準則

提交 PR 前，請確認品質檢查皆通過（執行 `npx yarn test:harness --related=origin/main` 即可一次跑完下列全部檢查與相關測試；亦可視需要單獨執行各項）：

```bash
# 一次執行完整 PR 門檻（Biome + 色碼 + FSD 邊界 + 型別 + 相關測試）
npx yarn test:harness --related=origin/main

# 或單獨執行各項檢查：
npx biome check --error-on-warnings .     # 格式與 Lint 檢查
npx yarn check:colors --strict            # Design tokens 檢查（禁止硬編碼色碼）
npx yarn fallow:boundaries                # FSD 邊界檢查
npx yarn typecheck                        # TypeScript 型別檢查
```

### PR 提交注意事項

1. **更新變更紀錄**：所有會合併至 `main` 的改動皆須在 [CHANGELOG.md](CHANGELOG.md) 的 `## [Unreleased]` 區塊新增一行摘要。
2. **同步文件**：若有變更用語、UI 標籤、環境變數或架構，請一併更新對應的 `.md` 文件。
3. **單一聚焦**：保持 PR 範圍聚焦，避免混入無關的重構或未使用的檔案。
4. **不要包含私人設定或機密**：請勿提交 `.dev.vars`、`wrangler.local.toml`、真實網域或任何 API Key／Secret。

安全問題請參閱 [SECURITY.md](SECURITY.md)，**勿於公開 Issue 揭露漏洞細節**。
