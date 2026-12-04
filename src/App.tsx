import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CatalogProvider, useCatalog } from './context/CatalogContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { getOrderingCutoffLabel, isOrderingClosedAfterCutoff } from './lib/venueCatalog';
import { Navbar } from './components/Navbar';
import { VideoHero } from './components/VideoHero';
import { Hero, ShowcaseTarget } from './components/Hero';
import { SectionDivider } from './components/SectionDivider';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { ScrollProgressBar } from './components/ScrollProgressBar';
import { CustomErrorPage } from './components/CustomErrorPage';
import { InkTransitionHost } from './components/InkTransitionHost';
import { OrderDrawer } from './components/OrderDrawer';
import { BookingModal } from './components/BookingModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { LazyReveal } from './components/LazyReveal';
import { getTheme, THEME_CHANGE_EVENT } from './ink/theme';
import { ComboPack, CartItem } from './types';

// Lazy-load below-the-fold sections and optional customizer so initial bundle mounts rapidly
const BookMenu = lazy(() =>
  import('./components/BookMenu').then((m) => ({ default: m.BookMenu }))
);
const AboutSection = lazy(() =>
  import('./components/AboutSection').then((m) => ({ default: m.AboutSection }))
);
const GamingLounge = lazy(() =>
  import('./components/GamingLounge').then((m) => ({ default: m.GamingLounge }))
);
const LocationSection = lazy(() =>
  import('./components/LocationSection').then((m) => ({ default: m.LocationSection }))
);
const Footer = lazy(() =>
  import('./components/Footer').then((m) => ({ default: m.Footer }))
);
const ComboCustomizerModal = lazy(() =>
  import('./components/ComboCustomizerModal').then((m) => ({ default: m.ComboCustomizerModal }))
);

function smoothScrollToTarget(el: HTMLElement) {
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 64);
  window.scrollTo({
    top,
    behavior: prefersReduced ? 'auto' : 'smooth',
  });
  el.focus({ preventScroll: true });
}

