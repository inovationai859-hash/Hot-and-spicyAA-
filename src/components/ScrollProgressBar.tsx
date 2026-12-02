import React, { useEffect, useRef } from 'react';

interface ScrollProgressBarProps {
  hidden?: boolean;
}

export const ScrollProgressBar: React.FC<ScrollProgressBarProps> = ({ hidden = false }) => {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (hidden) return;
    let rafId = 0;

    const syncProgress = () => {
      rafId = 0;
      const bar = barRef.current;
      if (!bar) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
    };

    const onScroll = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(syncProgress);
    };

    syncProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [hidden]);

  if (hidden) return null;

  return (
    <div
      data-ink-live="true"
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[1001] h-[2px] pointer-events-none bg-transparent"
    >
      <div
        ref={barRef}
        style={{ transform: 'scaleX(0)' }}
        className="h-full w-full origin-left bg-[#8D6613] dark:bg-[#D8B467]"
      />
    </div>
  );
};
