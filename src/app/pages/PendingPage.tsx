import { Spinner } from '@/components/ui/spinner';

/** Shown while a route is loading, e.g. while a provider sign-in finishes. */
export function PendingPage() {
  return <Spinner />;
}
