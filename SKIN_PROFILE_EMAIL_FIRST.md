# Skin Profile: email before result

The owner requested that visitors provide their email before the personalized result appears. After ten valid answers, only the existing delivery form is rendered. The landing discloses this requirement. Marketing/Early Access remains a separate unchecked optional choice; analytics consent is not required for result delivery.

A successful existing email endpoint response (SMTP acceptance and delivery receipt) unlocks the result for that quiz submission and exact answers/gender in the current tab. The personalized result HTML is absent before confirmation. Refresh, back/forward, direct #result and old result snapshots cannot unlock it without the tab's confirmed-delivery marker. Editing a delivered attempt creates a new submission; new quizzes require a new delivery. Raw email is not stored in the unlock marker or URL. This is a client-side presentation gate, not server-side access control or email ownership verification; the existing quiz engine still runs on the device.

Failed/unavailable delivery keeps the gate and entered fields. SMTP-accepted/storage-unconfirmed responses explain the partial outcome and allow retry without claiming a confirmed registration. Retrying may send the result email again. Research is reached after the unlocked result. Optional quiz-answer saving continues independently under its existing consent. Existing SMTP/Sheets endpoints and schemas are unchanged.

`quiz_complete` retains its all-valid-answers plus result-rendered meaning: it now fires after confirmed email delivery when the result appears. `generate_lead` retains confirmed email semantics; marketing and survey event triggers remain unchanged. Reload does not replay completion or lead events. Previously collected metrics are not rewritten; comparisons across this release reflect the new funnel order.

Validation: 164 unit tests and build; browser email-gate tests at 320/390/768/1440/1920/2560/3840, existing GA4, optional waitlist, research (320/390/1440) and paid campaign flows. All backend submissions in browser verification use isolated fixtures, not production users or production analytics.

Wide-screen layout: the bounded email form uses its own 20–40px horizontal padding. It must not inherit the full-page gutter, which grows with the viewport and previously consumed its entire content width on wide desktops. Browser assertions cover readable input width and viewport bounds at every tested size.
