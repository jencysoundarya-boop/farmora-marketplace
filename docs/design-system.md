# FARMORA Design System

**Personality:** Premium, Minimal, Natural, Fresh, Friendly, Trustworthy.

## Color Palette

| Token | Name | Hex | Usage |
| --- | --- | --- | --- |
| `forestGreen` | Forest Green | `#234F35` | Headers, primary brand surfaces, high-emphasis titles |
| `primaryGreen` | Primary Green | `#477B50` | Primary CTAs, active tabs, positive indicators |
| `sageGreen` | Sage Green | `#DCE8D5` | Borders, subtle badges, secondary button fill |
| `cream` | Cream | `#F8F8F1` | Highlighted cards, warm natural surface contrast |
| `lightBackground` | Light Background | `#EFF3ED` | Default app and dashboard canvas |
| `darkText` | Dark Text | `#243329` | Primary body copy and headings |
| `accentGold` | Accent Gold | `#E9B95B` | Featured badges, highlights, accent actions |
| `white` | White | `#FFFFFF` | Card backgrounds and text on dark green surfaces |

## Shared Source of Truth

All color, spacing, border radius, and typography tokens are defined in `packages/shared/src/design-tokens.ts` (`@farmora/shared`) and consumed by:

- **Mobile (`apps/mobile/src/theme/farmora.ts`)** and UI primitives (`FarmoraButton`, `FarmoraCard`, `FarmoraBadge`)
- **Admin (`apps/admin/src/app/globals.css`)** via Tailwind CSS v4 `@theme inline` tokens
