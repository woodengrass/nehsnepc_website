# AGENTS.md

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Frontend Principles

This project is a photography club website.
The frontend must prioritize visual identity, usability, performance, and maintainability.

### Design Direction

- Visual direction: Commercial Swiss + Editorial Photography + Motion.
- The interface should be minimal, functional, distinctive, and artistic.
- Photography is the primary visual content; UI must not compete with photography.
- Use a strong grid, large typography, generous whitespace, and large color blocks.
- Prefer asymmetric compositions when they improve visual hierarchy.
- Avoid generic SaaS/dashboard aesthetics.
- Avoid excessive cards, pills, gradients, glassmorphism, shadows, and decorative UI.
- Do not add visual elements without a clear purpose.

### Color

Primary palette:

- Deep Navy — primary structural color.
- Dark Red — accent and visual anchor.
- Off-white — primary light surface/text color.
- Black/gray — secondary utility colors.

Color blocks are part of the layout, not decoration.

Dark red should be used deliberately and sparingly.
Do not distribute the accent color uniformly across the interface.

### Typography

- Typography is a major part of the visual identity.
- Prefer large editorial headings and clear information hierarchy.
- Do not use excessive font weights or font sizes.
- Keep body text highly readable.
- CJK typography must remain legible on mobile.
- Never sacrifice readability for visual effect.

### Layout

- Use a consistent grid system across pages.
- Preserve intentional whitespace.
- Do not fill empty space merely because it is available.
- Content may intentionally break the grid when this creates a stronger composition.
- Mobile layout is not a compressed desktop layout; it must be designed independently where necessary.

### Motion

Animation should communicate structure, hierarchy, or atmosphere.

Good uses:
- page transitions
- image reveals
- scroll-driven composition
- typography movement
- color-block transitions
- meaningful 3D interaction

Avoid:
- unnecessary hover animations
- constant floating elements
- excessive parallax
- animation on every component
- animation whose only purpose is to demonstrate that animation exists

Every major animation must consider `prefers-reduced-motion`.

### Photography

- Images are content, not decoration.
- Preserve intended cropping and composition.
- Image quality and loading performance must both be considered.
- Use responsive image variants whenever possible.

### Mobile

Mobile is a first-class experience.

- All major pages must be designed and tested for mobile.
- Touch interactions must not interfere with normal scrolling.
- Hover-only interactions cannot contain essential functionality.
- Large typography must remain readable rather than simply being scaled down.
- 3D and heavy animation must have a graceful fallback.

### Performance

- Keep the default page as light as possible.
- Heavy libraries must remain code-split.
- Prefer CSS and native browser capabilities over JavaScript when practical.
- Do not introduce a dependency for a trivial interaction.
- Do not load 3D, GSAP, or other heavy runtime code globally.
- Images and models must be optimized before production use.

### Components

Components should represent meaningful UI or behavior, not arbitrary fragments.

Prefer:

- `Hero`
- `SiteNav`
- `TutorialCard`
- `Figure`
- `Model3D`

Avoid creating components solely because a block contains a few elements.

Do not create abstractions until there is a demonstrated need for reuse.

### AI-assisted Development

AI may implement or modify frontend code, but it must follow the project's existing design system.

AI must NOT:
- invent a new visual language for an individual page;
- introduce generic SaaS UI patterns;
- add unnecessary dependencies;
- add animations without a design reason;
- replace existing components with a different architecture without justification;
- rewrite working code merely to make it look different.

When implementing a visual change, preserve:
1. layout system;
2. typography;
3. color system;
4. spacing;
5. responsive behavior;
6. performance constraints.

When requirements are ambiguous, prefer the simplest implementation consistent with the existing design.

### Maintainability

The final project must be understandable by another developer who did not create it.

- Document non-obvious architectural decisions.
- Keep content separate from presentation.
- Keep heavy client-side behavior isolated.
- Avoid hidden coupling between pages.
- Avoid magic values when they represent design-system tokens.
- Do not leave experimental implementations in production code.

The goal is not to minimize code.
The goal is to minimize unnecessary complexity.

