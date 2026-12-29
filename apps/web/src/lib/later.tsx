import { useEffect, useState, type ComponentType } from 'react';
import { ensureLatest } from './freshness';

/**
 * A component whose code is fetched when it is first shown, or ahead of time with `preload`.
 * Shows nothing until then. A file that is gone means a newer version is out, so that is loaded instead.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>) {
  let ready: ComponentType<P> | null = null;
  const preload = () => load().then((c) => void (ready = c));
  function Later(props: P) {
    const [, setLoaded] = useState(ready !== null);
    useEffect(() => {
      let live = true;
      if (!ready)
        preload().then(
          () => live && setLoaded(true),
          () => ensureLatest(),
        );
      return () => {
        live = false;
      };
    }, []);
    const Ready = ready;
    return Ready && <Ready {...props} />;
  }
  return Object.assign(Later, { preload: () => preload().catch(() => undefined) });
}
