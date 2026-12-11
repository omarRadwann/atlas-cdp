/**
 * WHAT   `Button`: the main clickable control, with variants and sizes.
 * WHY    One button with fixed variants keeps the product consistent and accessible.
 * TOPIC  Design system: `cva` variants; Radix `Slot` (the `asChild` pattern); React 19 ref as a prop.
 * HOW    `buttonVariants` maps variant/size names to Tailwind classes. `VariantProps` turns that
 *        map into typed props, so `variant="primry"` does not compile.
 *        `asChild` renders the child element (e.g. a router `<Link>`) with button styles,
 *        instead of nesting a <button> in an <a> (invalid HTML).
 *        In React 19 `ref` is a normal prop, so no `forwardRef` is needed.
 * TRADE-OFF  Variants limit freedom on purpose; one-off styles go through `className`.
 * SAY IT "cva turns a style table into typed props, and asChild lets the button style any element."
 * SEE    learn/design-system/cva-variants
 */
import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-(--duration-fast) disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground shadow-sm hover:opacity-90',
        secondary: 'bg-muted text-foreground hover:bg-border',
        outline: 'border border-input bg-background hover:bg-muted',
        ghost: 'hover:bg-muted',
        danger: 'bg-danger text-danger-foreground shadow-sm hover:opacity-90',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4',
        lg: 'h-10 px-6',
        icon: 'size-9',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element instead of a <button>, keeping the styles. */
    asChild?: boolean;
    /** Shows a spinner and disables the button. */
    loading?: boolean;
  };

/**
 * A styled button.
 * @example
 * <Button variant="outline" onClick={save}>Save</Button>
 * <Button asChild><a href="/docs">Docs</a></Button>
 */
export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  type,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      // PITFALL: a <button> inside a <form> defaults to type="submit".
      type={type ?? 'button'}
      className={classes}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden /> : null}
      {children}
    </button>
  );
}
