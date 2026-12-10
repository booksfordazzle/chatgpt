# Philosophy surface

Route: /philosophy.html. Mode: Experience with a Persuade close. Preserve the established black/ivory/olive palette, Google Sans, real product assets and main navigation.

User-pinned direction: five cinematic scenes — origin, complexity, return, two core materials, manifesto. Signature: scroll-driven subtraction, in which a crowd of photographic bottles builds then disappears into black, leaving the two core material names. The materials scene crossfades tallow and Chios mastic; these are two core materials within the actual five-ingredient formulation, not a claim that the product has only two ingredients. Preserve that explicit distinction in the scene copy. The manifesto returns to the actual product tin and links to the existing homepage waitlist.

First viewport: a side-lit classical marble fragment on the right; large Greek title and one short origin statement on the left. Reading order and full content remain visible without motion/JavaScript. No auto-scrolling or scroll interception. No new efficacy, historical or laboratory claims are needed to make this story work.

The marble bust and unbranded illustrative bottle are generated assets; their provenance is recorded in `public/assets/philosophy/provenance.json`. Keep the existing product and ingredient photographs as the factual product imagery. Do not present the bust as an archival artifact or the bottle as a competitor product.

Motion is progressive enhancement: the static CSS presents every scene and both material panels in reading order. JavaScript adds the motion class only when reduced motion is off; preference changes restore the static presentation. Native scene anchors remain keyboard-accessible. Scroll and resize events schedule animation frames only when needed, with no perpetual animation loop. Keep text legible over imagery, including the dark backing behind the subtraction scroll hint, and leave room above the fixed scene navigation.

Only the philosophy route receives the cinematic story styles; other routes receive the added navigation link and a responsive menu adjustment.

The owner-supplied ancestral manifesto is distributed through the five scenes: Hippocrates/Dioscorides in the origin, modern complexity and essentials in subtraction, traditional preparation in return, tallow/mastic descriptions in materials, contemporary philosophy in the final product scene. Do not repeat this copy as an article-style appendix.

Latest owner revision: remove the entire two-materials panel scene and its composition note, remove the origin scroll link and subtraction hints, and use four scene-navigation links. Final headline is “Η εξέλιξη είναι αφαίρεση.” Ingredient link is removed from the shared menu only; the homepage ingredient section stays. Owner ZIP photographs are now installed unchanged: return-marble.png in the return scene and evolution-balm.png in the final manifesto scene. Keep the scene copy, layout and transitions fixed when replacing these backgrounds.

Frame return and manifesto photographs to the right and keep scroll-reading copy on the left, over pure black negative space. On narrow screens, preserve a narrower black reading column with the photograph visible on the right.

The final manifesto action is positioned over the quiet balm area on the right; on mobile it sits on a dedicated image area below the text. Preserve the authored break between the two final evolution statements.

Current owner revision: extend the sticky-frame language of the complexity section to origin and manifesto with scroll-scenes.css/js. Origin reveals the ancient-care imagery; manifesto resolves toward the balm and the launch action. Preserve all copy, the authored breaks and paragraph pause, and the existing complexity bottle animation. Static/reduced-motion/small-height views must keep the whole text and action readable. Shared compact navigation contains the flag in the right-aligned narrow dropdown, with Menu in both languages; launch CTAs now say Let me in!.

Latest owner layout refinement: retain the three scenes, copy and assets, but add generous chapter pauses and alternate origin text-left/image-right with manifesto image-left/text-right. Place photography beside the reading columns rather than behind text. On mobile, use a single column in the same authored reading order (origin copy then image; manifesto image then copy), with natural scrolling for stacked/short screens. Keep the existing complexity choreography and desktop sticky chapter enhancement. Route-specific rhythm lives in public/philosophy-rhythm.css in both languages.

Preview baseline correction: the Greek Story must retain the previously released `codex/release-story-bold-copy` version, including its compact layout, portrait photographs, bold narrative and signature. The bilingual integration branch alone contains an older Story and must not be used as evidence of the latest approved appearance. Philosophy refinements must preserve that released Story.

Latest owner scroll refinement: Philosophy uses natural content-height scrolling at every breakpoint. Remove its scroll-scenes.js inclusion and opt out of the pinned bottle/chapter choreography with data-natural-scroll; keep the chapter gaps and alternating imagery. Native chapter anchors remain available. History must not be changed by this refinement.

Latest owner effect refinement: split complexity and essentials into two consecutive content-height screens. Only the complexity screen carries the white bottle effect; only essentials carries the same scroll-responsive peripheral composition using the owner's black tin JPEG from the ZIP. Keep the product file unchanged, using a cylindrical SVG clip in the UI to remove its studio background; do not use a generated/redesigned label. No sticky runway or autoplay loop is added. Effects respond to passive scroll/resize events only; reduced-motion/no-JS views remain static and readable. The rest of Philosophy and the preserved Greek Story are unchanged.

Latest owner motion correction: the two product screens use the earlier staggered gather/assembly followed by outward scatter and blur, rather than a subtle drift. Apply that choreography independently to white bottles on complexity and original black tins on essentials, and nowhere else. Text remains visible; normal scrolling, event-only rendering, static reduced-motion/no-JS states and the preserved Story stay intact.

Deployment CSP correction: author all sprite positions/rotation/scale in external philosophy-effects.css, never inline style attributes. Read poses with getComputedStyle; CSSOM animation updates remain allowed. Browser regression tests must apply the deployed style-src self policy and catch CSP errors, collapsed positions and missing transforms. Do not relax the security headers.

Owner CTA refinement (2026-12-10): the Greek manifesto launch button says “Βάλε με”, preserving its existing waitlist destination and visual treatment. Unified preview starts from the current codex/bilingual-site integration, including Story/Philosophy PR #59 and subsequent casting/dashboard work.
