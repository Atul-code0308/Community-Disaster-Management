import { useEffect, useState } from 'react';
import { CloudOff, Wifi } from 'lucide-react';

/**
 * A small browser-level hint for actions that depend on the database.
 * It does not imply that a backend request succeeded; each operation still
 * reports its own result and keeps its existing retry/version safeguards.
 */
export function ConnectivityBanner() {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const handleOffline = () => { setOffline(true); setRestored(false); };
    const handleOnline = () => { setOffline(false); setRestored(true); };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (offline) return <div className="connectivity-banner connectivity-banner--offline" role="alert"><CloudOff size={18} aria-hidden="true" /><span><strong>Offline</strong> · Database actions are paused. Keep any form details and reconnect before submitting again.</span></div>;
  if (!restored) return null;
  return <div className="connectivity-banner connectivity-banner--restored" role="status"><Wifi size={18} aria-hidden="true" /><span><strong>Connection restored</strong> · Refresh a list before retrying if an earlier save had an uncertain result.</span><button type="button" onClick={() => setRestored(false)}>Dismiss</button></div>;
}
