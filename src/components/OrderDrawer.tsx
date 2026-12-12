import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CartItem } from '../types';
import {
  X,
  ShoppingBag,
  Trash2,
  ArrowLeft,
  ArrowRight,
  User,
  Phone,
  MapPin,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../context/CatalogContext';
import { useToast } from '../context/ToastContext';
import { WhatsAppIcon } from './WhatsAppIcon';
import { playOrderConfirmed, playWhatsAppClick } from '../utils/sound';
import { useDialogKeyboard, scrollFocusedInputIntoView } from '../hooks/useDialogKeyboard';
import { useOrderingCutoff } from '../hooks/useOrderingCutoff';
import {
  getOrderingCutoffLabel,
  isOrderingClosedAfterCutoff,
  normalizeWhatsAppDigits,
} from '../lib/venueCatalog';
import { launchWhatsAppDirectly } from '../lib/whatsapp';
import { LoungeFloorMap } from './LoungeFloorMap';

interface OrderDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (index: number, newQty: number) => void;
  onRemoveItem: (index: number) => void;
  onClearCart: () => void;
}

const LOUNGE_TABLES = [1, 2, 3, 4, 5, 6] as const;

export const OrderDrawer: React.FC<OrderDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}) => {
  const { saveOrderRecord } = useAuth();
  const { venueSettings } = useCatalog();
  const { showToast } = useToast();
  const drawerRef = useRef<HTMLDivElement>(null);

  const whatsappDigits = normalizeWhatsAppDigits(venueSettings.whatsappNumber);
  const whatsappDisplay = venueSettings.whatsappNumber;
  const { isClosed, cutoffLabel } = useOrderingCutoff(venueSettings);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [selectedTable, setSelectedTable] = useState<number | null>(null);
  const [takeawayTime, setTakeawayTime] = useState('ASAP');
  const [diningMode, setDiningMode] = useState<'dine-in' | 'takeaway' | 'delivery'>('dine-in');
  const [is18Confirmed, setIs18Confirmed] = useState(false);
  const [orderError, setOrderError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setOrderError('');
    }
  }, [isOpen]);

  const subtotal = items.reduce((sum, item) => sum + item.combo.price * item.quantity, 0);

  const handleCloseDrawer = () => {
    setOrderError('');
    onClose();
  };

  const handleWhatsAppOrder = () => {
    setOrderError('');

    if (isOrderingClosedAfterCutoff(venueSettings)) {
      setOrderError(
        `Restaurant orders and 8-Ball Pool bookings are closed after ${getOrderingCutoffLabel(venueSettings)} IST. We reopen daily at ${venueSettings.openingTime}.`
      );
      return;
    }

    if (items.length === 0) {
      setOrderError('Your order bag is empty.');
      return;
    }

    const trimmedName = customerName.trim();
    if (!trimmedName) {
      setOrderError('Please enter your name.');
      return;
    }

    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setOrderError('Please enter a valid 10-digit WhatsApp / phone number.');
      return;
    }

    const isDineIn = diningMode === 'dine-in';
    const isTakeaway = diningMode === 'takeaway';
    const isDelivery = diningMode === 'delivery';
    const trimmedAddress = customerAddress.trim();

    if (isDineIn) {
      if (!selectedTable || !LOUNGE_TABLES.includes(selectedTable as (typeof LOUNGE_TABLES)[number])) {
        setOrderError('Please select your dining table number (Table 1 to Table 6).');
        return;
      }
    } else if (isDelivery && !trimmedAddress) {
      setOrderError('Please enter your delivery address.');
      return;
    }

    if (!is18Confirmed) {
      setOrderError('You must confirm you are 18 years of age or older to order.');
      return;
    }

    const formattedPhone = `+91 ${cleanPhone}`;
    const storedLocation = isDineIn
      ? `Dine-In Lounge — Table ${selectedTable}`
      : isDelivery
      ? trimmedAddress
      : 'Takeaway Counter';
    const orderRef = `ORD${Date.now().toString(36).toUpperCase()}`;

    const itemsSummary = items
      .map((it, idx) => {
        const detailsParts: string[] = [it.variant === 'veg' ? 'Pure Veg' : 'Classic'];
        const cleanDrink = (it.drinkChoice || '').trim();
        if (cleanDrink) {
          detailsParts.push(cleanDrink);
        }
        return `${idx + 1}. ${it.combo.name} x${it.quantity} (${detailsParts.join(' | ')}) - ₹${it.combo.price * it.quantity}${
          it.specialInstructions ? ` [Note: ${it.specialInstructions}]` : ''
        }`;
      })
      .join('\n');

    const now = new Date();
    const istOrderTime = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now);
    const istOrderDate = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(now);

    const cleanPreferredTime = takeawayTime.trim();
    const takeawayTimeSummary =
      cleanPreferredTime && cleanPreferredTime.toUpperCase() !== 'ASAP'
        ? `${istOrderTime}, ${istOrderDate} (Requested: ${cleanPreferredTime})`
        : `${istOrderTime}, ${istOrderDate} (ASAP)`;

    const rawMessage = isDineIn
      ? `*HOT & SPICY - DINE-IN LOUNGE ORDER*\n` +
        `Order Ref: #${orderRef}\n` +
        `Mode: Dine-In / Lounge\n` +
        `Table No: Table ${selectedTable}\n` +
        `Venue: ${venueSettings.address}\n` +
        `--------------------------------\n` +
        `Customer: ${trimmedName}\n` +
        `WhatsApp No: ${formattedPhone}\n` +
        `18+ Confirmed: YES\n` +
        `--------------------------------\n` +
        `ITEMS:\n${itemsSummary}\n` +
        `--------------------------------\n` +
        `*TOTAL PAYABLE: ₹${subtotal}*\n` +
        `Kitchen Last Order ${venueSettings.kitchenLastOrder}`
      : isTakeaway
      ? `*HOT & SPICY - TAKEAWAY ORDER*\n` +
        `Order Ref: #${orderRef}\n` +
        `Mode: Takeaway (Self Pickup)\n` +
        `Pickup Time: ${takeawayTimeSummary}\n` +
        `Pickup Venue: ${venueSettings.address}\n` +
        `--------------------------------\n` +
        `Customer: ${trimmedName}\n` +
        `WhatsApp No: ${formattedPhone}\n` +
        `18+ Confirmed: YES\n` +
        `--------------------------------\n` +
        `ITEMS:\n${itemsSummary}\n` +
        `--------------------------------\n` +
        `*TOTAL PAYABLE: ₹${subtotal}*\n` +
        `Kitchen Last Order ${venueSettings.kitchenLastOrder}`
      : `*HOT & SPICY - DELIVERY ORDER*\n` +
        `Order Ref: #${orderRef}\n` +
        `Mode: Home Delivery\n` +
        `Order Time: ${takeawayTimeSummary}\n` +
        `--------------------------------\n` +
        `Customer: ${trimmedName}\n` +
        `WhatsApp No: ${formattedPhone}\n` +
        `Delivery Address: ${trimmedAddress}\n` +
        `18+ Confirmed: YES\n` +
        `--------------------------------\n` +
        `ITEMS:\n${itemsSummary}\n` +
        `--------------------------------\n` +
        `*TOTAL PAYABLE: ₹${subtotal}*\n` +
        `From: ${venueSettings.address} · Kitchen Last Order ${venueSettings.kitchenLastOrder}`;

    // Save order in background (keepalive) so WhatsApp opens synchronously inside user gesture
    void saveOrderRecord({
      customerName: trimmedName,
      phone: formattedPhone,
      address: storedLocation,
      diningMode,
      itemsSummary,
      subtotal,
      is18Confirmed: true,
    }).catch(() => {});

    playOrderConfirmed();
    playWhatsAppClick();
    const { webUrl } = launchWhatsAppDirectly(whatsappDigits, encodeURIComponent(rawMessage));

    onClearCart();
    handleCloseDrawer();
    showToast({
      variant: 'success',
      title: 'Opening WhatsApp',
      description: `${
        isDineIn ? `Table ${selectedTable}` : isDelivery ? 'Delivery' : 'Takeaway'
      } · ₹${subtotal}`,
      durationMs: 5000,
      action: {
        label: 'Open WhatsApp',
        onClick: () => {
          const link = document.createElement('a');
          link.href = webUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.style.display = 'none';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        },
      },
    });
  };

  useDialogKeyboard(isOpen, handleCloseDrawer, drawerRef);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="order-backdrop"
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={handleCloseDrawer}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[1100] flex justify-end bg-[rgba(0,0,0,0.75)] overscroll-none"
        >
          <motion.div
            ref={drawerRef}
            key="order-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-drawer-title"
            tabIndex={-1}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-l border-neutral-200 h-[100dvh] sm:h-full flex flex-col justify-between shadow-2xl text-black will-change-transform focus:outline-none"
          >
            {/* Header (Crisp White & Black) */}
            <div className="shrink-0 p-4 sm:p-5 bg-white border-b border-neutral-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="inline-flex items-center gap-1.5 px-2.5 min-h-[40px] rounded-xl bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 text-black text-xs font-bold cursor-pointer shrink-0"
                  aria-label="Back to menu"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="p-2 rounded-xl bg-neutral-100 border border-neutral-300 text-black shrink-0 hidden min-[360px]:flex">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="order-drawer-title" className="font-luxury text-base sm:text-lg font-bold text-black truncate">
                    Your Order Cart
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseDrawer}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-neutral-700 hover:text-black hover:bg-neutral-100 border border-transparent hover:border-neutral-200 cursor-pointer shrink-0"
                aria-label="Close order drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div
              data-lenis-prevent
              data-dialog-scroll
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onFocusCapture={scrollFocusedInputIntoView}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y chat-scroll-contain p-5 space-y-4 bg-white text-black"
            >
              {isClosed && (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5"
                >
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      Orders &amp; Pool Bookings Closed After {cutoffLabel} IST
                    </div>
                    <p className="text-[11px] text-amber-900">
                      Kitchen last order is {cutoffLabel}. Restaurant orders and 8-Ball Pool bookings reopen daily at {venueSettings.openingTime}.
                    </p>
                  </div>
                </div>
              )}

              {items.length === 0 ? (
                <div className="text-center py-16 space-y-4">
                  <ShoppingBag className="w-12 h-12 text-neutral-300 mx-auto" />
                  <p className="text-sm font-semibold text-black">
                    Your order bag is empty
                  </p>
                  <p className="text-xs text-neutral-600 max-w-xs mx-auto">
                    {isClosed
                      ? `Kitchen last order is ${cutoffLabel} IST. Ordering reopens daily at ${venueSettings.openingTime}.`
                      : `Flip through the Digital Book Menu to add dishes before ${cutoffLabel} last order.`}
                  </p>

                  <button
                    type="button"
                    onClick={handleCloseDrawer}
                    className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-xl bg-white border border-neutral-300 hover:border-black text-black text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Menu</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {items.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-bold text-black text-sm font-luxury">
                              {item.combo.name}
                            </h4>
                            <div className="text-[11px] text-neutral-600 mt-0.5">
                              {item.variant === 'veg' ? 'Pure Veg' : 'Classic'}
                              {item.drinkChoice?.trim() ? ` · ${item.drinkChoice.trim()}` : ''}
                            </div>
                            {item.specialInstructions && (
                              <div className="text-[10px] text-neutral-700 italic mt-0.5">
                                Note: {item.specialInstructions}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(idx)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-black hover:bg-[rgba(229,229,229,0.7)] cursor-pointer shrink-0"
                            aria-label={`Remove ${item.combo.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-neutral-200">
                          <div className="flex items-center gap-2 bg-white border border-neutral-300 rounded-lg p-0.5">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(idx, item.quantity - 1)}
                              className="w-8 h-8 rounded bg-black text-white flex items-center justify-center font-bold cursor-pointer hover:bg-neutral-800"
                              aria-label="Decrease quantity"
                            >
                              -
                            </button>
                            <span className="font-bold text-black px-2 tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(idx, item.quantity + 1)}
                              className="w-8 h-8 rounded bg-black text-white flex items-center justify-center font-bold cursor-pointer hover:bg-neutral-800"
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>

                          <div className="font-bold text-black text-sm tabular-nums">
                            ₹{item.combo.price * item.quantity}
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={onClearCart}
                      className="text-[11px] text-neutral-600 hover:text-black underline inline-flex items-center justify-center min-h-[36px] px-3 mx-auto block cursor-pointer"
                    >
                      Clear all items
                    </button>
                  </div>

                  <div className="pt-3 border-t border-neutral-200 space-y-3.5 text-xs">
                      {orderError && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span>{orderError}</span>
                        </div>
                      )}

                      {/* Mode Switcher */}
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-neutral-700 font-semibold mb-1.5">
                          Dining Mode
                        </label>
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setDiningMode('dine-in');
                              setOrderError('');
                            }}
                            aria-pressed={diningMode === 'dine-in'}
                            className={`min-h-[42px] px-2 rounded-xl border font-bold cursor-pointer leading-tight ${
                              diningMode === 'dine-in'
                                ? 'border-black bg-black text-white'
                                : 'border-neutral-300 bg-white text-neutral-700 hover:border-black hover:text-black'
                            }`}
                          >
                            Dine-In / Lounge
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDiningMode('takeaway');
                              setOrderError('');
                            }}
                            aria-pressed={diningMode === 'takeaway'}
                            className={`min-h-[42px] px-2 rounded-xl border font-bold cursor-pointer ${
                              diningMode === 'takeaway'
                                ? 'border-black bg-black text-white'
                                : 'border-neutral-300 bg-white text-neutral-700 hover:border-black hover:text-black'
                            }`}
                          >
                            Takeaway
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDiningMode('delivery');
                              setOrderError('');
                            }}
                            aria-pressed={diningMode === 'delivery'}
                            className={`min-h-[42px] px-2 rounded-xl border font-bold cursor-pointer ${
                              diningMode === 'delivery'
                                ? 'border-black bg-black text-white'
                                : 'border-neutral-300 bg-white text-neutral-700 hover:border-black hover:text-black'
                            }`}
                          >
                            Delivery
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-neutral-700" />
                          <span>Your Name *</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Enter your name"
                          className="w-full bg-white border border-neutral-300 rounded-xl px-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-neutral-700" />
                          <span>WhatsApp Number (+91) *</span>
                        </label>
                        <div className="relative flex items-center">
                          <span className="absolute left-3.5 text-sm sm:text-xs font-bold text-black pointer-events-none">
                            +91
                          </span>
                          <input
                            type="tel"
                            inputMode="numeric"
                            required
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder="10-digit WhatsApp number"
                            className="w-full bg-white border border-neutral-300 rounded-xl pl-12 pr-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                          />
                        </div>
                      </div>

                      {diningMode === 'dine-in' ? (
                        <div>
                          <label className="block text-[11px] text-black font-semibold mb-1.5 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-neutral-700" />
                            <span>Lounge Floor Map (Select Table 1 – 6) *</span>
                          </label>
                          <LoungeFloorMap
                            selectedTable={selectedTable}
                            onSelectTable={(tableNo) => {
                              setSelectedTable(tableNo);
                              setOrderError('');
                            }}
                          />
                        </div>
                      ) : diningMode === 'takeaway' ? (
                        <>
                          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-start gap-2.5 text-xs">
                            <MapPin className="w-4 h-4 text-black shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold text-black block">
                                Self-Pickup Counter
                              </span>
                              <span className="text-[11px] text-neutral-700">
                                {venueSettings.address}
                              </span>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-neutral-700" />
                              <span>Pickup Time (Included in WhatsApp)</span>
                            </label>
                            <input
                              type="text"
                              value={takeawayTime}
                              onChange={(e) => setTakeawayTime(e.target.value)}
                              placeholder="ASAP or preferred pickup time"
                              className="w-full bg-white border border-neutral-300 rounded-xl px-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-neutral-700" />
                              <span>Delivery Address *</span>
                            </label>
                            <input
                              type="text"
                              required
                              value={customerAddress}
                              onChange={(e) => setCustomerAddress(e.target.value)}
                              placeholder="Enter full delivery address"
                              className="w-full bg-white border border-neutral-300 rounded-xl px-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-neutral-700" />
                              <span>Delivery Time (Included in WhatsApp)</span>
                            </label>
                            <input
                              type="text"
                              value={takeawayTime}
                              onChange={(e) => setTakeawayTime(e.target.value)}
                              placeholder="ASAP or preferred delivery time"
                              className="w-full bg-white border border-neutral-300 rounded-xl px-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                            />
                          </div>
                        </>
                      )}

                      <label
                        className={`p-3 rounded-xl border cursor-pointer select-none flex items-center gap-2.5 ${
                          is18Confirmed
                            ? 'bg-neutral-100 border-black text-black'
                            : 'bg-neutral-50 border-neutral-300 text-neutral-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={is18Confirmed}
                          onChange={(e) => setIs18Confirmed(e.target.checked)}
                          className="w-4 h-4 accent-black cursor-pointer shrink-0"
                        />
                        <span className="font-bold text-xs text-black">
                          I confirm I am 18 years or older *
                        </span>
                      </label>
                    </div>
                </>
              )}
            </div>

            {/* Footer */}
            {items.length > 0 && (
              <div className="shrink-0 p-5 bg-white border-t border-neutral-200 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-neutral-600 font-medium">Subtotal</span>
                  <span className="font-bold text-black text-lg tabular-nums">
                    ₹{subtotal}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isClosed}
                  onClick={handleWhatsAppOrder}
                  className={`w-full min-h-[48px] rounded-xl font-bold text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 transition-transform duration-100 ${
                    isClosed
                      ? 'bg-neutral-300 text-neutral-600 cursor-not-allowed shadow-none'
                      : 'bg-black hover:bg-neutral-800 text-white cursor-pointer active:scale-[0.98]'
                  }`}
                >
                  {isClosed ? (
                    <>
                      <Clock className="w-4 h-4" />
                      <span>Orders Closed After {cutoffLabel}</span>
                    </>
                  ) : (
                    <>
                      <WhatsAppIcon className="w-4 h-4 text-white" />
                      <span>Order via WhatsApp ({whatsappDisplay})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>

                <p className="text-[10px] text-center text-neutral-600">
                  {isClosed
                    ? `No restaurant or pool orders are accepted after ${cutoffLabel} IST.`
                    : 'Directly opens WhatsApp with your complete order message.'}
                </p>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
