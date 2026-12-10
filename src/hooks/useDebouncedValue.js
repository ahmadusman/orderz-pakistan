import { useEffect, useState } from 'react';

/**
 * A value that settles `delay` ms after it stops changing. Used to turn a
 * keystroke into ONE request (member search) instead of one per character.
 */
export function useDebouncedValue(value, delay = 350) {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return settled;
}

export default useDebouncedValue;