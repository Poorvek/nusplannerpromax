export const validTrackingToken = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export function trackingLink(token: string): string {
  return `${window.location.origin}/feedback#${token}`;
}
