import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Clock, Box } from 'lucide-react';
import {
  VIEWPORT_CONFIG,
  createStaggerContainer,
  createRevealItem,
} from '../lib/revealVariants';
import { useCatalog } from '../context/CatalogContext';
import { formatOperatingHours } from '../lib/venueCatalog';
import { safeFetchJson } from '../lib/safeFetch';
import { TiltGlowCard } from './TiltGlowCard';
import { useOrderingCutoff } from '../hooks/useOrderingCutoff';

const ThreeLoungeScene = lazy(() =>
  import('./ThreeLoungeScene').then((m) => ({ default: m.ThreeLoungeScene }))
);

interface GamingLoungeProps {
  onOpenBooking: (type: 'pool') => void;
  highlightedStation?: { station: 'pool'; nonce: number } | null;
}

interface StationStatus {
  total: number;
  occupied: number;
  available: number;
  status: string;
}

interface GamingStatusResponse {
  isOpenHours: boolean;
  isOrderingClosed?: boolean;
  kitchenLastOrder?: string;
  operatingHours: string;
  pool: StationStatus;
  updatedAt: string;
}

export const GamingLounge: React.FC<GamingLoungeProps> = ({
  onOpenBooking,
  highlightedStation,
}) => {
  const { gamingRates, venueSettings } = useCatalog();
  const { isClosed: isCutoffClosed, cutoffLabel } = useOrderingCutoff(venueSettings);
  const prefersReduced = useReducedMotion() ?? false;
  const sectionRef = useRef<HTMLElement | null>(null);
  const [show3DLounge, setShow3DLounge] = useState(false);
  const [activeStationHighlight, setActiveStationHighlight] = useState<'pool' | null>(null);
  const [gamingStatus, setGamingStatus] = useState<GamingStatusResponse>(() => ({
    isOpenHours: true,
    isOrderingClosed: false,
    operatingHours: formatOperatingHours(venueSettings),
    pool: { total: 2, occupied: 0, available: 2, status: 'Available Now' },
    updatedAt: '',
  }));
  const isClosedNow = isCutoffClosed || Boolean(gamingStatus.isOrderingClosed);

  const headerContainer = createStaggerContainer(0.04, 0, prefersReduced);
  const headerItem = createRevealItem({ y: 10, duration: 0.26, reduced: prefersReduced });
  const cardItem = createRevealItem({ y: 12, duration: 0.28, reduced: prefersReduced });
  const specsContainer = createStaggerContainer(0.03, 0.04, prefersReduced);
  const specItem = createRevealItem({ y: 6, duration: 0.22, reduced: prefersReduced });

  useEffect(() => {
    if (!highlightedStation) return;
    setActiveStationHighlight('pool');
    const timer = window.setTimeout(() => {
      setActiveStationHighlight((prev) => (prev === 'pool' ? null : prev));
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [highlightedStation]);

  // Real-time station availability polling only while section is near viewport and tab is visible
  useEffect(() => {
    let active = true;
    let intervalId = 0;
    let inView = false;
    let apiUnavailable = false;

    const fetchStatus = async () => {
      if (!active || apiUnavailable || document.visibilityState === 'hidden') return;
      const res = await safeFetchJson<GamingStatusResponse>('/api/gaming-status');
      if (!active) return;
      if (!res.available) {
        apiUnavailable = true;
        if (intervalId) {
          window.clearInterval(intervalId);
          intervalId = 0;
        }
        return;
      }
      if (res.ok && res.data?.pool) {
        setGamingStatus(res.data);
      }
    };

    const startPolling = () => {
      if (intervalId || apiUnavailable) return;
      void fetchStatus();
      intervalId = window.setInterval(() => {
        if (inView && document.visibilityState === 'visible') {
          void fetchStatus();
        }
      }, 30000);
    };

    const stopPolling = () => {
      if (intervalId) {
        window.clearInterval(intervalId);
        intervalId = 0;
      }
    };

    const node = sectionRef.current;
    let observer: IntersectionObserver | null = null;
    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          inView = entries.some((entry) => entry.isIntersecting);
          if (inView) {
            startPolling();
          } else {
            stopPolling();
          }
        },
        { rootMargin: '400px 0px' }
      );
      observer.observe(node);
    } else {
      inView = true;
      startPolling();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && inView) {
        void fetchStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      stopPolling();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="gaming"
      className="py-16 sm:py-20 bg-[#D9C7B0] dark:bg-[#19130D] relative overflow-x-clip"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <motion.div
          data-ink-reveal="true"
          variants={headerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 sm:mb-12"
        >
          <div className="max-w-3xl space-y-2">
            <motion.h2
              data-ink-reveal="true"
              variants={headerItem}
              className="font-luxury text-3xl min-[380px]:text-4xl sm:text-5xl font-bold tracking-tight text-[#14100B] dark:text-[#F0E6D8] text-balance"
            >
              8-Ball Championship Pool Lounge
            </motion.h2>
          </div>

          {/* Live Pool Status Strip */}
          <motion.div
            data-ink-reveal="true"
            variants={headerItem}
            aria-live="polite"
            className="inline-flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 rounded-xl bg-[rgba(239,229,214,0.92)] dark:bg-[rgba(31,23,16,0.92)] border border-[#C2AD93] dark:border-[#3D2F20] text-xs font-medium text-[#14100B] dark:text-[#F0E6D8] shadow-sm shrink-0"
          >
            <span className="inline-flex items-center gap-2 font-semibold text-[#5C4008] dark:text-[#D8B467]">
              <span
                className={`inline-flex rounded-full h-2 w-2 ${
                  isClosedNow
                    ? 'bg-rose-500'
                    : gamingStatus.pool.available > 0
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              <span>Live Floor Status</span>
            </span>
            <span aria-hidden="true" className="text-[#C2AD93] dark:text-[#3D2F20]">·</span>
            <span className="tabular-nums">
              8-Ball Pool:{' '}
              {isClosedNow ? (
                <strong className="text-rose-700 dark:text-rose-400">
                  Closed After {cutoffLabel}
                </strong>
              ) : (
                <strong className={gamingStatus.pool.available > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {gamingStatus.pool.available}/{gamingStatus.pool.total} Open
                </strong>
              )}
            </span>
          </motion.div>
        </motion.div>

        {/* Featured 8-Ball Pool Card */}
        <motion.div
          data-ink-reveal="true"
          variants={cardItem}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
        >
          <article
            id="gaming-pool"
            data-ink-reveal="true"
            className={`group hs-feature-card-glow rounded-2xl bg-[rgba(239,229,214,0.96)] dark:bg-[rgba(31,23,16,0.96)] border overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-sm ${
              activeStationHighlight === 'pool'
                ? 'border-[#8D6613] dark:border-[#D8B467] ring-2 ring-[rgba(141,102,19,0.7)] dark:ring-[rgba(216,180,103,0.7)]'
                : 'border-[#C2AD93] dark:border-[#3D2F20]'
            }`}
          >
            <div className="lg:col-span-6 relative aspect-[16/10] lg:aspect-auto lg:min-h-[340px] w-full overflow-hidden bg-[#D3C1AA] dark:bg-[#241C13]">
              <picture className="contents">
                <source
                  type="image/webp"
                  srcSet="/assets/webp/lounge-pool-480.webp 480w, /assets/webp/lounge-pool-960.webp 960w"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
                <img
                  src="/assets/webp/lounge-pool-480.webp"
                  alt="8-Ball Pool Lounge at Hot and Spicy"
                  width={480}
                  height={300}
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.04]"
                  loading="eager"
                  referrerPolicy="no-referrer"
                />
              </picture>
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[rgba(20,16,11,0.86)] border border-[rgba(255,255,255,0.16)] text-[11px] font-semibold text-[#F0E6D8] inline-flex items-center gap-1.5 tabular-nums shadow-md">
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    isClosedNow
                      ? 'bg-rose-400'
                      : gamingStatus.pool.available > 0
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                  }`}
                />
                <span>
                  {isClosedNow
                    ? `Closed After ${cutoffLabel}`
                    : `${gamingStatus.pool.available}/${gamingStatus.pool.total} Open · ${gamingStatus.pool.status}`}
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#C2AD93] dark:border-[#3D2F20]">
                  <h3 className="font-luxury text-2xl sm:text-3xl font-bold text-[#14100B] dark:text-[#F0E6D8] group-hover:text-[#8D6613] dark:group-hover:text-[#D8B467]">
                    8-Ball Championship Pool
                  </h3>
                  <div className="font-condensed text-base sm:text-lg font-bold text-[#5C4008] dark:text-[#D8B467] tabular-nums">
                    ₹{gamingRates.pool15Price} / 15m · ₹{gamingRates.pool30Price} / 30m
                  </div>
                </div>

                <motion.div
                  data-ink-reveal="true"
                  variants={specsContainer}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm font-medium text-[#14100B] dark:text-[#F0E6D8] pt-1"
                >
                  <motion.div data-ink-reveal="true" variants={specItem}>· Valley English Tournament Slate</motion.div>
                  <motion.div data-ink-reveal="true" variants={specItem}>· Precision Ash Cue Sticks</motion.div>
                  <motion.div data-ink-reveal="true" variants={specItem}>· Low-Glare Overhead Lighting</motion.div>
                  <motion.div data-ink-reveal="true" variants={specItem}>· Lounge-Side Cafe Orders</motion.div>
                </motion.div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isClosedNow}
                  onClick={() => onOpenBooking('pool')}
                  className={`w-full min-h-[48px] px-5 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-transform duration-100 ${
                    isClosedNow
                      ? 'bg-neutral-300 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 cursor-not-allowed shadow-none'
                      : 'bg-black hover:bg-neutral-800 text-white cursor-pointer shadow-md hover:-translate-y-0.5 active:scale-[0.98]'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>
                    {isClosedNow
                      ? `Bookings Closed After ${cutoffLabel}`
                      : 'Book 8-Ball Pool Slot'}
                  </span>
                </button>
                {isClosedNow && (
                  <p className="text-[11px] text-center text-[#5E5042] dark:text-[#B5A490]">
                    Bookings &amp; food orders reopen daily at {venueSettings.openingTime}.
                  </p>
                )}
              </div>
            </div>
          </article>
        </motion.div>

        {/* Interactive 3D 8-Ball Lounge Preview */}
        <TiltGlowCard
          as="div"
          maxTiltDeg={2.2}
          hoverLiftPx={3}
          hoverScale={1.004}
          disabled={show3DLounge}
          className="mt-8 rounded-2xl bg-[rgba(239,229,214,0.92)] dark:bg-[rgba(31,23,16,0.92)] border border-[#C2AD93] dark:border-[#3D2F20] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-luxury text-lg sm:text-xl font-bold text-[#14100B] dark:text-[#F0E6D8]">
              3D Championship 8-Ball Arena
            </h3>
            <button
              type="button"
              onClick={() => setShow3DLounge((prev) => !prev)}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] w-full sm:w-auto rounded-xl bg-[#14100B] dark:bg-[#8D6613] hover:bg-[#8D6613] dark:hover:bg-[#73520D] text-[#FAF2E6] font-bold text-xs uppercase tracking-wider cursor-pointer"
            >
              <Box className="w-4 h-4" />
              <span>{show3DLounge ? 'Hide 3D Preview' : 'Launch 3D Preview'}</span>
            </button>
          </div>

          {show3DLounge && (
            <Suspense
              fallback={
                <div className="h-[340px] rounded-2xl bg-[#120D08] border border-[#3D2F20] flex items-center justify-center text-xs text-[#D4C5B3]">
                  Loading 3D Billiards Lounge...
                </div>
              }
            >
              <ThreeLoungeScene onBookPool={() => onOpenBooking('pool')} />
            </Suspense>
          )}
        </TiltGlowCard>
      </div>
    </section>
  );
};