## Commands

- `pnpm dev` — Next.js dev server (Turbopack) via `scripts/dev_with_article_images.mjs`, which generates and watches article image derivatives
- `pnpm admin:dev` — run the dev server with Keystatic local editing on `127.0.0.1`
- `pnpm hunt:dev` — build and run the local photo hunt Worker on `127.0.0.1:8787`; wait for both temporary passwords. Miniflare keeps local data in `.agent/hunt-data/` and intercepts OpenAI calls. Restart after Worker edits.
- `pnpm dev` — in another terminal open `http://127.0.0.1:3000/tools/photo-hunt`; use separate browser profiles for officers and members. Stop both terminals with Ctrl-C.
- `pnpm hunt:build` — create `hunt/.cloudflare/output/v1` and type-check the Worker. For a deployment dry run, from `hunt/` run `../node_modules/.bin/cf deploy --prebuilt --dry-run --secrets-file "$HOME/.nehs-hunt-secrets.json"` (see `docs/technical-stack.md#photo-hunt`).
- `pnpm test:hunt` — build, run local Worker checks and play the event in Chromium on ports 3210/8788. `HUNT_EVIDENCE=1 pnpm test:hunt` saves phone captures to `.agent/evidence/photo-hunt/`.
- `pnpm build` — validate articles, generate their images, then run the production Next.js build with TypeScript validation
- `pnpm lint` — run ESLint with the Next.js Core Web Vitals and TypeScript presets
- `pnpm check` — run all offline code checks and the golden screenshots; install Chromium first with `pnpm exec playwright install chromium` and start Docker.
- `bash scripts/test_golden.sh` — compare the production site to its accepted screenshots in Docker, using the same Linux/amd64 Playwright image as CI.
- `bash scripts/test_golden.sh --update-snapshots=all` — deliberately refresh `tests/golden/` after approval; review the image diff and include `Spec-change:` in the commit message. Append `--grep 'name'` to limit the update.
- `gh pr checks <n> --watch --fail-fast` — wait for pull request checks on GitHub
- `pnpm start` — serve production build
- `pnpm content:validate` — validate repository articles against the content contract
- `pnpm images:build` — regenerate AVIF/WebP site variants into `public/images/generated/` and regenerate article derivatives
- `pnpm images:articles` — regenerate only the article image derivatives and manifest
- `pnpm models:build` — transform GLB models from `assets/models/*.glb` to `public/models/opt/*.glb` (deduplication, pruning, resampling, and WebP textures via glTF Transform; inspect `scripts/optimize_models.js` before claiming Draco geometry compression)
- `pnpm test:content` — validate articles and run the content contract, article query, and image-generation tests.
- `pnpm test:admin` — run the serverless guards (`test:admin:guards`), loopback editor tests (`test:admin:local`), and draft/published production workflow.
- `pnpm test:contact` — run unit (`test:contact:unit`), configured browser (`test:contact:browser`), and missing-key browser (`test:contact:no-key`) checks in order.
- `pnpm test:contact:production` — check contact behavior against a production build made with the intended contact key (blank for the fallback); `CONTACT_UNCONFIGURED=1` only selects which tests run.
- `pnpm test:preview` — run preview unit, consistency, and offline browser checks, including the exposure calculator.
- `pnpm test:preview:live` — run the opt-in preview browser check against GitHub.
- `pnpm test:about` — run About browser checks on port 3203; with `pnpm dev --port 3203` already running in this worktree, use `ABOUT_USE_RUNNING_SERVER=1 pnpm test:about`.
- `pnpm exec stryker run` — manually mutation-test the configured library modules with their Node unit tests; reports are written to `reports/mutation/` ([decision](mutation-testing-runs-manually.adr.md)).
- `pnpm exec stryker run --mutate lib/exposure/exposure.ts` — mutation-test a single file.

ESLint runs separately from `next build`. No standalone typecheck or formatter is configured; `next build` includes TypeScript validation.

## Architecture

Next.js 16 (App Router, TypeScript, build-time prerendering where possible). `next.config.ts` does not set `output: 'export'`, so do not describe it as a pure static export.

