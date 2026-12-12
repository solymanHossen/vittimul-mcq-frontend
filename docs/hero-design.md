# Landing page design

The hero and header are tailored to students arriving from [Vittimul | ভিত্তিমূল on YouTube](https://www.youtube.com/@Bhittimul). The channel describes concept-led learning in Bengali language and literature, ICT, mathematics and competitive exam preparation. The site continues that journey through MCQ practice, explanations, exams and progress tracking.

The Bengali headline reads “ক্লাসে শিখুন। নিজেকে যাচাই করুন।” The primary action opens the question bank so students can find questions related to their class. The secondary action opens the real YouTube channel in a new tab. A quieter exam action provides a direct route to assessment. The image card links to classes, MCQ practice and analytics; it does not claim a selected video or class-specific question collection exists.

The header provides practice, exams, question bank, the YouTube channel, theme switching and account actions, with a mobile sheet. Header and hero use Tailwind’s standard `container mx-auto px-4 sm:px-6 lg:px-8`, matching the existing landing sections. The two-column hero starts at the medium breakpoint, with text left and photograph right. Small screens stack naturally.

This revision uses Tailwind utilities and shadcn Button, Badge, Card and Sheet. It adds no CSS rules or hardcoded colors to `app/globals.css`. Semantic theme tokens drive the radial accent, surfaces, text, borders, buttons and dark mode.

The fictional student photograph was created with the built-in imagegen tool and encoded as WebP. The original generated image is preserved. The project asset is `public/images/students-learning-together.webp` (1672 × 941, about 161 KiB). Next Image supplies responsive sizing and a blur placeholder.

## Final image prompt

Use case: photorealistic-natural. Asset type: wide website hero photograph for Vittimul MCQ, a Bangladeshi online exam preparation platform. Primary request: candid, refined editorial photograph of one young adult Bangladeshi man and one young adult Bangladeshi woman studying together at a pale desk in a bright modern university library. Both students are equal visual subjects, dressed in tasteful everyday campus clothes, with a laptop and open notebooks, discussing a practice question warmly and attentively. Composition: landscape 16:9, medium-wide waist-up scene, both full faces clearly visible near center, man on left and woman on right, natural unposed gestures, enough breathing room around them for responsive cropping. Clean uncluttered airy library interior with soft windows and restrained pale blue and warm neutral accents, real skin texture, realistic hands. Optimistic, calm, intelligent and welcoming. High-quality contemporary education campaign photography. No text, no logos, no watermarks, no UI, no decorative overlays. This is a photo only, not a website mockup.

## Validation

Review includes responsive container alignment, image loading and cropping, Bengali text, light/dark mode, mobile navigation, channel destinations and protected-page sign-in callbacks. TypeScript, lint, component tests and the production build are checked.
