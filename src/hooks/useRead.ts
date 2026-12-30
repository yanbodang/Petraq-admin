import { useEffect, useState } from 'react';

/** Runs `load` whenever its identity changes and reports the result of the latest run only. */
export function useRead<T>(load: (signal: AbortSignal) => Promise<T>): { data?: T; error?: string; loading: boolean } {
  const [state, setState] = useState<{ load: typeof load; data?: T; error?: string }>();

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setState({ load, data }); },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ load, error: error instanceof Error ? error.message : 'service_unavailable' });
        }
      },
    );
    return () => controller.abort();
  }, [load]);

  return state?.load === load ? { ...state, loading: false } : { loading: true };
}
