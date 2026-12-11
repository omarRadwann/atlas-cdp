/**
 * WHAT   `VisuallyHidden`: text for screen readers only.
 * WHY    Some names are obvious visually (an icon) but must be spoken (e.g. a dialog title).
 * TOPIC  Accessibility; Radix VisuallyHidden.
 * HOW    Hides with CSS clipping, not `display: none` (which would hide it from screen readers too).
 * SEE    packages/ui/src/components/dialog.tsx
 * TRADE-OFF  Hidden text can drift from the visible UI; keep it short and close to what it describes.
 * SAY IT "Hide visually, not from the accessibility tree: use clipping, not display:none."
 */
import { VisuallyHidden as RadixVisuallyHidden } from 'radix-ui';
import type { ComponentProps } from 'react';

/** Hidden from sight, read by screen readers. @example <VisuallyHidden><DialogTitle>Search</DialogTitle></VisuallyHidden> */
export function VisuallyHidden(props: ComponentProps<typeof RadixVisuallyHidden.Root>) {
  return <RadixVisuallyHidden.Root {...props} />;
}
