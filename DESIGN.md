# Design: BabyDiary workspace

One brand, "Dusk & Lullaby", across every platform. Each platform has its own design file for its layouts and components.

| Platform | Design file | Status |
|---|---|---|
| Mobile app (iOS, Android) | [`mobile/DESIGN.md`](mobile/DESIGN.md) | In use: **source of truth for the brand tokens** (colors §2, type §3, spacing and radii §4, motion §6, anti-patterns §8) |
| Website and blog | [`web/DESIGN.md`](web/DESIGN.md) | Draft |
| Admin portal | [`admin/DESIGN.md`](admin/DESIGN.md) | Draft |
| Backend API | [`backend/DESIGN.md`](backend/DESIGN.md) | Draft (API and data design, no UI) |

Visual reference for all UI: [`docs/babydiary_dusk_lullaby_design_system_ui_component_kit.html`](docs/babydiary_dusk_lullaby_design_system_ui_component_kit.html).

## Rules shared by every platform
- Colors, type and spacing come from the tokens in `mobile/DESIGN.md` §2–4. Web and admin copy them into CSS custom properties with the same names (`--bg`, `--surface`, `--accent`, …). A token changes in `mobile/DESIGN.md` first.
- Both modes: Dusk (dark) and Dawn (light), following the system setting.
- Zero-guilt tone (`mobile/DESIGN.md` §1, §8): no streaks, no missed-day warnings, no alarm red outside real errors.
- Accessibility: WCAG 2.2 AA contrast, visible focus, 48 px touch targets on touch screens.
- User-facing text in six languages (en, vi, es, ja, ko, zh-Hans). The admin portal is English only.
