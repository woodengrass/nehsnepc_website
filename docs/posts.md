# Posts and MDX Content

Implementation source of truth is the code at `content/articles/`, `app/tutorial/`, `app/preview/`, `lib/content.ts`, `lib/content-contract.ts`, `lib/format.ts`, `lib/preview/`, `components/mdx/`, `components/articles/TutorialCover.tsx`, `keystatic.config.ts`, and `scripts/validate_articles.ts`. Frontmatter fields, category values, query code, plugin lists, component props, validator groups, and image naming live there and are not repeated here. This document records only decisions, external contracts, history, and the runbook a maintainer cannot derive from code.

## Decisions

Articles are repository-owned files. Keystatic provides structured browser editing for the site's MDX blocks with GitHub sign-in, keeping Git as the content store without a separate database or custom authentication backend. Frontmatter is YAML only; alternate parser engines are rejected. Public article pages rebuild from Git without a runtime GitHub dependency. Invalid articles must fail validation before publication rather than disappear silently from the site.

Drafts stay off the published site, but every committed draft is world-readable on GitHub. Never write non-public information into an article.

Article authorship is restricted to trusted repository writers. Public articles and branch previews filter executable MDX constructs as defense in depth; filtering does not make arbitrary MDX safe for untrusted authors. Revisit the authoring model if the club needs untrusted contributors or confidential drafts.

Two draft defaults coexist by design: hand-written files default to published, while Keystatic new entries default to draft. Editors preview their saved drafts from `preview/<github-username>`, then turn off draft and save on that same branch before opening the pull request. Only a successful production deployment after squash merge publishes the article. Renaming a slug is delete-plus-create with no redirect; the old URL 404s. Rollback is a Git revert through a pull request or redeploy of a prior Vercel deployment.

The read-only browser preview lets editors review saved branch commits without waiting for a Vercel build. The repository is public, so preview needs neither editor sign-in nor a server render endpoint. The separate browser renderer must stay version-locked to production: use the same MDX compiler and plugin versions and preserve rendering parity when plugins or article components change. Preview covers use the committed original from the selected branch because a cover can change without changing its path, and the deployed manifest cannot verify a content match.

Articles release under CC BY-SA 4.0. The detail route carries the license notice and structured-data license together.

## External Contracts

GitHub protects `main`: a pull request and a passing `Project checks` job are required, with no direct pushes even for admins. Editors also check the Vercel preview deployment before squash merging. The `/admin` gateway page is the editor training surface.

## History

Legacy article media paths were fully migrated to managed `/images/generated/articles/<slug>/` paths; every legacy path now fails validation. The two earliest articles reuse club originals byte-identically (see `LICENSING.md`).

## Runbook

Two paths, same contract. Browser editor: follow `/admin` with repository write access. In the Keystatic branch dialog enter just the GitHub username; Keystatic adds `preview/`. Save with draft on, check the saved article in `/preview`, then turn draft off and save on the same branch before opening the PR. Wait for `Project checks` and review the Vercel deployment preview, squash merge, and verify the production deployment and article. Hand editing: copy the example article to a URL-safe slug, use valid frontmatter and registered components, place sources under `assets/articles/<slug>/`, then run validation, generate images, set draft false before opening the PR, and verify index, category, detail, mobile, heading anchors, metadata, sitemap, and RSS.

## Change Rule

Update this document only for decision-affecting changes: content ownership, draft and trust policy, publication flow, validation philosophy, media sourcing model, or licensing. Schema values, category labels, plugin names, component props, validator rules, or naming patterns need no doc update.
