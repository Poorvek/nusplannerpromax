import { useEffect, useState } from 'react';
import { useMedia } from '@/lib/hooks';
import { useAlertListOpen } from './alert-stack';

/**
 * For a card floating at the bottom of the screen. On phones it hides under the open alert list,
 * and the page gets room to scroll its last item clear of it.
 */
export function usePhoneCard<T extends HTMLElement>(content?: unknown) {
  // Where the tab bar shows.
  const phone = useMedia('(max-width: 767px)');
  const hidden = useAlertListOpen() && phone;
  const [card, setCard] = useState<T | null>(null);
  // The page already clears the tab bar; this adds the card and the gap above it.
  useEffect(() => {
    if (!card || !phone || hidden) return;
    document.body.style.paddingBottom = `${card.offsetHeight + 12}px`;
    return () => void (document.body.style.paddingBottom = '');
  }, [card, phone, hidden, content]);
  return { ref: setCard, hidden };
}
