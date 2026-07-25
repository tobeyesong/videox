# VideoX frontend design stack

Use this stack by default for future VideoX frontend work:

1. **Taste (`design-taste-frontend`)** — set the visual thesis, reject generic AI patterns, and keep the product distinctive.
2. **Make Interfaces Feel Better (`make-interfaces-feel-better`)** — refine type, surfaces, icons, hit areas, motion, and performance details.
3. **Emil Design Engineering (`emil-design-eng`)** — make interactions responsive, purposeful, interruptible, and restrained.

## VideoX design read

VideoX is a creator-first video system with the atmosphere of an editorial screening room and the precision of a production console.

- Dark graphite foundation, projector-white type, and one signal-coral accent
- Content-led, asymmetric layouts with compact utility controls
- Video and pipeline state are the hierarchy; decoration stays subordinate
- Pressable controls use subtle `scale(0.96)` feedback
- Motion stays below 300ms, uses explicit properties, and honors reduced motion
- Image edges use a neutral white 10% inset outline
- Mobile layouts preserve every core action with touch-safe targets

## Implementation bar

Before shipping frontend changes:

- Run lint and a production build
- Check the home, empty, error, upload, queue, and watch states
- Test narrow mobile, tablet, desktop, keyboard focus, and reduced motion
- Reject generic gradients, excessive rounded cards, decorative pills, and motion without purpose
