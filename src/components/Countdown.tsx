import { useEffect, useState } from 'react';
import { formatCountdown } from '@/lib/phase';

interface Props {
  targetIso: string;
  onExpire?: () => void;
}

export function Countdown({ targetIso, onExpire }: Props) {
  const target = new Date(targetIso).getTime();
  const [msLeft, setMsLeft] = useState(() => target - Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      const left = target - Date.now();
      setMsLeft(left);
      if (left <= 0) onExpire?.();
    }, 1000);
    return () => clearInterval(id);
  }, [target, onExpire]);

  return <span className="tabular-nums">{formatCountdown(msLeft)}</span>;
}
