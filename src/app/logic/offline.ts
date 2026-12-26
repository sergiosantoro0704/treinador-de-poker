import { useEffect, useState } from 'react';

/** True once the browser has stored the whole app, scenarios included. */
export function useOfflineReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let here = true;
    navigator.serviceWorker?.ready.then(() => here && setReady(true));
    return () => {
      here = false;
    };
  }, []);
  return ready;
}
