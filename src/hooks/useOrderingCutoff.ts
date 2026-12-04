import { useEffect, useState } from 'react';
import {
  getOrderingCutoffLabel,
  isOrderingClosedAfterCutoff,
  type VenueSettings,
} from '../lib/venueCatalog';

export function useOrderingCutoff(venueSettings?: Partial<VenueSettings>) {
  const [isClosed, setIsClosed] = useState(() => isOrderingClosedAfterCutoff(venueSettings));

  useEffect(() => {
    const sync = () => {
      setIsClosed(isOrderingClosedAfterCutoff(venueSettings));
    };
    sync();

    const intervalId = window.setInterval(sync, 15000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sync();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [venueSettings]);

  return {
    isClosed,
    cutoffLabel: getOrderingCutoffLabel(venueSettings),
  };
}
