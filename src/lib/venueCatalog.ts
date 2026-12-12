export type CatalogImageKey =
  | 'momos'
  | 'tandoor'
  | 'pizza'
  | 'burger'
  | 'noodles'
  | 'frappe';

export interface CatalogItem {
  id: string;
  chapter: string;
  name: string;
  price: number;
  description: string;
  isVeg: boolean;
  isSpicy: boolean;
  imageKey: CatalogImageKey;
  imageUrl?: string;
  inStock: boolean;
  sortOrder?: number;
  updatedAt?: string;
}

export interface CatalogChapterMeta {
  pageNumber: number;
  chapter: string;
  title: string;
  subtitle: string;
  defaultImageKey: CatalogImageKey;
}

export interface GamingRates {
  pool15Price: number;
  pool30Price: number;
  ps5HourlyPrice: number;
}

export interface VenueSettings {
  openingTime: string;
  closingTime: string;
  kitchenLastOrder: string;
  whatsappNumber: string;
  address: string;
  instagramHandle: string;
  instagramUrl: string;
  youtubeUrl: string;
  facebookUrl: string;
}

export const DEFAULT_VENUE_SETTINGS: VenueSettings = {
  openingTime: '1:30 PM',
  closingTime: '10:00 PM',
  kitchenLastOrder: '10:00 PM',
  whatsappNumber: '+91 7605857713',
  address: 'Boropara More, Dingalhat, Bansberia',
  instagramHandle: '@hotandspicy_aa',
  instagramUrl: 'https://instagram.com/hotandspicy_aa',
  youtubeUrl: 'https://www.youtube.com/@Hotandspicyaa',
  facebookUrl: 'https://www.facebook.com/profile.php?id=61594005043419',
};

export function normalizeVenueAddress(rawAddress: unknown): string {
  const trimmed = typeof rawAddress === 'string' ? rawAddress.trim() : '';
  if (!trimmed) return DEFAULT_VENUE_SETTINGS.address;
  const lower = trimmed.toLowerCase();
  if (lower.includes('azdan') || lower.includes('moto hub')) {
    return DEFAULT_VENUE_SETTINGS.address;
  }
  return trimmed.slice(0, 220);
}

export function normalizeWhatsAppDigits(rawNumber?: string): string {
  const digits = String(rawNumber || DEFAULT_VENUE_SETTINGS.whatsappNumber).replace(/\D/g, '');
  if (!digits) return '917605857713';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function formatOperatingHours(settings?: Partial<VenueSettings>): string {
  const open = settings?.openingTime?.trim() || DEFAULT_VENUE_SETTINGS.openingTime;
  const close = settings?.closingTime?.trim() || DEFAULT_VENUE_SETTINGS.closingTime;
  return `${open} – ${close}`;
}

export function parseTimeLabelToMinutes(
  label: string | undefined,
  fallbackMinutes: number
): number {
  const cleaned = String(label || '').trim();
  if (!cleaned) return fallbackMinutes;

  const amPmMatch = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    let hh = Number(amPmMatch[1]);
    const mm = Number(amPmMatch[2]);
    const period = amPmMatch[3].toUpperCase();
    if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 1 || hh > 12 || mm < 0 || mm > 59) {
      return fallbackMinutes;
    }
    if (period === 'AM' && hh === 12) hh = 0;
    if (period === 'PM' && hh !== 12) hh += 12;
    return hh * 60 + mm;
  }

  const h24Match = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    const hh = Number(h24Match[1]);
    const mm = Number(h24Match[2]);
    if (Number.isFinite(hh) && Number.isFinite(mm) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return hh * 60 + mm;
    }
  }

  return fallbackMinutes;
}

export function getIstMinutesOfDay(dateInput?: Date | number): number {
  const utcMs =
    typeof dateInput === 'number'
      ? dateInput
      : dateInput instanceof Date
      ? dateInput.getTime()
      : Date.now();
  const istDate = new Date(utcMs + 330 * 60 * 1000);
  return istDate.getUTCHours() * 60 + istDate.getUTCMinutes();
}

export function getOrderingCutoffLabel(settings?: Partial<VenueSettings>): string {
  return (
    settings?.kitchenLastOrder?.trim() ||
    settings?.closingTime?.trim() ||
    DEFAULT_VENUE_SETTINGS.kitchenLastOrder
  );
}

/**
 * Returns true when current IST time is at or past the 10:00 PM ordering cutoff
 * (through early morning 5:59 AM IST), blocking both restaurant orders and 8-Ball Pool bookings.
 */
