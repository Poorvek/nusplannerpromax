import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * A dialog that slides in: from the bottom on phones, from the right from sm up.
 * Reduced motion is handled by the global rule in styles.css. Title and description come from dialog.tsx.
 */
export const Sheet = DialogPrimitive.Root;

export function SheetContent({ className, children, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/50 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col overflow-y-auto rounded-t-[var(--radius-card)] border-t border-line bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-xl outline-none',
          'data-[state=closed]:animate-sheet-down data-[state=open]:animate-sheet-up',
          'sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[min(480px,100vw)] sm:rounded-none sm:border-l sm:border-t-0 sm:p-5 sm:data-[state=closed]:animate-sheet-right sm:data-[state=open]:animate-sheet-left',
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-md text-muted hover:bg-canvas" aria-label="Close">
          <X className="size-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
