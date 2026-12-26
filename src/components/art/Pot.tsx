import { useId } from 'react';
import { Handi } from './HandiPart';

export function Pot({ className }: { className?: string }) {
  const id = useId();
  const gradId = `pot-${id.replace(/:/g, '')}`;
  return (
    <svg className={className} viewBox="166 24 198 180" aria-hidden="true">
      <Handi gradId={gradId} />
    </svg>
  );
}
