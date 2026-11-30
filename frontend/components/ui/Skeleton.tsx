import { clsx } from 'clsx';

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return <div aria-hidden className={clsx('skeleton', className)} />;
}

export default Skeleton;
