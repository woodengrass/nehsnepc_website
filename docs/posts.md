# Posts and MDX Content

Implementation source of truth is the code at `content/articles/`, `app/tutorial/`, `app/preview/`, `lib/content.ts`, `lib/content-contract.ts`, `lib/format.ts`, `lib/preview/`, `components/mdx/`, `components/articles/TutorialCover.tsx`, `keystatic.config.ts`, and `scripts/validate_articles.ts`. Frontmatter fields, category values, query code, plugin lists, component props, validator groups, and image naming live there and are not repeated here. This document records only decisions, external contracts, history, and the runbook a maintainer cannot derive from code.

## Decisions

Articles are repository-owned files. Keystatic provides structured browser editing for the site's MDX blocks with GitHub sign-in, keeping Git as the content store without a separate database or custom authentication backend. Frontmatter is YAML only; alternate parser engines are rejected and dates must be valid as written, whether quoted or unquoted. Public article pages rebuild from Git without a runtime GitHub dependency. Invalid articles must fail validation before publication rather than disappear silently from the site.

Drafts and their draft-only media stay off the published site, but every committed draft is world-readable on GitHub. Never write non-public information into an article. Production derives and retains only images referenced by published articles. Local development generates draft media too; branch preview can fetch the committed original when derivatives are unavailable.

Article authorship is restricted to trusted repository writers. Public articles and branch previews filter executable MDX constructs as defense in depth. Registered blocks round-trip primitive literal props as data, while validation and derivative discovery use the same MDX syntax as rendering. Filtering does not make arbitrary MDX safe for untrusted authors. Revisit the authoring model if the club needs untrusted contributors or confidential drafts.

Two draft defaults coexist by design: hand-written files default to published, while Keystatic new entries default to draft. Editors save to `preview/<github-username>`, preview their work, and publish via a pull request with squash self-merge after a successful Vercel preview build. Direct saves to `main` were abandoned because any save could trigger a production deployment and the branch selector alone could not prevent accidental publication. Renaming a slug is delete-plus-create with no redirect; the old URL 404s. Rollback is Git revert or redeploy of a prior Vercel deployment.

The read-only browser preview lets editors review saved branch commits without waiting for a Vercel build. The Keystatic **Preview** action opens that article on the current GitHub branch; in local storage mode it opens the local article route. Neither action includes unsaved edits. The repository is public, so branch preview needs neither editor sign-in nor a server render endpoint. The separate browser renderer must stay version-locked to production: use the same MDX compiler and plugin versions and preserve rendering parity when plugins or article components change. Preview covers use the committed original from the selected branch because a cover can change without changing its path, and the deployed manifest cannot verify a content match. Optimized GLBs come from the deployed site; use a deployment of the branch to review new or changed models.

Articles release under CC BY-SA 4.0. The detail route carries the license notice and structured-data license together. Per-article license overrides and other unknown frontmatter keys fail the build and show a branch-preview warning.

Figure and Markdown uploads use the same source and responsive derivative pipeline. The generator measures dimensions after accounting for phone-photo orientation, so officers do not enter dimensions and browsers can reserve space before the image loads.

## External Contracts

The green-build self-merge workflow is an editorial convention today. GitHub branch protection for `main` is planned; see [Technical Stack](./technical-stack.md#environment-and-deploy-runbook) for setup and the designated-admin bypass. The `/admin` gateway page is the editor training surface.

## History

Legacy article media paths were fully migrated to managed `/images/generated/articles/<slug>/` paths; every legacy path now fails validation. The two earliest articles reuse club originals byte-identically (see `LICENSING.md`).

## Runbook

Two paths, same contract. Browser editor: open `/admin`, follow into `/keystatic` with repository write access, create the `preview/<github-username>` branch through the editor dialog, fill structured fields, write with GFM plus only the registered blocks, upload through image fields, save explicitly (typing never autosaves), keep draft while developing, then pull request and self-merge after green build. Hand editing: copy the example article to a URL-safe slug, use valid frontmatter and registered components only, place sources under `assets/articles/<slug>/`, then run validation, generate images, set draft false to publish, pull request, and verify index, category, detail, mobile, heading anchors, metadata, sitemap, and RSS.

## Change Rule

Update this document only for decision-affecting changes: content ownership, draft and trust policy, publication flow, validation philosophy, media sourcing model, or licensing. Schema values, category labels, plugin names, component props, validator rules, or naming patterns need no doc update.
