import { useCallback, useState } from 'react';

const STORAGE_KEY = 'wahaha.hideCardImages';

const readStored = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * "No-image mode" for the home grid. Persisted in localStorage so the switch
 * survives closing and reopening the app.
 */
export function useHideCardImages() {
  const [hideImages, setHideState] = useState(readStored);

  const setHideImages = useCallback((next: boolean) => {
    setHideState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Storage unavailable: keep the in-memory toggle working.
    }
  }, []);

  return [hideImages, setHideImages] as const;
}
