import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] text-[13px] dark:rounded-full font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-accent font-semibold text-inverse shadow-sm hover:bg-accent/90',
        // A step the user should take, quieter than the one main action.
        soft: 'bg-accent-soft font-semibold text-accent hover:bg-accent/15',
        outline: 'border border-line-strong bg-surface text-ink hover:bg-canvas',
        ghost: 'text-ink hover:bg-canvas',
        danger: 'border border-line-strong bg-surface text-bad hover:bg-bad-soft',
      },
      size: {
        default: 'min-h-11 px-3.5 md:min-h-9',
        sm: 'min-h-10 px-2.5 md:min-h-8',
        lg: 'min-h-12 px-5 text-[15px]',
        icon: 'size-11 md:size-9',
      },
    },
    defaultVariants: { variant: 'outline', size: 'default' },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
