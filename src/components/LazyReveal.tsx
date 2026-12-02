import React, { Suspense } from 'react';

interface LazyRevealProps {
  children: React.ReactNode;
  className?: string;
  minHeightClass?: string;
}

export const LazyReveal: React.FC<LazyRevealProps> = ({
  children,
  className = '',
  minHeightClass = 'min-h-[160px]',
}) => {
  return (
    <div
      data-ink-reveal="true"
      data-visible="true"
      className={`lazy-reveal ${className}`}
    >
      <Suspense fallback={<div aria-hidden="true" className={minHeightClass} />}>
        {children}
      </Suspense>
    </div>
  );
};