export function isOrderingClosedAfterCutoff(
  settings?: Partial<VenueSettings>,
  dateInput?: Date | number
): boolean {
  const istMinutes = getIstMinutesOfDay(dateInput);
  const openMin = parseTimeLabelToMinutes(settings?.openingTime, 13 * 60 + 30);
  const cutoffMin = parseTimeLabelToMinutes(
    settings?.kitchenLastOrder || settings?.closingTime,
    22 * 60
  );

  if (openMin <= cutoffMin) {
    return istMinutes >= cutoffMin || istMinutes < 6 * 60;
  }

  return istMinutes >= cutoffMin && istMinutes < openMin;
}

export const CATALOG_CHAPTERS: CatalogChapterMeta[] = [
  {
    pageNumber: 1,
    chapter: 'Chicken (Indian Gravy)',
    title: 'Chicken (Indian Gravy)',
    subtitle: 'Indo-Chinese gravies & rich aromatic masala curries',
    defaultImageKey: 'tandoor',
  },
  {
    pageNumber: 2,
    chapter: 'Noodles',
    title: 'Hakka & Wok Noodles',
    subtitle: 'High-flame street hakka, schezwan & Singapore noodles',
    defaultImageKey: 'noodles',
  },
  {
    pageNumber: 3,
    chapter: 'Pasta',
    title: 'Creamy & Tangy Pasta',
    subtitle: 'White sauce Alfredo, red arrabbiata & chicken penne',
    defaultImageKey: 'noodles',
  },
  {
    pageNumber: 4,
    chapter: 'Tandoori',
    title: 'Charcoal Tandoori',
    subtitle: 'Clay-oven roasted whole chicken, tikkas & reshmi kebabs',
    defaultImageKey: 'tandoor',
  },
  {
    pageNumber: 5,
    chapter: 'Rolls',
    title: 'Flaky Rolls & Spring Rolls',
    subtitle: 'Kolkata-style egg chicken wraps & crispy spring rolls',
    defaultImageKey: 'noodles',
  },
  {
    pageNumber: 6,
    chapter: 'Fried Rice',
    title: 'Aromatic Fried Rice',
    subtitle: 'Classic wok-tossed rice with crisp veggies, egg & chicken',
    defaultImageKey: 'noodles',
  },
  {
    pageNumber: 7,
    chapter: 'Burger',
    title: 'Craft Burgers',
    subtitle: 'Crispy chicken fillets, double stacks, paneer & fish burgers',
    defaultImageKey: 'burger',
  },
  {
    pageNumber: 8,
    chapter: 'Pizza',
    title: 'Stone-Baked Pizzas',
    subtitle: 'Loaded mozzarella crusts & signature Hot & Spicy pizzas',
    defaultImageKey: 'pizza',
  },
  {
    pageNumber: 9,
    chapter: 'Sandwich & Bread',
    title: 'Sandwiches & Garlic Bread',
    subtitle: 'Melted cheese toasted sandwiches & stuffed garlic chicken bread',
    defaultImageKey: 'burger',
  },
  {
    pageNumber: 10,
    chapter: 'Crispy Broast & Meals',
    title: 'Crispy Broast & Meals',
    subtitle: 'Crunchy broasted chicken platters, combos & family buckets',
    defaultImageKey: 'burger',
  },
  {
    pageNumber: 11,
    chapter: 'Kebabs',
    title: 'Signature Kebabs',
    subtitle: 'Charcoal-grilled tangdi, boti, garlic kebabs & tandoori wings',
    defaultImageKey: 'tandoor',
  },
  {
    pageNumber: 12,
    chapter: 'Momos',
    title: 'Hot & Spicy Momos',
    subtitle: 'Steamed, fried, schezwan, tandoori & crunchy KFC momos',
    defaultImageKey: 'momos',
  },
  {
    pageNumber: 13,
    chapter: 'Chicken Wings',
    title: 'Crispy Chicken Wings',
    subtitle: 'Golden seasoned hot wings in small, medium & large portions',
    defaultImageKey: 'tandoor',
  },
  {
    pageNumber: 14,
    chapter: 'Snacks & Specials',
    title: 'Snacks & House Specials',
    subtitle: 'Fries, chicken popcorn, cheese balls, dumplings & chatpata bites',
    defaultImageKey: 'burger',
  },
  {
    pageNumber: 15,
    chapter: 'Fish',
    title: 'Crispy Fish Specials',
    subtitle: 'Golden fish fingers, fries, spring rolls & crispy cutlets',
    defaultImageKey: 'burger',
  },
  {
    pageNumber: 16,
    chapter: 'Naan',
    title: 'Tandoori Naan',
    subtitle: 'Soft clay-oven baked plain & brushed butter naan',
    defaultImageKey: 'tandoor',
  },
  {
    pageNumber: 17,
    chapter: 'Milkshakes',
    title: 'Creamy Milkshakes',
    subtitle: 'Chilled thickshakes in mango, strawberry, kesar & chocolate',
    defaultImageKey: 'frappe',
  },
  {
    pageNumber: 18,
    chapter: 'Beverages',
    title: 'Coffee, Tea & Coolers',
    subtitle: 'Brewed coffees, cold coffee, lemon tea & chilled masala sodas',
    defaultImageKey: 'frappe',
  },
  {
    pageNumber: 19,
    chapter: 'Dessert',
    title: 'Sweet Desserts',
    subtitle: 'Warm chocolate treats served with creamy vanilla ice cream',
    defaultImageKey: 'frappe',
  },
];

