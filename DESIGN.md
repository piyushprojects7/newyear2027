# Design System — New Year Chain Greeting

Extracted from the existing project tokens in `src/styles/index.css` and `index.html`.

## Brand & Tone
- **Concept:** Midnight keepsake & viral friend-to-friend New Year chain loop.
- **Voice:** Warm, personal, concise, celebratory without filler.

## Color Tokens
| Token | Hex / Value | Role |
| --- | --- | --- |
| `--midnight` | `#081124` | Primary deep royal sky canvas |
| `--midnight-soft` | `#0d1a36` | Secondary dark surface gradient |
| `--starlight` | `#f4f6fb` | Primary headline and body text |
| `--starlight-muted` | `rgba(244, 246, 251, 0.78)` | Secondary readable copy |
| `--starlight-dim` | `rgba(244, 246, 251, 0.62)` | Helper labels, hints, URL bar text (AA-safe on dark surfaces) |
| `--champagne` | `#e8c67d` | Primary accent, CTAs, friend name highlight, chain sparks |
| `--champagne-strong` | `#f2d594` | Hover/active champagne accent |
| `--cobalt` | `#4c7dff` | Secondary atmospheric light and chain connectors |
| `--slate-glass` | `rgba(19, 32, 61, 0.68)` | Elevated interactive panel surface |
| `--slate-glass-border` | `rgba(232, 198, 125, 0.22)` | Subtle champagne hairline border |
| `--line-subtle` | `rgba(244, 246, 251, 0.12)` | Hairline dividers and secondary button borders |

## Typography
- **Display (`--font-display`):** `Syne` (600, 700, 800) — Hero title, year, friend name, section headings, wish statement.
- **Body & UI (`--font-body`):** `Plus Jakarta Sans` (400, 500, 600, 700) — Inputs, buttons, chain pills, footer.

## Layout & Spacing
- Mobile-first container: max-width `760px`, safe-area horizontal insets (`max(20px, env(safe-area-inset-left/right))`).
- Radii: `--radius-card: 24px`, `--radius-input: 14px`, `--radius-pill: 999px`.
- Minimum touch target height: `48px–50px` on inputs and buttons; `16px` input font-size to prevent iOS zoom.

## Motion Stack
- **Primary:** Three.js custom GLSL shaders (aurora sky, 4-stage morphing bokeh particles, curved firework light-trails) + GSAP ScrollTrigger (`useGSAP`).
- **Accessibility:** Full `prefers-reduced-motion` fallback (static orbital halo + unhidden text).
