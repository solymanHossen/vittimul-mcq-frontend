# Home page design

Bhittimul is positioned as a broad Bengali learning and preparation platform: job exams, university/medical admission and subject-based learning. YouTube is an optional learning channel rather than the only route into the product. Homepage metadata reflects the broader identity without changing metadata for other routes.

The hero reads “শিখুন নিজের মতো। এগিয়ে যান লক্ষ্যে।” Text stays on the left and a new editorial two-student photograph stays on the right from the medium breakpoint. A small client-side shadcn Tabs explorer provides three goals: চাকরি opens exams, ভর্তি opens the question bank, and নতুন শেখা opens study materials. Each selection changes its guidance and destination without navigating, scrolling or forcing focus. The sample MCQ anchor remains available for every goal. The photograph and headline remain static while selecting goals, avoiding image reloads and keeping the layout steady.

The photograph has a generous rounded frame, a semantic corner glow, and a layered caption showing reading, practice and progress. The caption represents the learning process; it does not display fabricated student performance. The server-rendered hero contains the image and static copy; only the goal explorer needs client interactivity. Native Radix keyboard support is preserved.

The page has a single goal selector in the hero. Below it, each section has a different purpose: a searchable subject directory for topic practice, an exam-index question bank, an interactive guest demo, the published exam schedule, post-exam analysis/revision and a study-material link, then FAQ and the navigation footer. YouTube is a supporting link within the study-material area. Duplicate goal tabs, the repeated three-step routine, generic feature cards and the second large hero-like account banner were removed. All copy uses Bengali with comfortable line height. No student counts, success guarantees, pricing promises or fabricated progress data are displayed.

Every section, hero, header and footer uses Tailwind’s standard `container mx-auto px-4 sm:px-6 lg:px-8`. Styles use Tailwind utilities, existing semantic theme tokens and shadcn components. This revision makes no changes to `app/globals.css` and adds no raw component colors. Light/dark mode shares the existing global theme.

Goal links point to existing exams, question bank and study-material routes. Specific question-bank entries use the supported `q` search parameter. Protected-page callbacks preserve the destination after sign-in. The exam widget retains real public API data and handles loading, unavailable schedules and empty schedules. The guest quiz begins its timer only after a choice, explains answers, stops repeated scoring and offers a three-question completion/reset flow.

The new fictional student photograph was created with the built-in imagegen tool and encoded as WebP. The original generated PNG and previous image are preserved. The active project asset is `public/images/students-learning-premium.webp` (1440 × 1080, about 160 KiB). Next Image supplies responsive sizing, a blur placeholder and preload. The asset is local to the project.

## Final image prompt

Use case: photorealistic-natural. Asset type: premium editorial hero photograph for Bhittimul, a Bengali learning and exam preparation platform covering jobs, university admission and subject learning. Create a NEW photograph, not a website mockup. Two fictional young adult Bangladeshi students, one woman and one man, around age 22-25, thoughtfully studying together at a clean pale oak desk in a beautifully calm contemporary campus study studio. The woman wears an elegant simple pale blue cotton salwar kameez with an understated dupatta, the man a natural deep navy casual overshirt. Both have believable natural faces, individual features, relaxed attentive expressions and real skin texture. They are discussing an open notebook beside a small silver laptop, one holding a pencil naturally. A few books, no clutter. Medium environmental portrait, landscape 4:3 composition, BOTH people equally prominent with both whole heads comfortably inside the CENTRAL 70% of the image, enough space around their heads for responsive cropping. Soft daylight from the side, neutral luminous interior, subtly blurred shelves and an architectural pale blue wall, editorial art direction, authentic Bangladesh student life, sophisticated quiet confidence, natural colors and rich but gentle contrast. Both faces crisp, tactile paper and fabric, subtle photographic depth, very high quality. Do not place foreground objects in front of faces. No text, logos, watermarks, numbers, screens with readable content, UI, badges, charts or other graphics. Avoid stock-photo overacting, extreme smiles, plastic skin, excessive bokeh, staged handshakes, distorted hands, dramatic saturation or glitter.

## Validation

Review covers 320px through 1920px, container alignment, image loading, Bengali headings, light/dark mode, mobile navigation, section links, quiz selection/explanation/completion/reset, FAQ interaction and authentication callbacks. Hero checks also cover all three goal destinations, pointer/keyboard selection, stable heights and selected-goal sign-in callbacks. Component tests cover the goal explorer alongside quiz timing, scoring and completion; TypeScript, lint and production build are checked.

## Lower-page structure

The repeated client-side `LandingPathExplorer` was removed. `LandingSubjectDirectory` is a server component with a native GET search and eight curated subject links using the supported quick-practice `q` parameter. The question-bank section uses a different editorial split layout and four exam-index rows, including bank recruitment. The working MCQ demo and real published-exam API remain intact. Results analysis and revision appear together as post-exam actions; the study-material panel and supporting YouTube link cover returning to unclear concepts. FAQ is reduced to four practical questions. The page-level account banner has been removed; account navigation remains in the header and footer. All existing section anchors remain valid.

Browser validation covers all page sections at 320–1920px, only one goal tablist, subject and exam query destinations, subject-search sign-in callbacks, quiz feedback, FAQ, mobile navigation and dark mode. No new client-only code, CSS rules or hardcoded colors were needed for the lower-page revision.

## Calm student-facing surfaces

The requested blue registration banner is removed entirely. Subject glyphs use the existing accent, success-subtle, warning-subtle and secondary theme tokens for gentle visual distinction, with a soft search panel and quiet card surfaces. MCQ and revision areas use restrained semantic tints. Titles directly explain each action, while the duplicate demo badge and session-detail paragraph have been removed. Global CSS and raw color values remain untouched.

## Search, review panel, footer and FAQ

The subject input and search button share a 48px height and aligned center line. The input uses the semantic card surface and a quiet border; the button shows a text label on wider screens and keeps its accessible label on small screens. The review section combines analysis, revision and study materials in one bordered panel with a subtle internal surface change. The footer scopes the existing `.dark` semantic theme locally, giving it a consistent deep background and readable muted links in both page themes without adding raw colors or global CSS.

FAQ uses the shadcn Radix Accordion (added via CLI). A single question opens at a time, with keyboard navigation, linked trigger/content semantics, a rotating chevron and 280ms height animation on open and close. Reduced-motion preferences disable both content animation and chevron transition. The component was reviewed after generation; the content uses intrinsic inner height so animation measurements remain stable.

## Footer refinement

The footer uses a quiet accent glow over its locally scoped deep theme, a distinct brand row and a single real YouTube channel link. Study, preparation and connection navigation remain grouped below the brand row with 44px link targets. A compact mission statement describes the platform; the bottom row has copyright and a native back-to-content anchor. No registration banner, invented social links or raw colors were introduced.