export const DEFAULT_CATALOG_ITEMS: CatalogItem[] = [
  // =============================================================
  // 1. CHICKEN (INDIAN GRAVY)
  // =============================================================
  {
    id: 'hs-chilli-chicken',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chilli Chicken',
    price: 149,
    description: 'Crispy chicken tossed in spicy soya-chilli gravy with capsicum.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-manchurian',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chicken Manchurian',
    price: 139,
    description: 'Juicy chicken bites in savory ginger garlic and scallion sauce.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-dragon-chicken',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Dragon Chicken',
    price: 169,
    description: 'Crispy fried chicken strips coated in fiery sweet and spicy sauce.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-curry',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chicken Curry',
    price: 159,
    description: 'Classic tender chicken slow-cooked in homestyle aromatic spiced gravy.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-kasha',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chicken Kasha',
    price: 149,
    description: 'Bengali style rich and spicy slow-roasted chicken in thick masala gravy.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-do-pyaza',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chicken Do Pyaza',
    price: 149,
    description: 'Succulent chicken tossed with crunchy onions in rich onion-tomato gravy.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-butter-masala',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chicken Butter Masala',
    price: 169,
    description: 'Tender chicken simmered in silky smooth butter and cream tomato gravy.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-bharta',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chicken Bharta',
    price: 169,
    description: 'Shredded chicken cooked in flavorful rich spiced egg-infused gravy.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-kadhai',
    chapter: 'Chicken (Indian Gravy)',
    name: 'Chicken Kadhai',
    price: 179,
    description: 'Stir-fried chicken with bell peppers and roasted freshly ground spices.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },

  // =============================================================
  // 2. NOODLES
  // =============================================================
  {
    id: 'hs-veg-hakka-noodles',
    chapter: 'Noodles',
    name: 'Veg Hakka Noodles',
    price: 80,
    description: 'Classic street-style wok-tossed hakka noodles with crisp vegetables.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-egg-hakka-noodles',
    chapter: 'Noodles',
    name: 'Egg Hakka Noodles',
    price: 90,
    description: 'High-flame hakka noodles tossed with egg ribbons and spring onions.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-hakka-noodles',
    chapter: 'Noodles',
    name: 'Chicken Hakka Noodles',
    price: 110,
    description: 'Savory hakka noodles wok-tossed with juicy shredded chicken and peppers.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-egg-hakka-noodles',
    chapter: 'Noodles',
    name: 'Chicken Egg Hakka Noodles',
    price: 120,
    description: 'Loaded hakka noodles wok-tossed with tender chicken and egg.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-schezwan-veg-noodles',
    chapter: 'Noodles',
    name: 'Schezwan Veg Noodles',
    price: 130,
    description: 'Fiery schezwan wok noodles tossed with crisp garden vegetables.',
    isVeg: true,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-schezwan-chicken-noodles',
    chapter: 'Noodles',
    name: 'Schezwan Chicken Noodles',
    price: 150,
    description: 'Bold spicy schezwan chicken noodles with red chillies and garlic.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-mixed-noodles',
    chapter: 'Noodles',
    name: 'Mixed Noodles',
    price: 130,
    description: 'Flavourful mixed hakka noodles tossed with chicken, egg and vegetables.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-singapore-noodles',
    chapter: 'Noodles',
    name: 'Singapore Noodles',
    price: 150,
    description: 'Spiced curry-style wok noodles with aromatic veggies and chicken.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-special-hot-spicy-noodles',
    chapter: 'Noodles',
    name: 'Special Hot and Spicy Noodles',
    price: 140,
    description: 'House signature fiery wok noodles loaded in Hot & Spicy special sauce.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },

  // =============================================================
  // 3. PASTA
  // =============================================================
  {
    id: 'hs-white-sauce-pasta',
    chapter: 'Pasta',
    name: 'White Sauce Pasta',
    price: 129,
    description: 'Creamy Alfredo penne pasta finished with herbs, cheese and sweet corn.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-red-sauce-pasta',
    chapter: 'Pasta',
    name: 'Red Sauce Pasta',
    price: 129,
    description: 'Tangy tomato garlic arrabbiata penne pasta with herbs and chilli flakes.',
    isVeg: true,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-pasta',
    chapter: 'Pasta',
    name: 'Chicken Pasta',
    price: 149,
    description: 'Creamy rich penne pasta tossed with tender spiced chicken strips.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },

  // =============================================================
  // 4. TANDOORI
  // =============================================================
  {
    id: 'hs-tandoori-chicken-half',
    chapter: 'Tandoori',
    name: 'Tandoori Chicken (Half)',
    price: 199,
    description: 'Half clay-oven roasted spiced tandoori chicken served with mint chutney.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-tandoori-chicken-full',
    chapter: 'Tandoori',
    name: 'Tandoori Chicken (Full)',
    price: 349,
    description: 'Whole marinated chicken slow-roasted in our charcoal tandoor.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-tikka',
    chapter: 'Tandoori',
    name: 'Chicken Tikka',
    price: 219,
    description: 'Classic smoky boneless chicken tikka seared over glowing charcoal.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-malai-tikka',
    chapter: 'Tandoori',
    name: 'Chicken Malai Tikka (6pc)',
    price: 199,
    description: '6 pieces of velvety cream, cashew and cardamom-marinated chicken tikka.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-afghani-tikka',
    chapter: 'Tandoori',
    name: 'Chicken Afghani Tikka (6pc)',
    price: 219,
    description: '6 rich creamy Afghani style grilled chicken pieces.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-hariyali-tikka',
    chapter: 'Tandoori',
    name: 'Chicken Hariyali Tikka (6pc)',
    price: 210,
    description: '6 vibrant mint, coriander and green chilli marinated chicken tikka.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-seekh-kebab',
    chapter: 'Tandoori',
    name: 'Chicken Seekh Kebab (6pc)',
    price: 179,
    description: '6 skewered spiced minced chicken seekh kebabs grilled over charcoal.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-reshami-kebab',
    chapter: 'Tandoori',
    name: 'Chicken Reshami Kebab (6pc)',
    price: 199,
    description: '6 delicate silky spiced chicken reshami kebabs.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },

  // =============================================================
  // 5. ROLLS
  // =============================================================
  {
    id: 'hs-egg-roll',
    chapter: 'Rolls',
    name: 'Egg Roll',
    price: 49,
    description: 'Flaky golden paratha layered with seasoned egg, sliced onions and lime.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-egg-chicken-roll',
    chapter: 'Rolls',
    name: 'Egg Chicken Roll',
    price: 79,
    description: 'Flaky wrap stuffed with egg and tender spiced roasted chicken.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-double-egg-roll',
    chapter: 'Rolls',
    name: 'Double Egg Roll',
    price: 69,
    description: 'Hearty flaky roll layered with double egg, crisp onions and sauces.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-double-egg-chicken-roll',
    chapter: 'Rolls',
    name: 'Double Egg Chicken Roll',
    price: 99,
    description: 'Double-egg flaky laccha paratha generously filled with spiced chicken.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-roll',
    chapter: 'Rolls',
    name: 'Chicken Roll',
    price: 69,
    description: 'Classic flaky roll wrapped with juicy spiced chicken and onions.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-spring-roll',
    chapter: 'Rolls',
    name: 'Chicken Spring Roll',
    price: 49,
    description: 'Crispy golden fried spring rolls stuffed with shredded chicken and veggies.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-cheese-spring-roll',
    chapter: 'Rolls',
    name: 'Chicken Cheese Spring Roll',
    price: 79,
    description: 'Crunchy golden spring rolls packed with spiced chicken and melted cheese.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },

  // =============================================================
  // 6. FRIED RICE
  // =============================================================
  {
    id: 'hs-veg-fried-rice',
    chapter: 'Fried Rice',
    name: 'Veg Fried Rice',
    price: 119,
    description: 'Fragrant wok-tossed rice with crisp garden vegetables and soy aromatics.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-egg-fried-rice',
    chapter: 'Fried Rice',
    name: 'Egg Fried Rice',
    price: 129,
    description: 'Fluffy wok-tossed fried rice with scrambled egg and fresh scallions.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-fried-rice',
    chapter: 'Fried Rice',
    name: 'Chicken Fried Rice',
    price: 149,
    description: 'Classic smoky wok fried rice tossed with tender spiced chicken.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-special-chicken-fried-rice',
    chapter: 'Fried Rice',
    name: 'Special Chicken Fried Rice',
    price: 169,
    description: 'Chef special rich wok-fried rice loaded with extra spiced chicken.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-mixed-fried-rice',
    chapter: 'Fried Rice',
    name: 'Mixed Fried Rice',
    price: 199,
    description: 'Hearty mixed fried rice tossed with chicken, egg and garden veggies.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },

  // =============================================================
  // 7. BURGER
  // =============================================================
  {
    id: 'hs-chicken-fillet-burger',
    chapter: 'Burger',
    name: 'Chicken Fillet Burger',
    price: 89,
    description: 'Crispy golden fried chicken fillet with lettuce and mayo.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-chicken-fillet-cheese-burger',
    chapter: 'Burger',
    name: 'Chicken Fillet with Cheese Burger',
    price: 110,
    description: 'Juicy fried chicken breast topped with melted cheddar cheese.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-egg-burger',
    chapter: 'Burger',
    name: 'Egg Burger',
    price: 49,
    description: 'Classic toasted bun packed with spiced egg patty and fresh veggies.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-hot-spicy-special-burger',
    chapter: 'Burger',
    name: 'Hot Spicy Special Burger',
    price: 199,
    description: 'Signature loaded Hot & Spicy tower burger stacked with juicy fillets, cheddar & fiery house sauce.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-hot-spicy-paneer-burger',
    chapter: 'Burger',
    name: 'Hot Spicy Paneer Burger',
    price: 129,
    description: 'Crispy spiced cottage cheese paneer patty with fresh lettuce, melted cheese and creamy dip.',
    isVeg: true,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-hot-spicy-fish-burger',
    chapter: 'Burger',
    name: 'Hot Spicy Fish Burger',
    price: 149,
    description: 'Golden-fried crispy fish fillet burger finished with zesty tartar sauce and crunchy slaw.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-double-fillet-burger',
    chapter: 'Burger',
    name: 'Double Fillet Burger',
    price: 149,
    description: 'Twin golden-fried crispy chicken fillets stacked with cheddar cheese and signature mayo.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },

  // =============================================================
  // 8. PIZZA
  // =============================================================
  {
    id: 'hs-veg-cheese-pizza',
    chapter: 'Pizza',
    name: 'Veg Cheese Pizza',
    price: 149,
    description: 'Loaded with mozzarella cheese and garden-fresh vegetables.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'pizza',
    inStock: true,
  },
  {
    id: 'hs-chicken-cheese-pizza',
    chapter: 'Pizza',
    name: 'Chicken Cheese Pizza',
    price: 179,
    description: 'Tender chicken cubes with rich cheese and herbs.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'pizza',
    inStock: true,
  },
  {
    id: 'hs-crispy-chicken-cheese-pizza',
    chapter: 'Pizza',
    name: 'Crispy Chicken Cheese Pizza',
    price: 199,
    description: 'Golden crispy chicken chunks with gooey melted cheese.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'pizza',
    inStock: true,
  },
  {
    id: 'hs-hot-special-pizza',
    chapter: 'Pizza',
    name: 'Hot Special Pizza',
    price: 229,
    description: 'Chef special signature recipe with rich toppings and cheese.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'pizza',
    inStock: true,
  },
  {
    id: 'hs-hot-and-spicy-pizza',
    chapter: 'Pizza',
    name: 'Hot & Spicy Pizza',
    price: 349,
    description: 'Fiery spicy sauce, sliced peppers, spiced chicken and extra cheese.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'pizza',
    inStock: true,
  },

  // =============================================================
  // 9. SANDWICH & BREAD
  // =============================================================
  {
    id: 'hs-veg-cheese-sandwich',
    chapter: 'Sandwich & Bread',
    name: 'Veg Cheese Sandwich',
    price: 49,
    description: 'Grilled bread filled with fresh vegetables and molten cheese.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-chicken-cheese-sandwich',
    chapter: 'Sandwich & Bread',
    name: 'Chicken Cheese Sandwich',
    price: 59,
    description: 'Toasted bread layered with succulent spiced chicken and cheese.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-garlic-chicken-bread-m',
    chapter: 'Sandwich & Bread',
    name: 'Garlic Chicken Bread (Medium)',
    price: 199,
    description: 'Medium warm oven-toasted garlic bread loaded with spiced chicken and melted mozzarella.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'pizza',
    inStock: true,
  },
  {
    id: 'hs-garlic-chicken-bread-l',
    chapter: 'Sandwich & Bread',
    name: 'Garlic Chicken Bread (Large)',
    price: 299,
    description: 'Large sharing oven-toasted garlic bread loaded with tender chicken, herbs and mozzarella.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'pizza',
    inStock: true,
  },

  // =============================================================
  // 10. CRISPY BROAST & MEALS
  // =============================================================
  {
    id: 'hs-broast',
    chapter: 'Crispy Broast & Meals',
    name: 'Broast (4 Pcs Chicken + Fries)',
    price: 299,
    description: '4 pcs crispy broasted chicken + golden french fries.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-broast-soft-drink',
    chapter: 'Crispy Broast & Meals',
    name: 'Broast Combo (4 Pcs + Fries + Soft Drink)',
    price: 319,
    description: '4 pcs crispy broasted chicken + fries + chilled soft drink.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-single-broast-meal',
    chapter: 'Crispy Broast & Meals',
    name: 'Single Broast Meal',
    price: 129,
    description: '1 pc chicken + french fries + soft drink + wings.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-regular-broast-meal',
    chapter: 'Crispy Broast & Meals',
    name: 'Regular Broast Meal',
    price: 189,
    description: '2 pcs chicken + french fries + soft drink + wings.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-jumbo-broast-meal',
    chapter: 'Crispy Broast & Meals',
    name: 'Jumbo Broast Meal',
    price: 299,
    description: '3 pcs chicken + french fries + soft drink + wings.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-family-broast',
    chapter: 'Crispy Broast & Meals',
    name: 'Family Broast',
    price: 649,
    description: '6 pcs chicken + Large fries + 2 Soft drinks + Pizza + wings.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-broast-bucket',
    chapter: 'Crispy Broast & Meals',
    name: 'Broast Bucket',
    price: 699,
    description: '8 pcs chicken + Large fries + 2 Soft drinks + Burger + wings.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },

  // =============================================================
  // 11. KEBABS
  // =============================================================
  {
    id: 'hs-chicken-tangdi-kebab',
    chapter: 'Kebabs',
    name: 'Chicken Tangdi Kebab (6 pcs)',
    price: 249,
    description: '6 charcoal-grilled juicy chicken drumsticks marinated in spiced yogurt.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-boti-kebab',
    chapter: 'Kebabs',
    name: 'Chicken Boti Kebab (6 pcs)',
    price: 210,
    description: '6 succulent boneless chicken boti cubes roasted over glowing embers.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-garlic-kebab',
    chapter: 'Kebabs',
    name: 'Chicken Garlic Kebab (6 pcs)',
    price: 229,
    description: '6 fragrant roasted garlic and herb marinated tender chicken kebabs.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-tandoori-chicken-wings',
    chapter: 'Kebabs',
    name: 'Tandoori Chicken Wings (8 pcs)',
    price: 229,
    description: '8 smoky charcoal-roasted tandoori chicken wings brushed with butter.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },

  // =============================================================
  // 12. MOMOS
  // =============================================================
  {
    id: 'hs-chicken-steamed-momo',
    chapter: 'Momos',
    name: 'Chicken Steamed Momo',
    price: 49,
    description: 'Soft steamed chicken dumplings served with signature red chilli chutney.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'momos',
    inStock: true,
  },
  {
    id: 'hs-chicken-fried-momo',
    chapter: 'Momos',
    name: 'Chicken Fried Momo',
    price: 59,
    description: 'Crispy golden fried chicken momos paired with spicy garlic dip.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'momos',
    inStock: true,
  },
  {
    id: 'hs-chicken-schezwan-momo',
    chapter: 'Momos',
    name: 'Chicken Schezwan Momo',
    price: 69,
    description: 'Pan-tossed chicken dumplings glazed in fiery house schezwan sauce.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'momos',
    inStock: true,
  },
  {
    id: 'hs-chicken-tandoori-momo',
    chapter: 'Momos',
    name: 'Chicken Tandoori Momo',
    price: 89,
    description: 'Smoky clay-oven roasted tandoori chicken momos with mint chutney.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'momos',
    inStock: true,
  },
  {
    id: 'hs-chicken-kfc-momo',
    chapter: 'Momos',
    name: 'Chicken KFC Momo',
    price: 79,
    description: 'Extra-crunchy spiced crumb-fried chicken momos, golden outside and juicy inside.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'momos',
    inStock: true,
  },
  {
    id: 'hs-momo-platter',
    chapter: 'Momos',
    name: 'Momo Platter',
    price: 199,
    description: 'Sharing platter featuring steamed, fried, schezwan and tandoori momos.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'momos',
    inStock: true,
  },

  // =============================================================
  // 13. CHICKEN WINGS
  // =============================================================
  {
    id: 'hs-chicken-wings-s',
    chapter: 'Chicken Wings',
    name: 'Chicken Wings (Small)',
    price: 119,
    description: 'Crispy seasoned golden chicken wings, small portion.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-wings-m',
    chapter: 'Chicken Wings',
    name: 'Chicken Wings (Medium)',
    price: 189,
    description: 'Medium portion of crunchy savory spiced chicken wings.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-wings-l',
    chapter: 'Chicken Wings',
    name: 'Chicken Wings (Large)',
    price: 279,
    description: 'Large sharing platter of juicy crispy chicken wings.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },

  // =============================================================
  // 14. SNACKS & SPECIALS
  // =============================================================
  {
    id: 'hs-french-fries-s',
    chapter: 'Snacks & Specials',
    name: 'French Fries (Small)',
    price: 49,
    description: 'Crispy golden salted potato fries served with classic ketchup dip.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-french-fries-m',
    chapter: 'Snacks & Specials',
    name: 'French Fries (Medium)',
    price: 79,
    description: 'Medium basket of crisp golden salted french fries.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-french-fries-l',
    chapter: 'Snacks & Specials',
    name: 'French Fries (Large)',
    price: 99,
    description: 'Large sharing portion of crispy golden salted potato fries.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-peri-fries-s',
    chapter: 'Snacks & Specials',
    name: 'Peri Peri French Fries (Small)',
    price: 59,
    description: 'Golden crisp fries dusted with zesty peri-peri masala.',
    isVeg: true,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-peri-fries-m',
    chapter: 'Snacks & Specials',
    name: 'Peri Peri French Fries (Medium)',
    price: 89,
    description: 'Medium basket of crunchy fries tossed in bold peri-peri seasoning.',
    isVeg: true,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-peri-fries-l',
    chapter: 'Snacks & Specials',
    name: 'Peri Peri French Fries (Large)',
    price: 110,
    description: 'Large sharing basket of fiery peri-peri spiced french fries.',
    isVeg: true,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-chicken-popcorn-s',
    chapter: 'Snacks & Specials',
    name: 'Chicken Popcorn (Small)',
    price: 69,
    description: 'Bite-sized crispy golden fried chicken popcorn with savory spice.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-chicken-popcorn-m',
    chapter: 'Snacks & Specials',
    name: 'Chicken Popcorn (Medium)',
    price: 99,
    description: 'Medium pack of crunchy golden spiced chicken popcorn bites.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-chicken-popcorn-l',
    chapter: 'Snacks & Specials',
    name: 'Chicken Popcorn (Large)',
    price: 129,
    description: 'Large sharing pack of juicy crispy fried chicken popcorn.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-cheese-ball-s',
    chapter: 'Snacks & Specials',
    name: 'Chicken Cheese Ball (6 Pcs) · Small',
    price: 99,
    description: '6 golden crispy chicken balls filled with gooey melted cheese.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-cheese-ball-m',
    chapter: 'Snacks & Specials',
    name: 'Chicken Cheese Ball (6 Pcs) · Medium',
    price: 119,
    description: '6 medium crunchy chicken cheese balls with molten cheddar center.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-cheese-ball-l',
    chapter: 'Snacks & Specials',
    name: 'Chicken Cheese Ball (6 Pcs) · Large',
    price: 149,
    description: '6 jumbo crisp chicken cheese balls stuffed with creamy cheese.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-chicken-nuggets',
    chapter: 'Snacks & Specials',
    name: 'Chicken Nuggets (8 Pcs)',
    price: 149,
    description: '8 crispy golden tender chicken nuggets served with signature dip.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-chicken-lollipop',
    chapter: 'Snacks & Specials',
    name: 'Chicken Lollipop (6 Pcs)',
    price: 210,
    description: '6 crispy glazed chicken drumettes tossed with garlic and scallions.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-cheese-pocket',
    chapter: 'Snacks & Specials',
    name: 'Chicken Cheese Pocket (6 Pcs)',
    price: 149,
    description: '6 crunchy golden pockets stuffed with spiced chicken and melted cheese.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-crispy-chicken',
    chapter: 'Snacks & Specials',
    name: 'Crispy Chicken',
    price: 119,
    description: 'Crunchy golden-fried spiced chicken strips, hot and succulent.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-crispy-baby-corn',
    chapter: 'Snacks & Specials',
    name: 'Crispy Baby Corn',
    price: 119,
    description: 'Crunchy golden baby corn tossed in zesty chilli garlic seasoning.',
    isVeg: true,
    isSpicy: true,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-chicken-chatpata',
    chapter: 'Snacks & Specials',
    name: 'Chicken Chatpata',
    price: 149,
    description: 'Crispy spiced boneless chicken tossed with tangy chaat masala, chillies & lime.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-chicken-pop-dumpling',
    chapter: 'Snacks & Specials',
    name: 'Chicken Pop Dumpling (8 Pcs)',
    price: 149,
    description: '8 golden bite-sized crispy fried chicken dumplings served with spicy dip.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'momos',
    inStock: true,
  },
  {
    id: 'hs-chicken-cheese-burst-ball',
    chapter: 'Snacks & Specials',
    name: 'Chicken Cheese Burst Ball (5 Pcs)',
    price: 169,
    description: '5 extra-crispy chicken spheres bursting with rich molten liquid cheese inside.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },

  // =============================================================
  // 15. FISH
  // =============================================================
  {
    id: 'hs-fish-finger',
    chapter: 'Fish',
    name: 'Fish Finger (3 pcs)',
    price: 120,
    description: '3 golden panko-crumbed crispy fish fingers served with house tartar dip.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-fish-fry',
    chapter: 'Fish',
    name: 'Fish Fry (10 pcs)',
    price: 140,
    description: '10 crisp herb-marinated fried fish bites dusted with mild spices and kasundi.',
    isVeg: false,
    isSpicy: true,
    imageKey: 'burger',
    inStock: true,
  },
  {
    id: 'hs-fish-spring-roll',
    chapter: 'Fish',
    name: 'Fish Spring Roll (2 pcs)',
    price: 149,
    description: '2 flaky crunchy spring rolls stuffed with spiced flaked fish and aromatic herbs.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'noodles',
    inStock: true,
  },
  {
    id: 'hs-fish-cutlet',
    chapter: 'Fish',
    name: 'Fish Cutlet (2 pcs)',
    price: 159,
    description: '2 classic Bengali-style golden crumb-fried fish cutlets served crisp with salad.',
    isVeg: false,
    isSpicy: false,
    imageKey: 'burger',
    inStock: true,
  },

  // =============================================================
  // 16. NAAN
  // =============================================================
  {
    id: 'hs-naan-plain',
    chapter: 'Naan',
    name: 'Naan Plain',
    price: 20,
    description: 'Soft, pillowy traditional flatbread baked fresh on the hot tandoor wall.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },
  {
    id: 'hs-butter-naan',
    chapter: 'Naan',
    name: 'Butter Naan',
    price: 30,
    description: 'Warm tandoor-baked leavened naan generously brushed with melted butter.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'tandoor',
    inStock: true,
  },

  // =============================================================
  // 17. MILKSHAKES
  // =============================================================
  {
    id: 'hs-mango-milkshake',
    chapter: 'Milkshakes',
    name: 'Mango Milkshake',
    price: 119,
    description: 'Thick creamy chilled Alphonso mango milkshake.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-strawberry-milkshake',
    chapter: 'Milkshakes',
    name: 'Strawberry Milkshake',
    price: 110,
    description: 'Velvety chilled strawberry milkshake topped with cream.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-kesar-milkshake',
    chapter: 'Milkshakes',
    name: 'Kesar Milkshake',
    price: 110,
    description: 'Aromatic saffron and cardamom-infused chilled creamy milkshake.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-chocolate-milkshake',
    chapter: 'Milkshakes',
    name: 'Chocolate Milkshake',
    price: 119,
    description: 'Rich dark chocolate thickshake blended smooth with cocoa drizzle.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-butterscotch-milkshake',
    chapter: 'Milkshakes',
    name: 'Butterscotch Milkshake',
    price: 119,
    description: 'Creamy caramel butterscotch milkshake topped with praline crunch.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },

  // =============================================================
  // 18. BEVERAGES
  // =============================================================
  {
    id: 'hs-soft-drinks',
    chapter: 'Beverages',
    name: 'Soft Drinks',
    price: 29,
    description: 'Chilled sparkling aerated soft drink served over ice.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-masala-cold-drinks',
    chapter: 'Beverages',
    name: 'Masala Cold Drinks',
    price: 39,
    description: 'Chilled fizzy cola spiced with tangy chaat masala and fresh lime.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-cappuccino',
    chapter: 'Beverages',
    name: 'Cappuccino',
    price: 59,
    description: 'Freshly brewed hot espresso with rich velvety steamed milk foam.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-black-coffee',
    chapter: 'Beverages',
    name: 'Black Coffee',
    price: 70,
    description: 'Bold aromatic freshly brewed hot black coffee.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-lemon-tea',
    chapter: 'Beverages',
    name: 'Lemon Tea',
    price: 15,
    description: 'Refreshing hot spiced tea infused with tangy fresh lemon.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-cold-coffee',
    chapter: 'Beverages',
    name: 'Cold Coffee',
    price: 119,
    description: 'Chilled blended espresso cafe cold coffee topped with creamy froth.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },

  // =============================================================
  // 19. DESSERT
  // =============================================================
  {
    id: 'hs-choco-lava-ice-cream',
    chapter: 'Dessert',
    name: 'Choco Lava with Ice Cream',
    price: 99,
    description: 'Warm molten dark chocolate lava cake served alongside creamy vanilla ice cream.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-chocolate-brownie-ice-cream',
    chapter: 'Dessert',
    name: 'Chocolate Brownie with Ice Cream',
    price: 99,
    description: 'Warm fudgy chocolate walnut brownie topped with a chilled scoop of ice cream.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
  {
    id: 'hs-chocolate-pastry-ice-cream',
    chapter: 'Dessert',
    name: 'Chocolate Pastry with Ice Cream',
    price: 129,
    description: 'Rich layered chocolate truffle pastry paired with smooth vanilla ice cream.',
    isVeg: true,
    isSpicy: false,
    imageKey: 'frappe',
    inStock: true,
  },
];

export const DEFAULT_GAMING_RATES: GamingRates = {
  pool15Price: 60,
  pool30Price: 120,
  ps5HourlyPrice: 200,
};
