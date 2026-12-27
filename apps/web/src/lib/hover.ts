/**
 * Whether a pointer event comes from something that can hover. After a tap, iPhones send a second
 * "enter" that claims to be a mouse and never leaves (WebKit bug 214609), so the type alone can't be trusted.
 */
export const isHover = (e: { pointerType: string }) => e.pointerType !== 'touch' && !window.matchMedia?.('(hover: none)').matches;
