# Task-first interface and localization

## Design basis
- [Apple Human Interface Guidelines: Layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Typography](https://developer.apple.com/design/human-interface-guidelines/typography), [Motion](https://developer.apple.com/design/human-interface-guidelines/motion) and [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility): clear hierarchy, safe areas, accessible controls, purposeful feedback.
- [Nielsen Norman Group: Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/) and [The Role of Animation and Motion in UX](https://www.nngroup.com/articles/animation-purpose-ux/): show primary work first, disclose secondary explanation when requested, avoid decorative delay.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/): reflow, contrast, keyboard focus, target size, status messages. Reduce-motion support is retained. This is a design baseline, not a claim of audited WCAG conformance.
- [Smartphone app aesthetics influence users' experience and performance](https://doi.org/10.3389/fpsyg.2023.1113842) (2023): interface aesthetics can affect perceived usability and performance; this does not establish a universally optimal layout or prove TrainSync's usability.

## Implementation
Functional headings replace promotional slogans. Cards use shared surfaces and typography. Feedback uses actual request state rather than a timed sequence claiming internal steps. Motion is brief and tied to interaction; 140ms is a product choice, not a scientific optimum. Existing 16px form inputs and safe-area tab bar remain.

All 65 catalog entries have separately authored Russian and Latvian display names. Canonical keys, stored names, Garmin mappings, progression and numeric prescriptions remain unchanged. Some Latvian terminology is descriptive where no established short name is available. Labels are not an anatomical or clinical validation. Common date formats and counts use locale-specific Intl APIs. New AI-generated text is requested in the selected language without changing schema enums.

## Verification still required
Actual mobile Safari and VoiceOver, 320px reflow, contrast measurement, keyboard appearance, all authenticated screens and generated output, user-task observation. Existing free-form program names, adjustment reasons, medical/scientific descriptions and personal notes may remain in their original language; arbitrary stored text is not silently rewritten. No claim of full translation coverage or scientific validation of the interface. Use real-device usability tests: time to start workout, log set, find history, change language; record errors and completion rate.
