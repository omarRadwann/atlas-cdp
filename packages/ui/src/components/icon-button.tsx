/**
 * WHAT   `IconButton`: a square button that shows only an icon.
 * WHY    Icon-only buttons are the most common accessibility bug: no text means no name
 *        for screen readers.
 * TOPIC  Accessibility: accessible names; making the right thing the only option.
 * HOW    `label` is a required prop. It becomes `aria-label`, so a missing name does not compile.
 *        Icons can be mirrored in right-to-left layouts with `mirrorInRtl` (arrows, chevrons).
 * SAY IT "Make the accessible name a required prop and the compiler enforces a11y."
 * SEE    packages/ui/src/components/button.tsx
 * TRADE-OFF  A required label is a little more typing for every icon button, and that is the point.
 */
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { Button, type ButtonProps } from './button.tsx';

export type IconButtonProps = Omit<ButtonProps, 'children' | 'size' | 'asChild'> & {
  /** Accessible name, read by screen readers. */
  label: string;
  icon: ReactNode;
  /** Flip the icon in RTL (for direction icons like arrows). */
  mirrorInRtl?: boolean;
  size?: 'sm' | 'md';
};

/**
 * An icon-only button with a required accessible label.
 * @example
 * <IconButton label="Close" icon={<X />} variant="ghost" onClick={close} />
 */
export function IconButton({
  label,
  icon,
  mirrorInRtl = false,
  size = 'md',
  className,
  variant = 'ghost',
  ...props
}: IconButtonProps) {
  return (
    <Button
      aria-label={label}
      title={label}
      variant={variant}
      size="icon"
      className={cn(size === 'sm' && 'size-8', mirrorInRtl && '[&_svg]:rtl:-scale-x-100', className)}
      {...props}
    >
      {icon}
    </Button>
  );
}
