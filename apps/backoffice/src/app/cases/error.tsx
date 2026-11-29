'use client'; // Error boundaries must be Client Components

import { RouteError } from '@/components/route-states';

export default function CasesError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} what="This page" />;
}
