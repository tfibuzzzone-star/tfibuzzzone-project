# TBZ design system

Version 0.1 · 6 December 2026. Shared by the website and all apps. Tokens live in `platform/shared/src/theme.ts`; change them there, not in screens.

## Principles

1. **The film is the hero.** Artwork, trailer and title lead every screen; interface chrome stays quiet.
2. **One clear next step.** Each screen has one primary action, always visible.
3. **Honest and calm.** Real availability, full price, plain words, no countdown pressure beyond a real seat hold.
4. **Feels instant.** Skeletons instead of spinners, optimistic seat selection, prefetch the next screen.
5. **Everyone can book.** Accessible by default, Telugu and English equally polished.

## Colour (dark cinematic theme)

| Token | Value | Use |
|---|---|---|
| `bg` | `#07080C` | App background |
| `surface` | `#11131A` | Cards, sheets |
| `surfaceRaised` | `#1A1D27` | Raised cards, inputs |
| `line` | `#2A2E3B` | Dividers, outlines |
| `text` | `#F5F3EE` | Primary text |
| `textMuted` | `#A3A7B4` | Secondary text (≥ 4.5:1 on `bg`) |
| `gold` | `#D4AF37` | Brand accent, primary buttons, selected seats |
| `goldSoft` | `#F0D78A` | Highlights on dark |
| `seatFree` | `#2B3142` | Available seat fill |
| `seatHeld` | `#6B5A2A` | Held by someone else |
| `seatTaken` | `#1B1E27` with diagonal hatch | Booked or blocked (never colour alone) |
| `success` | `#3CCB8B` | Confirmations |
| `warning` | `#F2B84B` | Filling fast, hold ending |
| `danger` | `#FF6B6B` | Errors |

Premium seat tiers use gold outlines of different weights plus a text label, never colour alone.

## Type

- Latin: **Inter** (400, 600, 700, 800). Telugu: **Noto Sans Telugu** (400, 600, 700).
- Scale (px): 12 · 14 · 16 · 19 · 24 · 30 · 40 · 56. Line height 1.2 for headings, 1.5 for text.
- Headlines 700–800, tight tracking (−0.01em to −0.02em). Telugu headings use 700 with normal tracking.

## Space, shape, motion

- Spacing scale: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64. Side gutters 16 on phones, 24 on tablets, 32+ on desktop.
- Radius: 8 (inputs, chips), 14 (cards), 22 (sheets), seats 6 top / 3 bottom.
- Motion: 150 ms for taps, 250 ms for sheets, spring for seat select; respect reduced-motion settings.
- Touch targets at least 44 × 44 px; the seat map zooms so seats reach that size.

## Core components

App bar · hero carousel · poster card · chip filter · date strip · showtime button (with availability state) · seat map (pinch-zoom, legend, screen arc) · seat-view panel (3D) · sticky booking bar · bottom sheet · ticket card (QR) · toast · skeleton · empty state · error state with recovery action.
