# Home page design

Bhittimul is positioned as a broad Bengali learning and preparation platform: job exams, university/medical admission and subject-based learning. YouTube is an optional learning channel rather than the only route into the product. Homepage metadata reflects the broader identity without changing metadata for other routes.

The hero reads “ভিত মজবুত হোক। লক্ষ্য কাছে আসুক।” Text stays on the left and the two-student photograph stays on the right from the medium breakpoint. Primary actions create an account and explore learning goals; a quiet demo link lets guests try MCQ practice before signing in. The image card links to materials, question practice and analytics.

The complete page includes three learning paths, a question-bank and study-tool section, an interactive guest demo, three practical study steps, published live exams, the supporting YouTube channel, an FAQ, account actions and a full navigation footer. All copy uses Bengali with comfortable line height. No student counts, success guarantees, pricing promises or fabricated progress data are displayed.

Every section, hero, header and footer uses Tailwind’s standard `container mx-auto px-4 sm:px-6 lg:px-8`. Styles use Tailwind utilities, existing semantic theme tokens and shadcn components. This revision makes no changes to `app/globals.css` and adds no raw component colors. Light/dark mode shares the existing global theme.

Goal links point to existing exams, question bank and study-material routes. Specific question-bank entries use the supported `q` search parameter. Protected-page callbacks preserve the destination after sign-in. The exam widget retains real public API data and handles loading, unavailable schedules and empty schedules. The guest quiz begins its timer only after a choice, explains answers, stops repeated scoring and offers a three-question completion/reset flow.

The fictional student photograph was created with the built-in imagegen tool and encoded as WebP. The original generated image is preserved. The project asset is `public/images/students-learning-together.webp` (1672 × 941, about 161 KiB). Next Image supplies responsive sizing and a blur placeholder.

## Final image prompt

Use case: photorealistic-natural. Asset type: wide website hero photograph for Vittimul MCQ, a Bangladeshi online exam preparation platform. Primary request: candid, refined editorial photograph of one young adult Bangladeshi man and one young adult Bangladeshi woman studying together at a pale desk in a bright modern university library. Both students are equal visual subjects, dressed in tasteful everyday campus clothes, with a laptop and open notebooks, discussing a practice question warmly and attentively. Composition: landscape 16:9, medium-wide waist-up scene, both full faces clearly visible near center, man on left and woman on right, natural unposed gestures, enough breathing room around them for responsive cropping. Clean uncluttered airy library interior with soft windows and restrained pale blue and warm neutral accents, real skin texture, realistic hands. Optimistic, calm, intelligent and welcoming. High-quality contemporary education campaign photography. No text, no logos, no watermarks, no UI, no decorative overlays. This is a photo only, not a website mockup.

## Validation

Review covers 320px through 1920px, container alignment, image loading, Bengali headings, light/dark mode, mobile navigation, section links, quiz selection/explanation/completion/reset, FAQ interaction and authentication callbacks. Component tests include timing, scoring and completion behavior; TypeScript, lint and production build are checked.
