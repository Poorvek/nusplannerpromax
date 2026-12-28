import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  hideClose,
  anchor,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  /** Leaves out the corner close button while something else, such as Cancel, takes its place. */
  hideClose?: boolean;
  /** Opens from this element instead of the middle of the screen, growing with it and leaving the page undimmed. */
  anchor?: HTMLElement | null;
}) {
  return (
    <DialogPrimitive.Portal container={anchor}>
      <DialogPrimitive.Overlay
        className={cn('fixed inset-0 z-40 bg-black/50 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in', anchor && 'bg-transparent')}
      />
      <DialogPrimitive.Content
        className={cn(
          'fixed left-1/2 top-[max(12px,env(safe-area-inset-top))] z-50 max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] -translate-x-1/2 overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-xl sm:top-[12vh] sm:max-h-[calc(88dvh-16px)] sm:w-[min(640px,calc(100vw-32px))] sm:p-5',
          'data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in',
          anchor &&
            'sm:absolute sm:left-auto sm:right-0 sm:top-0 sm:w-full sm:min-w-[min(440px,calc(100vw-32px))] sm:translate-x-0 sm:rounded-[18px] sm:border-accent sm:shadow-2xl data-[state=open]:animate-unfold',
          className,
        )}
        {...props}
      >
        {children}
        {!hideClose && (
          <DialogPrimitive.Close className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-md text-muted hover:bg-canvas" aria-label="Close">
            <X className="size-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('m-0 text-lg font-semibold', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('mt-1 text-sm text-muted', className)} {...props} />;
}
