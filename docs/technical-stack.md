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

Third-party browser services: Google Fonts (runtime typography dependency), Web3Forms plus hCaptcha (contact submission and challenge; provider owns acceptance, quota, retention, deliverability), `ipwho.is` (automatic About lookup), Instagram (external links). First-party APIs are the Keystatic route handler and the separate photo hunt Worker.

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

## Photo hunt

`hunt/cloudflare.config.ts` and `hunt/migrations/` own the Worker deployment. Vercel serves the page only. The API accepts the exact `https://www.nehsnepc.com` origin; the two HTTPS hosts share a site. Requests and private images include credentials. A host-only Secure HttpOnly SameSite=Strict cookie stays on the API host. Do not proxy private images through Next or publish the R2 bucket. The independent officer secret has no Keystatic privileges. Changing passwords affects new logins; to revoke existing sessions immediately, use the D1 console for this event: `DELETE FROM sessions;`.

**Local rehearsal.** After `pnpm install --frozen-lockfile`, run `pnpm hunt:dev` and `pnpm dev` in separate terminals. Use `http://127.0.0.1:3000/tools/photo-hunt` in separate profiles. Use the passwords printed at Worker startup; these rotate on restart. Save a time range including now, add two targets with areas, and join as two members. Across all participants in submission order the simulator cycles through success, wrong angle, wrong object, then a simulated API 429 for review. Reload, recover by code on another profile, correct a review, and check the board before deleting a player. The local runtime intercepts outbound fetches; the deployed bundle contains only the real judge. `NEXT_PUBLIC_HUNT_API` is a development-only loopback override for the browser tests. Tests use fresh in-memory resources.

**Before a live event, after approval:**

1. Confirm school permission, participant disclosures and [OpenAI under-18 guidance](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance/). Use object-only photos. Check the OpenAI Platform project's billing credits, model access, budget alerts and limits, then create a restricted project key allowing Responses writes. Only the two cleaned photos and judging instructions go to OpenAI. `store:false` disables response storage; [abuse monitoring](https://developers.openai.com/api/docs/guides/your-data/) may still retain content for up to 30 days by default, with exceptions.
2. Run `pnpm exec cf auth login` and select the Cloudflare account holding the active `nehsnepc.com` zone. Confirm R2 is enabled, the API hostname has no conflicting record, and quotas cover live use. Budget for [Workers CPU and requests](https://developers.cloudflare.com/workers/platform/limits/), [D1 reads](https://developers.cloudflare.com/d1/platform/pricing/) and [Images transformations](https://developers.cloudflare.com/images/pricing/). With 30 visible phones refreshing every ten seconds, about 10,800 state reads per hour can exceed D1 Free's five million rows/day as submissions grow. Prefer Workers Paid for the event. Images Free includes 5,000 unique transformations/month; do not exhaust the quota during uploads.
3. From the repository root, run `pnpm exec cf d1 create --name nehs-hunt --primary-location-hint apac` and `pnpm exec cf r2 buckets create --name nehs-hunt-photos --location-hint apac`. Leave public access off. Use the returned database UUID in `export HUNT_D1_ID='returned-uuid'`, then run `pnpm exec cf d1 migrations apply "$HUNT_D1_ID" --dir hunt/migrations`. Use fresh resources for a new event; do not reuse the same event's tables.
4. Use a private editor to create `$HOME/.nehs-hunt-secrets.json` outside the checkout (owner read/write only). Enter a JSON object with `ADMIN_PASSWORD` (random, at least 24 characters), `EVENT_PASSWORD` (different, at least 12 random characters, shared on the day), and `OPENAI_API_KEY` (project key). Keep secrets out of terminal arguments, Git, browser config and Vercel.
5. Run `pnpm hunt:build` in the same shell, then `cd hunt`. Check `../node_modules/.bin/cf deploy --prebuilt --dry-run --secrets-file "$HOME/.nehs-hunt-secrets.json"` and confirm it lists all three secret bindings. With the expected bindings, run `../node_modules/.bin/cf deploy --prebuilt --secrets-file "$HOME/.nehs-hunt-secrets.json"`. The configured [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) provisions DNS and TLS. Check the Worker dashboard for the bindings and scheduled trigger. Securely remove the local secret file once backed up in a password manager.
6. After catalogue screenshot approval and green checks, merge the site PR to trigger Vercel. No new Vercel keys are required. Sign in as an officer and save the event times before adding targets; without a saved schedule the target API returns 404. On the canonical site, check actual iOS Safari and Android Chrome login, camera uploads, recovery and a controlled set of known same/different views before admitting members. Remove rehearsal participants. Monitor pending reviews and provider quotas; keep the judge fixed throughout the event and follow the [prize check](./tools.md#photo-hunt--拍目標物).

**During the event.** If a student's first join response was lost and their nickname is now taken, confirm it was their registration and have an officer delete that participant so they can join again. Deleting a participant revokes photo access immediately. The five-minute sweep removes unreferenced member and target photos once they are at least five minutes old. Allow up to ten minutes in normal operation, or another sweep if one fails.

**A second event.** Create a fresh D1 database and private R2 bucket with distinct names, and apply the migrations to the new database. Update both resource names in `hunt/cloudflare.config.ts` and export the new `HUNT_D1_ID` before building. Set new officer and event passwords. Keep the original Worker bound to its original resources until its 30-day member-photo cleanup has run. If the events overlap that retention window, give the second Worker a distinct name and Custom Domain in `hunt/cloudflare.config.ts`, and point the site's production API URL in `lib/hunt/client.ts` at the new hostname when switching the site to the second event.

**Service references.** [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini/) supports images and [strict structured output](https://developers.openai.com/api/docs/guides/structured-outputs/). Its listed standard input/output prices are $0.75/$4.50 per million tokens. Two 960×960 WebP images at high detail use about 2,160 input tokens together, roughly $0.00162 for images alone. [Vision limits and pricing](https://developers.openai.com/api/docs/guides/images-vision/) allow multiple base64 images. Verify current prices and account limits before launch. See also [Cloudflare Images binding and offline simulation](https://developers.cloudflare.com/images/optimization/binding/), [metadata defaults](https://developers.cloudflare.com/images/optimization/features/#metadata), [D1 atomic batches](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch), [R2 deletion](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) and [cf configuration](https://developers.cloudflare.com/cf/projects/cloudflare-config/).

## Known Operational Gaps

No formatter, explicit typecheck script, or asset-path validation. No automated image or model budgets outside the article validator. External font, form, and geolocation dependencies. No security headers or CSP in Next or Vercel config. Incomplete IDE and build artifact ignores. Non-article pipelines do not remove stale output. The Vercel project dashboard URL is not recorded in the repo.

## Change Rule

Update this document only for decision-affecting changes: dependencies with version-sensitive behavior, build and gate philosophy, environment contract, external services, redirects, deployment model, or runbook steps. Version bumps without behavior change, flag details, table values, or code-mirroring edits need no doc update.