Per-page and per-module implementation details live in `docs/` — see `docs/README.md` for the ownership map. Do not duplicate them here; document current behavior in the owning document instead:

- routes and shared UI → `docs/frontend.md`
- tools, exposure calculator and photo hunt → `docs/tools.md`
- contact → `docs/contact.md`
- about experience → `docs/about.md`
- articles and publication → `docs/posts.md`
- 3D model preview → `docs/model-preview.md`
- dependencies, configuration, assets, SEO, deployment → `docs/technical-stack.md`

## Documentation Maintenance

The detailed project documentation lives in `docs/` and records decisions, history/rationale, and external contracts only. It does NOT mirror code facts: do not document field lists, verbatim copy strings, per-component props/state, file-by-file behavior, line references, or exhaustive command tables that duplicate what the code already says. Each document names its implementation source of truth in code; the code wins on conflict.

Ownership map (boundaries only, behavior lives in code):

- `docs/README.md` — documentation index and cross-project maintenance contract
- `docs/frontend.md` — shared frontend decisions, visual system rationale, external font contract, photography and motion policy
- `docs/tools.md` — calculator ownership split, persistence and validation policy, tool publication decisions, photo hunt scoring and privacy
- `docs/contact.md` — provider and captcha contracts, runbook, no-SLA policy, Tally retirement history
- `docs/about.md` — fallback and motion-gating decisions, location privacy contract, scene lifecycle policy
- `docs/posts.md` — content ownership, draft and trust policy, publication flow decisions
- `docs/model-preview.md` — loading strategy, trust and budget policy, Draco history
- `docs/technical-stack.md` — version-sensitive decisions, environment contract, deployment model, manual runbooks, known gaps

Update the owning document in the same change as the implementation, but only for decision-affecting changes:

- Update `docs/frontend.md` only when layout ownership, visual direction, font loading, shared accessibility baseline, image conventions, or scroll-lock ownership change.
- Update `docs/tools.md` only when catalogue contract, math ownership, persistence policy, validation philosophy, compensation strategy or photo hunt rules change.
- Update `docs/contact.md` only when contact channels, provider or captcha plan, quota or retention policy, runbook paths, or Tally history change.
- Update `docs/about.md` only when fallback policy, loading gates, motion strategy, accessibility-tree treatment, scene lifecycle, or location provider change.
- Update `docs/posts.md` only when content ownership, draft or trust policy, publication flow, validation philosophy, media sourcing model, or licensing change.
- Update `docs/model-preview.md` only when loading strategy, budget policy, trust model, Draco handling, or workflow ownership change.
- Update `docs/technical-stack.md` only when version-sensitive behavior, build and gate philosophy, environment contract, external services, redirects, deployment model, or runbook steps change.
- Update `docs/README.md` when documents are added, renamed, removed, or their ownership boundaries change.

Field, copy, payload, timer, prop, formula, value, or wiring edits need no doc update. If a change affects multiple areas, update every relevant document whose decisions changed. A feature change is not complete until its decisions, contracts, and runbooks are accurate.

## Deployment

Vercel. `vercel.json` only holds legacy redirects (`/pages/about.html` → `/about`, etc.). No rewrites/cleanUrls needed — Next file routing matches the old clean URLs.

## Gotchas

- `params` in Next 16 pages is a Promise — always `await params`.
- Chinese uses self-hosted GenWan Min TW. The root layout loads Noto Serif TC from Google Fonts for Latin text and fallback.
- Heavy libraries (Three.js, GSAP, model-viewer) must stay isolated from shared components/layout. Do not state exact bundle sizes without measuring the current production build.
- The About page locks scrolling (`body.is-focus-locked`) until focus is reached; check `prefers-reduced-motion` if it loads stuck.
- `AboutExperience` creates its ScrollTriggers only once the scene can take over and reverts their GSAP context on fallback or unmount.
- `components/tools/ExposureCalculator.tsx` is a controlled React client component backed by pure functions in `lib/exposure/exposure.ts`; keep state in the component and math in the module, with no direct DOM mutation.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
