# Design System — Nutrikapz Mobile Prototype

## Colour Palette

| Token | Hex | Usage |
|---|---|---|
| `--orange` | `#F36B35` | Primary brand accent, active nav circle, CTA buttons, revenue card |
| `--orange-deep` | `#EA5827` | Deep accent, logo stem |
| `--peach` | `#FCE8DD` | Icon badge backgrounds, soft highlights |
| `--bg` | `#F7F7F5` | Warm off-white app canvas |
| `--surface` | `#FFFFFF` | Cards, list rows, inputs |
| `--text` | `#202020` | Primary typography |
| `--text-muted` | `#8A8A8A` | Subtitles, labels |
| `--divider` | `#EAEAEA` | Subtle 1px borders and separators |
| `--success` | `#29966B` | Paid status, positive profit/income |
| `--error` | `#DC4545` | Due/Unpaid status, low stock alerts |
| `--nav-bg` | `#181818` | Floating black pill bottom navigation |

## Layout & Navigation

- **Floating Pill Navigation**: Fixed near bottom with safe-area padding, 5 primary tabs (`Home`, `Sales`, `Stock`, `Customers`, `More`), active `#F36B35` pill highlight.
- **Bottom Sheets**: All creation/detail forms slide up in animated bottom sheets; no browser-native `alert()`, `confirm()`, or `prompt()`.
- **Responsive Breakpoints**: Tested at `320px`, `360px`, `375px`, `390px`, `412px`, `430px`, and `768px` with zero horizontal overflow.
