# Tools

Implementation source of truth is the code at `app/tools/page.tsx`, `app/tools/exposure-calculator/page.tsx`, `lib/tools.ts`, `components/tools/ExposureCalculator.tsx`, and `lib/exposure/exposure.ts`. Catalogue fields, preset lists, formulas, compensation order, event wiring, and responsive numbers live there and are not repeated here. This document records only decisions, history, and the checks a maintainer cannot derive from code.

## Decisions

Calculator math lives as pure framework-free functions in `lib/exposure/exposure.ts`, and all calculator state lives in the controlled React component. The engine never touches the DOM, so it stays importable during server rendering and testable in isolation. Keep that split: state in the TSX file, math in the exposure module, no direct DOM mutation.

The exposure calculator keeps everything in memory. Reload restores defaults.

Free-text fields commit on Enter or blur and silently ignore invalid input with no announced validation message. Cross-midnight time ranges stay representable: there is no end-before-start rejection. ND compensation adjusts only the first attached filter and does not solve combinations.

Automatic compensation carries any remaining difference through the unlocked parameters and reports the gap if the available settings cannot meet the target. It can compute a long shutter time up to the normal 30-second camera limit; a manually entered longer exposure can be held or shortened. The requested target stays separate from the actual exposure when holding or compensating.

The catalogue status union is load-bearing: available entries link out, coming-soon entries render non-interactive. Sitemap coverage follows the same split.

## Photo hunt / 拍目標物

The source of truth is `components/tools/hunt/`, `lib/hunt/` and `hunt/`. One D1 database and one private R2 bucket serve one event. Editing its Taiwan start and end times reschedules the same event with the same players and photos. Prepare targets before announcing the shared password. Joining can happen before opening; only officers see clues early. After closing, submissions stop but reviews and prize checks can continue.

Each phone gets a session; a private recovery code grants access on a second phone without logging out the first. Members should screenshot it privately. Before awarding prizes, officers must personally review potential winners’ photos: a copied reference image may fool the model. Check the live nickname, score and last four characters against the officer list. A code is a bearer credential, not proof of who took a picture.

Attempts are unlimited, three seconds apart per target. Each successful target counts once. The first accepted submission for each target determines the finish order, measured by database insertion order. Rejudging uses that original order so network latency at the AI provider or a slow manual review cannot break ties. A correction supersedes automation, including a response still in flight. The fixed model judges physical identity and viewpoint separately; only two positive decisions count. Uncertainty and service failures leave the photo for an officer. See [judging decision](../hunt/same-judge-throughout-event.adr.md).

Officers can delete targets before or during play. An unanswered target is removed directly. For an answered target, confirm the count of answer records to be removed; if answers changed since that count, the officer must confirm again. Deletion removes the target and answers from the rankings immediately, and the photo sweep removes the underlying files. If a target is removed while a member is submitting, tell them to choose another target.

Visible screens check progress every 28 seconds. Uploads and officer changes refresh the acting screen immediately. Progress checks authenticate every viewer and fetch only that member’s answer history or the officer’s full view. See the [Paid-plan workload and rehearsal](./technical-stack.md#paid-plan-workload).

Only nicknames and scores are shared on the board. Students should avoid faces, name tags and private material. Browser resizing reduces mobile traffic; the Worker independently transcodes and retains only image pixels. Only the owner and officers can fetch a submitted photo. Deleting a participant revokes their sessions and removes submissions. At event end plus 30 days member images become inaccessible, with physical R2 deletion on the next five-minute sweep. Target photos and score records remain. See [operations and provider retention](./technical-stack.md#photo-hunt).

## History

The legacy `lib/exposure/exposure_calculator.js` DOM engine was deleted along with its element-ID contract. Remaining element IDs exist only for label association.

## Runbook

When adding a tool: create the route first and add the catalogue entry with meaningful image alternatives. Available entries are included in the sitemap automatically. Verify unavailable entries stay non-interactive across desktop, tablet, and mobile widths.

When changing the calculator: verify presets and formulas against expected photographic stops, exercise direct input (valid, invalid, out-of-preset), target locking under every lock combination including all-locked, ND compensation with zero, one, and multiple filters, both flash modes after ISO, aperture, and ND changes, and baseline semantics with route remount cleanup. Test at desktop and mobile widths plus 320px and 390px with mouse, touch, keyboard-only navigation, and reduced motion, and confirm no document-level horizontal overflow.

## Change Rule

Update this document only for decision-affecting changes: catalogue contract, math ownership, persistence policy, validation philosophy, compensation strategy, or photo hunt rules. Formula tweaks, preset additions, control wiring, or layout numbers need no doc update.
