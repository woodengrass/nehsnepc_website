# About Experience

Implementation source of truth is the code at `app/about/page.tsx`, `app/about/layout.tsx`, `components/about/AboutExperience.tsx`, `lib/about_content.ts`, `lib/archive_scene.js`, and `app/styles/about.css`. Focus constants, GSAP pin values, renderer settings, texture phases, projection math, fallback selectors, and copy strings live there and are not repeated here. This document records only decisions, external contracts, history, and the checks a maintainer cannot derive from code.

## Decisions

The route progressively enhances server-rendered content and must always retain a readable DOM fallback. The controller returns `null` and enhances known DOM selectors, so markup changes must stay synchronized across TSX, CSS, and controller code.

Scrolling stays locked until focus completes, but only when the JS controller validates and activates. Without JS, before hydration, or when validation returns early, no lock applies and the fallback remains scrollable.

The first focus adjustment starts loading GSAP and Three.js on motion-allowed sessions; the scene itself is built only after focus completes. Until the scene is ready, the DOM story remains readable in normal flow. If a reader reaches it before the scene is ready, the visit continues in the DOM to avoid replacing what they are reading. Reduced motion, failed initialization and WebGL context loss also use this path; an active 3D session hands off to the corresponding station or afterword. No WebGL context restoration is attempted.

The heading, station articles and afterword stay in the accessibility tree in reading order; canvases stay decorative. The real afterword stays fixed to the viewport during projection so native scrolling cannot move it between camera frames. It reserves its natural document height and aligns with the page before returning to normal flow, including on short screens where the links are below the fold. Keyboard focus completes this handoff before scrolling the link into view. Only the manual focus gate temporarily removes those links from keyboard tab order.

Scene photo textures prefer AVIF with WebP retry. Only the portal and main station photos are required before the scene can open; satellites load afterward, and the afterword logo is an independent DOM image. Rendering sleeps once camera and pointer motion settle and wakes for input, resize or new textures.

The opaque portal can hide the tunnel only while it covers the entire view. Texture uploads are spread across frames independently of camera motion, including late satellite arrivals, so the first unobstructed frame need not initialize the whole gallery. This preparation never gates scrolling and ends with the scene.

Camera waypoints define framing, not pauses. The path carries velocity through intermediate points without overshooting them; scroll damping and station snapping control when the camera rests. Extra fragments for the final gathering appear after the turn to keep the reading stations clear.

## External Contracts

The desktop focus HUD shows coordinates from an automatic `https://ipwho.is/` lookup after load, with fallback text on failure. There is no consent gate. The lookup is skipped on mobile and when reduced motion hides the HUD. That is a third-party privacy and availability dependency: review it whenever location behavior changes.

## History

Station copy and image mapping were centralized in `lib/about_content.ts`. The animated stations preserve the live character-based line breaks at regular heights. The DOM fallback and short-viewport textures retain phrase breaks. The About scroll lock and archive state cleanup were hardened for React Strict Mode double-mount and bfcache (`pagehide.persisted` preserves the scene).

## Runbook

Test reduced motion before WebGL, then forced fallback (disabled JS or failed controller lookup): both stations and the afterword must be reachable by scrolling with no locks. Test scene import failure, texture failure, WebGL context loss, resize, tab hiding, route exit, reverse scrolling, and Strict Mode remounts. Recheck pin behavior after story changes and projection forward plus backward. Review `ipwho.is` privacy and failure behavior on every location change. Run `npm run images:build` when source image families change.

## Change Rule

Update this document only for decision-affecting changes: fallback policy, loading gates, motion strategy, accessibility tree treatment, scene lifecycle, or location provider. Focus tuning, pin values, renderer numbers, copy edits, or selector renames need no doc update.
