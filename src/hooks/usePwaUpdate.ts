import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

export type UpdateCheckResult = 'update-found' | 'up-to-date' | 'offline' | 'unavailable';

export function usePwaUpdate() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const [checkingForUpdate, setCheckingForUpdate] = useState(false);

  const {
    needRefresh: [updateAvailable, setUpdateAvailable],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedReload() {
      setUpdateAvailable(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
      if (registration.waiting) {
        setUpdateAvailable(true);
      }
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void registration.update().catch(() => {
          // Ignore transient network errors during initial update check
        });
      }
    },
  });

  useEffect(() => {
    const checkInBackground = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void registrationRef.current?.update().catch(() => {
        // Ignore transient network errors during background update checks
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInBackground();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', checkInBackground);
    const interval = window.setInterval(checkInBackground, CHECK_INTERVAL_MS);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', checkInBackground);
      window.clearInterval(interval);
    };
  }, []);

  const checkForUpdate = useCallback(async (): Promise<UpdateCheckResult> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return 'offline';
    }
    const reg =
      registrationRef.current ??
      (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? ((await navigator.serviceWorker.getRegistration()) ?? null)
        : null);
    if (!reg) {
      return 'unavailable';
    }
    registrationRef.current = reg;
    setCheckingForUpdate(true);
    try {
      await reg.update();
      if (reg.waiting || reg.installing) {
        setUpdateAvailable(true);
        return 'update-found';
      }
      return updateAvailable ? 'update-found' : 'up-to-date';
    } catch {
      return 'unavailable';
    } finally {
      setCheckingForUpdate(false);
    }
  }, [setUpdateAvailable, updateAvailable]);

  const applyUpdate = useCallback(() => {
    void updateServiceWorker(true).finally(() => {
      window.location.reload();
    });
  }, [updateServiceWorker]);

  return {
    updateAvailable,
    checkingForUpdate,
    checkForUpdate,
    applyUpdate,
    dismissUpdate: () => setUpdateAvailable(false),
  };
}
