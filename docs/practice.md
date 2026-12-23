# Practice and spaced review

The `/practice` entry page shares the dashboard’s large typography, short labels, rounded panels and direct actions. My Decks is the default. Review and Saved remain inline views. Existing `mode`, `deck` and `view` URL entry points are retained.

The library shows today’s real review queue, four smart review sets, personal deck/card totals and searchable deck cards. Start review opens the global queue; Study opens a personal deck directly. Empty decks lead to Add card or Import MCQs, while the deck title/manage action opens its card library. Deck creation, starter names, editing and deletion confirmation are preserved.

The review flow is choose an option or reveal the answer, inspect the explanation, then rate Again/Hard/Good/Easy. Again requeues the card inside the session; other ratings advance it. Interval previews, saved questions, adding MCQs to decks, subject/category filters, completion statistics and error recovery remain connected to the existing APIs. Custom flashcards retain manual editing and front/back content.

Active sessions do not poll or refetch on browser focus/reconnect, which would reset their queues. Library counts can refresh every minute, via Refresh, or when returning from review. Pending and repeated rating requests are guarded. Shortcuts ignore editable inputs, overlays, held keys and focused native controls; ratings require a revealed answer. Live-exam locks hide the review UI and block shortcuts.

Loading shells, no-results recovery, empty libraries, completed queues and request failures have explicit states. Layouts adapt to narrow screens and use the app’s light/dark theme tokens. Changes are scoped to practice components and its page fallback.
