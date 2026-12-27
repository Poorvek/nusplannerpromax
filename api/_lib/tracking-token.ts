import { createHash, randomBytes } from 'node:crypto';

export const TRACKING_TOKEN = /^[a-f0-9]{64}$/;
export const trackingHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const newTrackingToken = () => randomBytes(32).toString('hex');
