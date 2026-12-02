import {
  ThemeMode,
  applyTheme,
  getTheme,
  isInkDisabledByQuery,
  prefersReducedMotion,
  saveTheme,
  shouldIgnoreThemeShortcut,
} from './theme';

export interface InkPoint {
  x: number;
  y: number;
}

const CSS_FADE_MS = 320;

export class InkTransitionController {
  private initialized = false;
  private mountCount = 0;
  private isAnimating = false;
  private cssFadeTimer = 0;
  private keyListener: ((e: KeyboardEvent) => void) | null = null;

  public mount(): void {
    this.mountCount += 1;
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    this.keyListener = (e: KeyboardEvent) => {
      if (shouldIgnoreThemeShortcut(e)) return;
      e.preventDefault();
      this.toggle();
    };
    window.addEventListener('keydown', this.keyListener);

    (window as unknown as { __inkTransition?: InkTransitionController }).__inkTransition = this;
  }

  public unmount(): void {
    this.mountCount = Math.max(0, this.mountCount - 1);
    if (this.mountCount > 0 || !this.initialized) return;

    window.clearTimeout(this.cssFadeTimer);
    if (this.keyListener) {
      window.removeEventListener('keydown', this.keyListener);
      this.keyListener = null;
    }
    this.initialized = false;
  }

  public isBusy(): boolean {
    return this.isAnimating;
  }

  public refresh(): void {
    // No-op: lightweight View Transitions require zero DOM snapshot cloning.
  }

  public setThemeImmediate(theme: ThemeMode): void {
    window.clearTimeout(this.cssFadeTimer);
    document.documentElement.classList.remove('theme-fade');
    this.isAnimating = false;
    applyTheme(theme);
    saveTheme(theme);
  }

  private getButtonCenter(): InkPoint {
    const btn = document.getElementById('theme-toggle');
    if (btn) {
      const r = btn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    const vw = document.documentElement.clientWidth || window.innerWidth;
    return { x: vw - 40, y: 36 };
  }

  public toggle(point?: InkPoint): void {
    const fromTheme = getTheme();
    const toTheme: ThemeMode = fromTheme === 'dark' ? 'light' : 'dark';
    const docEl = document.documentElement;

    if (prefersReducedMotion() || isInkDisabledByQuery()) {
      applyTheme(toTheme);
      saveTheme(toTheme);
      return;
    }

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };

    if (typeof docWithVT.startViewTransition === 'function') {
      const pt = point ?? this.getButtonCenter();
      const vw = docEl.clientWidth || window.innerWidth;
      const vh = docEl.clientHeight || window.innerHeight;
      const radius = Math.hypot(Math.max(pt.x, vw - pt.x), Math.max(pt.y, vh - pt.y));

      docEl.style.setProperty('--ink-x', `${Math.round(pt.x)}px`);
      docEl.style.setProperty('--ink-y', `${Math.round(pt.y)}px`);
      docEl.style.setProperty('--ink-r', `${Math.ceil(radius)}px`);

      this.isAnimating = true;
      const transition = docWithVT.startViewTransition(() => {
        applyTheme(toTheme);
        saveTheme(toTheme);
      });
      transition.finished
        .catch(() => {})
        .finally(() => {
          this.isAnimating = false;
        });
      return;
    }

    window.clearTimeout(this.cssFadeTimer);
    this.isAnimating = true;
    docEl.classList.add('theme-fade');
    applyTheme(toTheme);
    saveTheme(toTheme);
    this.cssFadeTimer = window.setTimeout(() => {
      docEl.classList.remove('theme-fade');
      this.isAnimating = false;
    }, CSS_FADE_MS);
  }
}

export const inkTransition = new InkTransitionController();
