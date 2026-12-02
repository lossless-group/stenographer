---
title: "Docs Claim LFM Links Transcript Timestamps, but It Doesn't Yet"
lede: "The README and a code comment say a :::transcript block becomes a timestamp-linked player on Astro Knots sites. No LFM release or site does that today."
date_created: 2026-11-22
date_modified: 2026-12-02
status: Resolved
site_uuid: da2454bf-586d-4885-adc1-c5f36949d1dd
hex_code: gum4r4
authors:
  - Michael Staton
augmented_with:
  - Claude Code on Claude Opus 5.5
tags: [Documentation, Transcripts, LFM, Drift]
type: Issues
---

# Docs Claim LFM Links Transcript Timestamps, but It Doesn't Yet

**Resolved 2026-12-02 in 0.2.0:** the README, the code comment, and the same claim in the settings tab were reworded. Restore the stronger wording when the LFM spec ships.

## The problem

Stenographer writes transcripts as an LFM `:::transcript` block (`src/transcript/lfm.ts`). Two places describe what LFM does with that block, and neither is true yet:

1. **`README.md`, "Why care?" section:** "the exact same file reads cleanly as plain markdown in any editor *and* hydrates into an interactive, timestamp-linked player when published through an Astro Knots site."
2. **`src/transcript/lfm.ts`, the comment on `formatTimestamp`:** "`[HH:MM:SS]`, or `[MM:SS]` under an hour — both trigger LFM timestamp linking."

## What was checked (2026-11-22)

- "transcript" appears nowhere in `lfm/src`, its tests or its docs, or in `astro-knots/packages/lfm`.
- No Astro Knots site has a transcript component.
- The block does render as plain text, so nothing is broken. The docs just promise more than exists.

## The fix

Reword both lines so they describe the plan, not a shipped feature, and link the LFM spec that would build it: [Maintain Transcript Blocks and Dialog Embeds](https://github.com/lossless-group/lfm/blob/development/context-v/specs/Maintain-Transcript-Blocks-and-Dialog-Embeds.md).

Suggested wording:

- README: "…reads cleanly as plain markdown in any editor. LFM support for it, with timestamp links to the source and quotable moments, is specified but not built yet (see the LFM spec)."
- `lfm.ts`: "`[HH:MM:SS]`, or `[MM:SS]` under an hour. LFM's planned `:::transcript` support will read both forms."

When the LFM spec ships, revert to the stronger wording and close this issue.

## Related

- [Common Dialog and Caption File Formats](../notes/Common-Dialog-and-Caption-File-Formats.md)
- The LFM spec above, which also suggests copying real notes from `lossless-content/sources/Transcripts/` as test fixtures, since Stenographer has none.
