# ADR-0007: CI and lint on every pull request

## Status

Accepted

**Supersedes:** [ADR-0002](0002-production-build-only-quality-gate.md) and the "no repo-wide lint" and "build is the sole release gate" parts of [ADR-0005](0005-add-content-admin-quality-gates.md).

## Date

2026-11-28

## Source

User, 2026-11-28: add CI plus lint, following the maintainer's current agent skills (github-actions-ci, mistakes-to-lint-rules, tests-that-catch-bugs).

## Decision

Add ESLint and a GitHub Actions workflow that runs every existing check (lint, build with its TypeScript pass, and the offline content, admin, contact and preview test suites) through one entry command on every pull request and every push to `main`. Checks that need live external services stay out of the default run.

## Consequences

Regressions in the covered areas block a pull request instead of relying on manual discipline. Visual, GPU and real-device behavior still need the manual checks in `docs/README.md`.
