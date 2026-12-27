# 0.7.2 scope and contracts

Milestone 0.7.2 (owner feedback, 2026-12-26). Queue: T201, T202, T203, T204 → T205; post-review/source feedback: T206, T207, T208, T209, T210, T211.
The 0.7.2 candidate carries the 0.7.1 Android application and durable saves, with the 0.7.0
game rules and save/replay identities unchanged.

- **T201**: New game uses one simple confirmation (“Start a new game?” / “Are you sure?”)
  instead of the give-up dialog plus result/standings step. Confirm records the give-up once,
  clears the kept match and goes straight to the launcher configure screen (in-game) or the
  fresh game (saved-game launcher replacement); Cancel/Escape preserves the match.
- **T202**: A human cards phase with no playable set passes automatically and never shows
  “Choose or skip cards” or Skip. Real sets keep the sets prompt and Skip; Skip records one
  `skipCards` and placement works immediately. Fixes the reported New game choose/skip loop.
- **T203**: short landscape phones use tighter edges, 44 px controls and a slim left tracker
  of shape/count rows so the map keeps most of the screen. Desktop/tablet layouts stay intact.
- **T204**: phone portrait uses a compact horizontal player strip (one line of map-shape and
  country-count entries, with colour names and card counts in accessible labels/tooltips and
  Resume in the strip while paused) and gives the reclaimed height to the map.
- **T207**: phone portrait turns the tracker into one slim row at ≥390 px (guidance, four
  shape/count entries, and a single 44 px options button opening the existing smaller/larger/hide
  controls), with a tight two-row fallback at ≤389 px; all targets, labels and
  Resume stay available and the map gains the height.
- **T208**: the owner's layout choice of 2026-12-27 (two slim bars in portrait, side rails in
  landscape) replaces the phone trackers of T203, T204 and T207; New game starts the next game
  directly, never paused.
- **T209**: touch tablets get the T208 phone layout, with larger controls and counts.
- **T210**: New game never asks; it replaces T201's confirmation.
- **T211**: on phones and tablets Attack, Move and End turn are always icons.
- **T205**: version 0.7.2, release notes, acceptance protocol, guide/Help/README updates,
  refreshed curated phone capture, pre-release dry run without tagging, and the milestone
  candidate issue. No tag, pre-release or final release.

Out of scope: rule or AI changes, map generators, saves/replays redesign, 0.8 itch.io and
marketing work (#538), Google Play/iOS/synchronization. Physical-device acceptance, milestone
review and publication approval remain owner gates; earlier approvals do not carry over.
