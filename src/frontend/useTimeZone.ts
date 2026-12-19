import { useEffect, useState } from 'react';
import { view } from '@forge/bridge';

/** The viewer's time zone from the product context, or null until it is known (dates then show as UTC). */
export function useTimeZone(): string | null {
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => {
    view
      .getContext()
      .then((c) => setZone((c as { timezone?: string }).timezone ?? null))
      .catch(() => undefined);
  }, []);
  return zone;
}
