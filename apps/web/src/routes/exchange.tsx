import { createFileRoute } from '@tanstack/react-router';
import { ExchangeView } from '@/features/exchange/exchange-view';

export const Route = createFileRoute('/exchange')({ component: ExchangeView });
