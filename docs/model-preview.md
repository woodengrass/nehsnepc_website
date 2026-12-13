# 3D Model Preview

Implementation source of truth is the code at `components/mdx/Model3D.tsx`, `components/mdx/index.ts`, `types/model-viewer.d.ts`, and `scripts/optimize_models.js`. Props, loading margins, viewer attributes, transform calls, and directory handling live there and are not repeated here. This document records only decisions, history, and the checks a maintainer cannot derive from code. The unrelated Three.js About archive is documented in [About](./about.md).

## Decisions

The runtime stays out of shared bundles and begins loading only near a model, after a WebGL 2 capability check. There are no responsive model variants or enforced asset budgets, so every interactive embed incurs browser CPU, memory, and GPU costs.

The optional poster stays present while loading and when the viewer cannot render. Always ship a meaningful model description and preferably a useful poster. Reduced-motion mode disables both author-requested rotation and the viewer's animated interaction prompt while retaining manual controls.

Repository MDX is trusted. Publication validation and branch previews both require optimized GLBs under `/models/opt/`. Previews use the deployed site's optimized models, which may differ from the files on the selected branch.

Published articles validate model references at build time. The editor's primitive viewer settings round-trip as data in both article renderers; executable MDX expressions remain filtered.

## History

With glTF Transform 4.5.1, adding the required `KHRDracoMeshCompression` document extension enables Draco encoding during output: indexed triangle primitives receive `KHR_draco_mesh_compression`, with Draco's default quantization and vertex deduplication. Non-indexed or non-triangle primitives are skipped. The optional `draco()` transform also welds geometry before output; it is not needed just to enable encoding. Check the written GLB for the extension on its primitives when verifying an asset.

The optimizer reports the output size against a 2 MB (2,000,000 byte) target, triangle count across stored meshes, and total stored texture pixels. Oversize outputs warn without blocking optimization. It overwrites same-name outputs but never prunes stale ones, and the site build never invokes it.

## Runbook

Place an authored GLB in `assets/models/` (kept outside `public/` so source models are never deployed), check provenance and licensing and simplify before ingestion, run `npm run models:build`, inspect the optimized output for actual extensions, geometry, textures, animation, and size, reference it from MDX with useful description and preferably a poster, then test delayed loading, success, failure, touch scrolling, camera interaction, narrow layout, keyboard use, reduced motion, disabled WebGL, slow and offline networks, and multiple instances. Remove stale `public/models/opt/` files deliberately when sources are removed.

## Change Rule

Update this document only for decision-affecting changes: loading strategy, budget policy, trust model, Draco handling, or workflow ownership. Prop defaults, attribute lists, margin values, or transform names need no doc update.
