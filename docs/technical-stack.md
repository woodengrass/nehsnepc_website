# Technical Stack and Operations

Implementation source of truth is the code and config at `package.json`, `pnpm-lock.yaml`, `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `.env.example`, `keystatic.config.ts`, `lib/keystatic/storage.ts`, `app/api/keystatic/[...params]/route.ts`, `app/keystatic/layout.tsx`, `scripts/`, `app/sitemap.ts`, `app/robots.ts`, `app/rss.xml/route.ts`, and `vercel.json`. Exact versions, command flags, route tables, validation rules, pipeline parameters, and metadata code live there and are not repeated here. This document records only decisions, external contracts, history, and runbooks a maintainer cannot derive from code.

## Decisions

Server Components are the default; client components exist only around browser behavior. Before changing framework APIs, read the installed guide under `node_modules/next/dist/docs/`. Deployment is a normal Next application, not a pure static export.

The release baseline is `pnpm check`: lint, type-checked production builds, offline behavioral tests, and accepted desktop and mobile screenshots. CI runs the same checks in isolated jobs on every pull request and push to `main`. `Project checks` requires all applicable jobs to pass, including the golden-reference change guard on pull requests. Run the visual check in the pinned Linux/amd64 Playwright container, since browser version alone does not guarantee matching font rasterization. The suite replays the Google Fonts response and font files from a test fixture; the site still fetches them at runtime. Changing the reference images requires approval and a `Spec-change:` commit line. Live service checks stay outside the default run, and motion, GPU, and real-device behavior still require [manual verification](./README.md#verification-baseline).

Preview, editor and screenshot tests use disposable site copies with articles and media from `tests/fixtures/`. This keeps editorial changes out of visual baselines and test writes out of the working site. Use the package commands so the fixtures are installed. The opt-in live preview check reads the committed fixture from GitHub `main`; fixture changes must land there first.

Keystatic GitHub mode is fail-closed by design: preview disables the editor, unavailable configuration shows a notice and returns a redacted API error, and non-canonical origins receive a redacted 403 or safe redirect without reflecting the request host. The browser bundle reads `process.env` directly with no helper indirection so public values inline correctly. Keystatic code must never enter public bundles; the `test:admin` gate asserts that isolation.

Content is not a runtime CMS: articles are read synchronously at build time and every content change requires a rebuild. Public pages never read GitHub at runtime.

Non-article image outputs are committed; article derivatives plus the manifest are gitignored build artifacts. Neither the non-article pipeline nor model optimization runs inside `pnpm build`. For a local release check, install dependencies with `pnpm install --frozen-lockfile`, install Playwright Chromium, start Docker, and run `pnpm check`.

## External Contracts

Third-party browser services: Google Fonts (runtime typography dependency), Web3Forms plus hCaptcha (contact submission and challenge; provider owns acceptance, quota, retention, deliverability), `ipwho.is` (automatic About lookup), Instagram (external links). The only first-party API is the Keystatic route handler. There is no other first-party database, analytics, or form backend.

Historical note: the previous contact form was a Tally embed (form `NpRGgl`). Tally is decommissioned as of 2026-10-06 following successful production verification of the Web3Forms replacement; rollback is no longer available. Stored Tally responses were never migrated. The ID is recorded here only so a maintainer can identify the legacy form. Full retirement record lives in [Contact](./contact.md).

CI and Vercel use the Node.js major declared in `package.json` (`engines.node`). The tracked lockfile with the pinned package manager is the reproducible-install contract.

## Environment and Deploy Runbook

`.env.example` holds placeholders only, never real secrets. Copy it to `.env.local` (gitignored) and fill values from the GitHub App plus Vercel project settings. The contact key (`NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY`) is a public routing identifier inlined at build time: set it in the Vercel production environment and redeploy; blank keeps the safe email fallback. Never set `NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE` on Vercel. Never commit real keys. Physical-device dev testing reads LAN hostnames from `DEV_ALLOWED_ORIGINS` in `.env.local`; machine-specific IPs never go into `next.config.ts`.

Vercel is Git-triggered: every push to `main` rebuilds, and a failed build leaves the prior deployment serving. Publish intent takes effect only after a green build. `vercel.json` holds only permanent migration redirects; preserve them unless legacy URLs are intentionally retired. There is no Deploy Hook: rebuilds come from Git pushes only.

GitHub branch protection requires a pull request and the `Project checks` status to merge into `main`. Direct pushes are blocked even for administrators, and force pushes are disabled.

GitHub App creation is MANUAL and done once: create a GitHub App in GitHub settings, register BOTH apex and www OAuth callback URLs under the fixed handler path, copy client ID, secret, and public App slug into local and Vercel env, and verify live login lists the articles collection. Record the result in evidence, never mark green without performing it.

Normal dev defaults to GitHub mode with no local writes. Keystatic local mode binds to `127.0.0.1` regardless of whether it is enabled by `admin:dev`, the process environment, or a Next.js env file. Restart dev to change the mode; local writes are never enabled in production or preview deployments.

Secret rotation: set new values in Vercel production env first, then local copies, redeploy, and re-verify login. Rotation invalidates existing sessions; editors sign in again. Old secrets are deleted, never logged.

Onboarding is repository write access plus `/admin` training (preview branches, save-commits-to-branch, squash self-merge, draft defaults, public-draft disclosure). Offboarding is revoking write access; committed content remains in Git history by design.

Recovery: open a pull request reverting the published change or redeploy the prior green Vercel deployment. The `/admin` page shows no commit or deployment status by design; use GitHub and the Vercel dashboard.

## Known Operational Gaps

No formatter, explicit typecheck script, or asset-path validation. No automated image or model budgets outside the article validator. External font, form, and geolocation dependencies. No security headers or CSP in Next or Vercel config. Incomplete IDE and build artifact ignores. Non-article pipelines do not remove stale output. The Vercel project dashboard URL is not recorded in the repo.

## Change Rule

Update this document only for decision-affecting changes: dependencies with version-sensitive behavior, build and gate philosophy, environment contract, external services, redirects, deployment model, or runbook steps. Version bumps without behavior change, flag details, table values, or code-mirroring edits need no doc update.