function MainApp() {
  const { dietaryPreference, updateDietaryPreference } = useAuth();
  const { venueSettings } = useCatalog();
  const { showToast } = useToast();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getTheme());

  const [invalidRoute, setInvalidRoute] = useState<boolean>(() => {
    try {
      const p = window.location.pathname || '/';
      return p !== '/' && p !== '/index.html';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onThemeChange = (e: Event) => {
      const next = (e as CustomEvent<{ theme?: 'light' | 'dark' }>).detail?.theme;
      if (next === 'light' || next === 'dark') {
        setTheme(next);
      } else {
        setTheme(getTheme());
      }
    };
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange as EventListener);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange as EventListener);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname || '/';
      setInvalidRoute(p !== '/' && p !== '/index.html');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Native smooth anchor navigation with fixed header offset (zero idle RAF loop)
  useEffect(() => {
    const onAnchorClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest('a[href^="#"]');
      if (!anchor) return;
      const hash = anchor.getAttribute('href');
      if (!hash || hash === '#') return;
      const target = document.querySelector<HTMLElement>(hash);
      if (target) {
        e.preventDefault();
        smoothScrollToTarget(target);
      }
    };
    document.addEventListener('click', onAnchorClick);
    return () => document.removeEventListener('click', onAnchorClick);
  }, []);

  // Pre-warm all below-the-fold page chunks during initial idle so fast scrolling never stalls
  useEffect(() => {
    if (invalidRoute) return;
    let cancelled = false;
    const warmSections = () => {
      if (cancelled) return;
      void import('./components/BookMenu');
      void import('./components/AboutSection');
      void import('./components/GamingLounge');
      void import('./components/LocationSection');
      void import('./components/Footer');
    };
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warmSections, { timeout: 900 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(warmSections, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [invalidRoute]);

  const toggleTheme = (origin?: { x: number; y: number }) => {
    import('./ink/inkTransition').then(({ inkTransition }) => {
      inkTransition.toggle(origin);
    });
  };

  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(() => {
    try {
      return Boolean(window.__hsGmpQuotaExceeded);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingPrefillType, setBookingPrefillType] = useState<'pool'>('pool');
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [customizerCombo, setCustomizerCombo] = useState<ComboPack | null>(null);
  const [customizerMounted, setCustomizerMounted] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [menuJumpRequest, setMenuJumpRequest] = useState<{
    pageIndex: number;
    itemId?: string;
    nonce: number;
  } | null>(null);
  const [gamingJumpRequest, setGamingJumpRequest] = useState<{
    station: 'pool';
    nonce: number;
  } | null>(null);

  const handleOpenBooking = (_type: 'dining' | 'pool' = 'pool') => {
    setBookingPrefillType('pool');
    setBookingModalOpen(true);
  };

  const handleCloseBooking = () => {
    setBookingModalOpen(false);
  };

  const handleAddItemFromBook = (item: {
    id: string;
    name: string;
    price: number;
    category: string;
    isVeg: boolean;
    description: string;
  }) => {
    if (isOrderingClosedAfterCutoff(venueSettings)) {
      const cutoffLabel = getOrderingCutoffLabel(venueSettings);
      showToast({
        variant: 'info',
        title: `Closed After ${cutoffLabel}`,
        description: `Kitchen orders and 8-Ball Pool bookings are closed after ${cutoffLabel} IST.`,
      });
      return;
    }

    const pseudoCombo: ComboPack = {
      id: item.id,
      name: item.name,
      tagline: item.category.toUpperCase(),
      price: item.price,
      spicyLevel: 2,
      category: 'asian',
      isVegAvailable: item.isVeg,
      items: [item.description],
      description: item.description,
      serves: '1-2 Persons',
      imageAlt: item.name,
    };

    setCartItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.combo.id === item.id);
      if (existingIdx > -1) {
        const copy = [...prev];
        copy[existingIdx].quantity += 1;
        return copy;
      }
      return [
        ...prev,
        {
          combo: pseudoCombo,
          quantity: 1,
          variant: item.isVeg ? 'veg' : 'standard',
        },
      ];
    });

    showToast({
      variant: 'cart',
      title: `${item.name} added to bag`,
      description: `₹${item.price} · Ready in your order bag`,
      action: {
        label: 'View Bag',
        onClick: () => {
          setCartOpen(true);
        },
      },
    });
  };

  const handleAddToCartFromCustomizer = (item: CartItem) => {
    if (isOrderingClosedAfterCutoff(venueSettings)) {
      const cutoffLabel = getOrderingCutoffLabel(venueSettings);
      showToast({
        variant: 'info',
        title: `Closed After ${cutoffLabel}`,
        description: `Kitchen orders and 8-Ball Pool bookings are closed after ${cutoffLabel} IST.`,
      });
      return;
    }

    setCartItems((prev) => [...prev, item]);
    showToast({
      variant: 'cart',
      title: `${item.combo.name} added to bag`,
      description: `Qty ${item.quantity} · ₹${item.combo.price * item.quantity}`,
      action: {
        label: 'View Bag',
        onClick: () => {
          setCartOpen(true);
        },
      },
    });
  };

  const handleUpdateQuantity = (index: number, newQty: number) => {
    if (newQty <= 0) {
      handleRemoveItem(index);
      return;
    }
    setCartItems((prev) => {
      const copy = [...prev];
      copy[index].quantity = newQty;
      return copy;
    });
  };

  const handleRemoveItem = (index: number) => {
    setCartItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const totalCartCount = cartItems.reduce((acc, curr) => acc + curr.quantity, 0);

  const scrollToSection = (href: string) => {
    const el = document.querySelector<HTMLElement>(href);
    if (el) {
      smoothScrollToTarget(el);
    }
  };

  const scrollToBookMenu = () => {
    scrollToSection('#book-menu');
  };

  const scrollToTop = () => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  };

  const handleSelectShowcase = (target: ShowcaseTarget) => {
    const nonce = Date.now();
    if (target.kind === 'menu') {
      setMenuJumpRequest({
        pageIndex: target.pageIndex,
        itemId: target.itemId,
        nonce,
      });
      scrollToSection('#book-menu');
      return;
    }

    setGamingJumpRequest({
      station: 'pool',
      nonce,
    });
    const targetEl = document.querySelector<HTMLElement>('#gaming-pool')
      ? '#gaming-pool'
      : '#gaming';
    scrollToSection(targetEl);
  };

  const routeKey = invalidRoute ? '404' : 'customer';

  if (invalidRoute) {
    return (
      <>
        <InkTransitionHost routeKey={routeKey} />
        <CustomErrorPage
          statusCode={404}
          onReset={() => {
            window.history.replaceState(null, '', '/');
            setInvalidRoute(false);
          }}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#E4D6C3] dark:bg-[#120E0A] text-[#14100B] dark:text-[#F0E6D8] flex flex-col relative selection:bg-[rgba(141,102,19,0.2)] selection:text-[#14100B] dark:selection:text-[#F0E6D8]">
      <InkTransitionHost routeKey={routeKey} />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#8D6613] focus:text-[#FAF2E6] focus:text-xs focus:font-bold focus:uppercase focus:tracking-wider focus:shadow-xl"
      >
        Skip to main content
      </a>

      <ScrollProgressBar />

      <Navbar
        onOpenBooking={handleOpenBooking}
        cartCount={totalCartCount}
        onOpenCart={() => {
          setCartOpen(true);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
        dietaryPreference={dietaryPreference}
        onChangeDietaryPreference={updateDietaryPreference}
        onNavigateSection={scrollToSection}
      />

      {gmpQuotaExceeded && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center fixed top-16 sm:top-[72px] left-0 right-0 z-[1000] shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <VideoHero
          onExploreMenu={scrollToBookMenu}
          onOpenBooking={handleOpenBooking}
          onScrollToShowcase={() => scrollToSection('#showcase')}
          isReady
        />

        <Hero
          onOpenBooking={handleOpenBooking}
          onExploreMenu={scrollToBookMenu}
          onSelectShowcase={handleSelectShowcase}
        />

        <LazyReveal className="relative z-20" minHeightClass="min-h-[420px]">
          <BookMenu
            onAddItem={handleAddItemFromBook}
            jumpRequest={menuJumpRequest}
            dietaryPreference={dietaryPreference}
            onChangeDietaryPreference={updateDietaryPreference}
          />
        </LazyReveal>

        <div className="relative z-20 bg-[#E4D6C3] dark:bg-[#120E0A]">
          <SectionDivider />

          <LazyReveal minHeightClass="min-h-[280px]">
            <AboutSection />
          </LazyReveal>

          <SectionDivider />

          <LazyReveal minHeightClass="min-h-[420px]">
            <GamingLounge
              onOpenBooking={handleOpenBooking}
              highlightedStation={gamingJumpRequest}
            />
          </LazyReveal>

          <SectionDivider />

          <LazyReveal minHeightClass="min-h-[360px]">
            <LocationSection />
          </LazyReveal>
        </div>
      </main>

      <LazyReveal minHeightClass="min-h-[240px]">
        <Footer
          onOpenBooking={() => handleOpenBooking('pool')}
          onOpenPrivacyPolicy={() => setPrivacyModalOpen(true)}
        />
      </LazyReveal>

      <WhatsAppFloatingButton />
      <ScrollToTopButton onScrollToTop={scrollToTop} />

      <OrderDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />

      <BookingModal
        isOpen={bookingModalOpen}
        onClose={handleCloseBooking}
        prefillType={bookingPrefillType}
      />

      <PrivacyPolicyModal
        isOpen={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
      />

      <Suspense fallback={null}>
        {(customizerMounted || Boolean(customizerCombo)) && (
          <ComboCustomizerModal
            combo={customizerCombo}
            onClose={() => {
              setCustomizerMounted(true);
              setCustomizerCombo(null);
            }}
            onAddToCart={handleAddToCartFromCustomizer}
          />
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CatalogProvider>
        <ToastProvider>
          <MainApp />
        </ToastProvider>
      </CatalogProvider>
    </AuthProvider>
  );
}
