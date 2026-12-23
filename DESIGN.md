# Design System — New Year 2027 Editorial Keepsake

Fresh daylight-editorial redesign replacing the dark-blue/gold glass layout.

## Brand & Tone
- **Concept:** Gallery-grade modern New Year postcard — tactile, sunlit, kinetic, and effortless to share.
- **Voice:** Warm, crisp, personal, zero fluff.

## Color Tokens
| Token | Hex / Value | Role |
| --- | --- | --- |
| `--paper` | `#f5f6fa` | Primary porcelain light canvas |
| `--surface` | `#ffffff` | Clean studio sheet & postcard preview surface |
| `--ink` | `#0f1219` | Primary obsidian ink headlines and CTAs |
| `--ink-soft` | `#434b5c` | Secondary body copy |
| `--ink-muted` | `#667085` | Labels, hints, and helper text |
| `--cobalt` | `#1d4ed8` | Primary celebratory accent (friend name, active highlights) |
| `--cobalt-dark` | `#1e40af` | Hover state |
| `--rose` | `#e11d48` | Secondary warm spark accent in 3D confetti & live details |
| `--gold` | `#d9a441` | Metallic foil ribbon highlight in 3D scene |
| `--rule` | `rgba(15, 18, 25, 0.11)` | Crisp architectural hairline borders |

## Typography
- **Display (`--font-display`):** `Fraunces` (optical-size variable serif, upright & italic) — Hero greeting, friend name, editorial pull-quote, postcard preview.
- **Body & UI (`--font-body`):** `DM Sans` (400–700) — Navigation, marquee, form inputs, buttons, footer.

## Layout & Spacing
- Asymmetric editorial layout (`max-width: 1120px` desktop, fluid mobile-first `390px` stack).
- Full-bleed obsidian marquee band dividing hero and wish spread.
- Split 2-column share studio: form sheet on left, live physical postcard preview on right.
- Minimum touch target height: `48px–52px`; `16px` input font size to prevent iOS zoom.

## Motion Stack
- **Primary:** Three.js daylight 3D studio scene (floating sculptural glass & metallic foil ribbons + drifting instanced confetti petals responding to scroll & pointer) + GSAP ScrollTrigger (`useGSAP`).
- **Accessibility:** Full `prefers-reduced-motion` fallback (static soft gradient & unhidden copy).
