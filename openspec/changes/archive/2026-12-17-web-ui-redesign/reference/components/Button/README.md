A button runs an action. Use one `primary` per view (the step that moves the booking forward: "Hold this slot", "Pay €52"); everything else is `secondary` or `ghost`.

**Variants:** `primary` (accent fill), `secondary` (surface with a strong border), `ghost` (accent text, no fill; inline actions), `danger` (red outline; destructive actions behind a Dialog). Heights: 40px, and 48px `lg` for the payment step.

**Rules**

- Label with a verb, up to four words, sentence case.
- Prefer an enabled button that explains on press over a disabled one; when it must be disabled, the label says why ("Pick a slot first").
- Hover and press use `sol-color-accent-hover`; focus shows the 2px `sol-color-focus` ring.

**Status:** exists (`Button`). Adds `ghost` and `lg`.
