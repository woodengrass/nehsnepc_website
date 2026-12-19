# Posts and MDX Content

Implementation source of truth is the code at `content/articles/`, `app/tutorial/`, `app/preview/`, `lib/content.ts`, `lib/content-contract.ts`, `lib/format.ts`, `lib/preview/`, `components/mdx/`, `components/articles/TutorialCover.tsx`, `keystatic.config.ts`, and `scripts/validate_articles.ts`. Frontmatter fields, category values, query code, plugin lists, component props, validator groups, and image naming live there and are not repeated here. This document records only decisions, external contracts, history, and the runbook a maintainer cannot derive from code.

## Decisions

Articles are repository-owned files. Keystatic provides structured browser editing for the site's MDX blocks with GitHub sign-in, keeping Git as the content store without a separate database or custom authentication backend. Frontmatter is YAML only; alternate parser engines are rejected and dates must be valid as written, whether quoted or unquoted. Public article pages rebuild from Git without a runtime GitHub dependency. Invalid articles must fail validation before publication rather than disappear silently from the site.

Drafts and their draft-only media stay off the published site, but every committed draft is world-readable on GitHub. Never write non-public information into an article. Production derives and retains only images referenced by published articles. Local development generates draft media too; branch preview can fetch the committed original when derivatives are unavailable.

Article authorship is restricted to trusted repository writers. Public articles and branch previews filter executable MDX constructs as defense in depth. Registered blocks round-trip primitive literal props as data, while validation and derivative discovery use the same MDX syntax as rendering. Filtering does not make arbitrary MDX safe for untrusted authors. Revisit the authoring model if the club needs untrusted contributors or confidential drafts.

Two draft defaults coexist by design: hand-written files default to published, while Keystatic new entries default to draft. Editors preview their saved drafts from `preview/<github-username>`, then turn off draft and save on that same branch before opening the pull request. Only a successful production deployment after squash merge publishes the article. Renaming a slug is delete-plus-create with no redirect; the old URL 404s. Rollback is a Git revert through a pull request or redeploy of a prior Vercel deployment.

The read-only browser preview lets editors review saved branch commits without waiting for a Vercel build. The Keystatic **Preview** action opens that article on the current GitHub branch; in local storage mode it opens the local article route. Neither action includes unsaved edits. The repository is public, so branch preview needs neither editor sign-in nor a server render endpoint. The separate browser renderer must stay version-locked to production: use the same MDX compiler and plugin versions and preserve rendering parity when plugins or article components change. Like production, preview goes straight from the article header to the body; covers belong to listings and metadata. Optimized GLBs come from the deployed site; use a deployment of the branch to review new or changed models.

Article text in every category is released under CC BY-SA 4.0. Covers and inline images follow their own licenses; see [LICENSING.md](../LICENSING.md). The detail route carries the text license notice and structured-data license together. Per-article license overrides and other unknown frontmatter keys fail the build and show a branch-preview warning.

Single figures, comparisons, and Markdown uploads use the same source and responsive derivative pipeline. The generator measures dimensions after accounting for phone-photo orientation, so officers do not enter dimensions and browsers can reserve space before the image loads.

## External Contracts

GitHub protects `main`: a pull request and a passing `Project checks` job are required, with no direct pushes even for admins. Editors also check the Vercel preview deployment before squash merging. The `/admin` gateway page is the editor training surface.

## History

Legacy article media paths were fully migrated to managed `/images/generated/articles/<slug>/` paths; every legacy path now fails validation. The migration copied club originals byte for byte (see [LICENSING.md](../LICENSING.md)).

## Runbook

Two paths, same contract. Browser editor: follow `/admin` with repository write access. In the Keystatic branch dialog enter just the GitHub username; Keystatic adds `preview/`. Save with draft on, check the saved article in `/preview`, then turn draft off and save on the same branch before opening the PR. Wait for `Project checks` and review the Vercel deployment preview, squash merge, and verify the production deployment and article.

Hand editing: use [a published article](../content/articles/subject-hierarchy.mdx) as a guide. Start `content/articles/<slug>.mdx` with a URL-safe slug and draft on. Use registered components, place sources under `assets/articles/<slug>/`, then run validation, generate images, set draft false before opening the PR, and verify index, category, detail, mobile, non-clickable headings, metadata, sitemap, and RSS.

## Change Rule

Update this document only for decision-affecting changes: content ownership, draft and trust policy, publication flow, validation philosophy, media sourcing model, or licensing. Schema values, category labels, plugin names, component props, validator rules, or naming patterns need no doc update.
