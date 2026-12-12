# Vittimul interface system

The public website, authentication flows, student workspace and administration use one theme in `app/globals.css`. `:root` defines light mode; `.dark` changes the same roles for dark mode. Components must use semantic Tailwind utilities instead of color literals or named palette utilities.

| Role | Utilities | Purpose |
| --- | --- | --- |
| Page | bg-background, text-foreground | App canvas and main copy |
| Surface | bg-card, text-card-foreground | Cards, forms and content panels |
| Overlay surface | bg-popover, text-popover-foreground | Menus and floating panels |
| Primary action | bg-primary, text-primary-foreground | Main actions |
| Selection | bg-accent, text-accent-foreground | Selected navigation and options |
| Supporting copy | text-muted-foreground | Descriptions and metadata |
| Status | success, warning, destructive with their subtle surfaces | Results and feedback |
| Boundaries | border-border, border-input, ring-ring | Dividers, controls and keyboard focus |
| Scrim | bg-overlay with opacity | Dialog and sheet backdrops |
| Brand artwork | fill-brand-google-* | The Google sign-in icon |

Google Sans is self-hosted through `next/font` with Latin and Bengali subsets. `study-copy` gives questions and explanations a 1.8 line height and normal tracking. Geist Mono is reserved for numeric/timing contexts.

Use PageHeader for one main heading per workspace page, Card composition for surfaces, StatCard for metrics, Field primitives for form groups, and EmptyState/Skeleton for honest empty/loading states. Keep production data distinct from placeholders. Landing exam schedules come from the public exam API.

The admin rail links to validated `?tab=` destinations. Mobile uses the sheet and tabs; desktop uses the persistent rail. Existing server role guards remain authoritative. Theme changes also update the browser theme color from the CSS background token.
