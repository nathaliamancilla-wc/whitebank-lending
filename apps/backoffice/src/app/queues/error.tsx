'use client'; // Error boundaries must be Client Components

import { RouteError } from '@/components/route-states';

export default function QueueError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} what="This queue" />;
}
