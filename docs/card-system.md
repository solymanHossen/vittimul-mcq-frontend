# Shared card system

Cards across public pages, student workspaces and admin screens share the surface tokens in `components/ui/card-styles.ts`. The Card and StatCard primitives and the exam-card layout consume the same tokens.

- Surface: semantic elevated background, 16px corners, quiet border and subtle shadow in both themes.
- Interaction: existing interactive cards opt into a consistent border/shadow hover state with reduced-motion support. Static panels stay quiet.
- Layout: standard content cards use 16px padding, increasing to 20px where appropriate. Compact statistics and full-width table/media frames keep their own padding and scrolling.
- Typography: CardTitle and section headings inside migrated cards use strong weights. Secondary labels remain quieter.
- Status: selected plans, live exams, correctness, category colors and other semantic accents remain local overrides.

Prefer the composed Card primitive (`CardHeader`, `CardTitle`, `CardContent`, `CardFooter`), with `size="sm"` for dense content. `interactive` adds only a visual hover treatment; navigation and actions still need semantic links or buttons.

For existing article/section wrappers, combine `CARD_SURFACE_CLASS` with layout classes using `cn()`. Add `CARD_INTERACTIVE_CLASS` only when the card already has an interaction. The exam-specific stats and responsive actions are kept in `components/platform/exam-card-styles.ts`.

Dialogs, menus, form inputs, navigation controls and answer-selection states use their own component rules. Avoid blanket CSS selectors that restyle every rounded element. API contracts, state logic, data and action handlers are independent of these visual tokens.
