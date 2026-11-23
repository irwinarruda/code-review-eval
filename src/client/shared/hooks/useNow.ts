import { useEffect, useState } from 'react';

const TickMs = 1000;

export function useNow(isTicking: boolean) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isTicking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), TickMs);
    return () => clearInterval(timer);
  }, [isTicking]);

  return now;
}
