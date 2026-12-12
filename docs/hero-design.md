# Landing page design

The header, hero, every landing section and footer share `landing-container` in `app/globals.css`. It applies Tailwind's standard `container mx-auto px-4 sm:px-6 lg:px-8`; no custom fixed maximum width is used.

The hero combines one exam-track label, a large two-line headline, short product description, two actions, and a panoramic photograph. Soft corner light uses semantic gradient tokens defined in `:root` and `.dark`, with reduced intensity in dark mode. There is no search widget or decorative animation.

Reusable landing typography utilities define the hierarchy: `landing-display` scales from 40px to 96px, `landing-title` from 32px to 56px, and `landing-lead` from 18px to 20px. Tracks, study steps, live practice, the published exam schedule, learning tools, FAQ and final account action use the same readable hierarchy and responsive spacing.

The fictional student photograph was created with the built-in imagegen tool and encoded as WebP. The original generated image is preserved. The project asset is `public/images/students-learning-together.webp` (1672 × 941, about 161 KiB). Next Image supplies responsive sizing and a blur placeholder.

## Final image prompt

Use case: photorealistic-natural. Asset type: wide website hero photograph for Vittimul MCQ, a Bangladeshi online exam preparation platform. Primary request: candid, refined editorial photograph of one young adult Bangladeshi man and one young adult Bangladeshi woman studying together at a pale desk in a bright modern university library. Both students are equal visual subjects, dressed in tasteful everyday campus clothes, with a laptop and open notebooks, discussing a practice question warmly and attentively. Composition: landscape 16:9, medium-wide waist-up scene, both full faces clearly visible near center, man on left and woman on right, natural unposed gestures, enough breathing room around them for responsive cropping. Clean uncluttered airy library interior with soft windows and restrained pale blue and warm neutral accents, real skin texture, realistic hands. Optimistic, calm, intelligent and welcoming. High-quality contemporary education campaign photography. No text, no logos, no watermarks, no UI, no decorative overlays. This is a photo only, not a website mockup.

## Validation

Browser review covers 320px through 1920px, standard aligned container frames, light/dark gradients, image loading, larger typography, mobile navigation, live-practice links and FAQ disclosure. TypeScript, lint, the 19 component tests and production build are also checked.
