import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Calendar,
  Clock,
  Users,
  Phone,
  User,
  MapPin,
  Trophy,
  AlertCircle,
} from 'lucide-react';
import { ReservationRequest } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../context/CatalogContext';
import { useToast } from '../context/ToastContext';
import { WhatsAppIcon } from './WhatsAppIcon';
import { playOrderConfirmed, playWhatsAppClick } from '../utils/sound';
import { useDialogKeyboard, scrollFocusedInputIntoView } from '../hooks/useDialogKeyboard';
import { getIstDateString } from '../lib/orderNormalizer';
import { normalizeWhatsAppDigits } from '../lib/venueCatalog';
import { launchWhatsAppDirectly } from '../lib/whatsapp';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefillType?: 'dining' | 'pool';
}

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { saveBookingRecord } = useAuth();
  const { gamingRates, venueSettings } = useCatalog();
  const { showToast } = useToast();
  const dialogRef = useRef<HTMLDivElement>(null);

  const whatsappDigits = normalizeWhatsAppDigits(venueSettings.whatsappNumber);
  const whatsappDisplay = venueSettings.whatsappNumber;

  const [poolDuration, setPoolDuration] = useState<'15min' | '30min' | ''>('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [date, setDate] = useState(() => getIstDateString());
  const [timeSlot, setTimeSlot] = useState('07:00 PM');
  const [guests, setGuests] = useState<2 | 4 | null>(null);
  const [specialRequests, setSpecialRequests] = useState('');
  const [is18Confirmed, setIs18Confirmed] = useState(false);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setValidationError('');
    }
  }, [isOpen]);

  // Accurate venue hours: 1:30 PM – 10:00 PM (Kitchen last order: 9:30 PM)
  const timeSlots = [
    '01:30 PM',
    '02:30 PM',
    '04:00 PM',
    '05:30 PM',
    '07:00 PM',
    '08:00 PM',
    '09:00 PM',
    '09:30 PM',
  ];

  const handleReset = () => {
    setValidationError('');
    setPoolDuration('');
    setGuests(null);
    onClose();
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!poolDuration) {
      setValidationError('Please select your 8-Ball Pool duration (15 min or 30 min).');
      return;
    }

    if (!name.trim()) {
      setValidationError('Please enter your full name.');
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setValidationError('Please enter a valid 10-digit WhatsApp / phone number.');
      return;
    }

    if (!address.trim()) {
      setValidationError('Please enter your address / locality.');
      return;
    }

    if (guests !== 2 && guests !== 4) {
      setValidationError('Please select the number of guests (2 or 4 people).');
      return;
    }

    if (!is18Confirmed) {
      setValidationError('You must confirm you are 18 years or older to reserve.');
      return;
    }

    const formattedPhone = `+91 ${cleanPhone}`;
    const trimmedName = name.trim();
    const trimmedAddress = address.trim();
    const trimmedNotes = specialRequests.trim();

    const bookingPayload: ReservationRequest = {
      name: trimmedName,
      phone: formattedPhone,
      address: trimmedAddress,
      bookingType: 'pool',
      poolDuration,
      date,
      timeSlot,
      guests,
      specialRequests: trimmedNotes,
      is18Confirmed: true,
    };

    const experienceLabel = '8-Ball Pool Match';
    const poolDurationLabel =
      poolDuration === '15min'
        ? `15 Minutes (₹${gamingRates.pool15Price})`
        : `30 Minutes (₹${gamingRates.pool30Price})`;

    const whatsappText = encodeURIComponent(
      `*HOT & SPICY - 8-BALL POOL BOOKING*\n` +
      `Experience: ${experienceLabel}\n` +
      `Pool Duration: ${poolDurationLabel}\n` +
      `--------------------------------\n` +
      `Name: ${trimmedName}\n` +
      `WhatsApp: ${formattedPhone}\n` +
      `Address: ${trimmedAddress}\n` +
      `Date: ${date}\n` +
      `Time Slot: ${timeSlot}\n` +
      `Guests: ${guests}\n` +
      `18+ Confirmed: YES\n` +
      (trimmedNotes ? `Note: ${trimmedNotes}\n` : '') +
      `--------------------------------\n` +
      `Please confirm our 8-Ball Pool slot booking!`
    );

    // Log booking in background (keepalive) so WhatsApp opens synchronously inside the user gesture
    void saveBookingRecord(bookingPayload).catch(() => {});

    playOrderConfirmed();
    playWhatsAppClick();
    const { webUrl } = launchWhatsAppDirectly(whatsappDigits, whatsappText);

    handleReset();
    showToast({
      variant: 'booking',
      title: 'Opening WhatsApp',
      description: `${experienceLabel} — ${poolDurationLabel} on ${date} at ${timeSlot}`,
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

  useDialogKeyboard(isOpen, handleReset, dialogRef);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="booking-backdrop"
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={handleReset}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[1100] flex items-center justify-center p-3 sm:p-4 bg-[rgba(0,0,0,0.75)] overscroll-none"
        >
          <motion.div
            ref={dialogRef}
            key="booking-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xl rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden max-h-[92dvh] sm:max-h-[90dvh] flex flex-col text-black focus:outline-none"
          >
            {/* Header (Crisp White & Black matching Order Cart) */}
            <div className="shrink-0 p-5 sm:p-6 bg-white border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-neutral-100 border border-neutral-300 text-black shrink-0">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="booking-modal-title" className="font-luxury text-xl sm:text-2xl font-bold text-black">
                    Book 8-Ball Pool Slot
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-neutral-700 hover:text-black hover:bg-neutral-100 border border-transparent hover:border-neutral-200 cursor-pointer"
                aria-label="Close modal"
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
              className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y chat-scroll-contain space-y-5 bg-white text-black"
            >
              <form onSubmit={handleBookingSubmit} className="space-y-4 text-xs">
                {validationError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{validationError}</span>
                  </div>
                )}

                {/* 8-Ball Pool Session Duration Selector */}
                <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] uppercase tracking-wider font-semibold text-black flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-neutral-700" />
                      <span>1. Select 8-Ball Pool Duration *</span>
                    </label>
                    <span className="text-[10px] font-mono text-neutral-600 uppercase">
                      15m or 30m
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        setPoolDuration('15min');
                        setValidationError('');
                      }}
                      aria-pressed={poolDuration === '15min'}
                      className={`p-3 rounded-xl border text-left cursor-pointer flex items-center justify-between gap-2 ${
                        poolDuration === '15min'
                          ? 'border-black bg-black text-white shadow-sm'
                          : 'border-neutral-300 bg-white text-black hover:border-black'
                      }`}
                    >
                      <div>
                        <span className="block font-bold text-xs sm:text-sm">15 Minutes</span>
                        <span
                          className={`block text-[10px] ${
                            poolDuration === '15min' ? 'text-neutral-300' : 'text-neutral-600'
                          }`}
                        >
                          Quick match
                        </span>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          poolDuration === '15min' ? 'text-white' : 'text-black'
                        }`}
                      >
                        ₹{gamingRates.pool15Price}
                      </span>
                    </motion.button>

                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        setPoolDuration('30min');
                        setValidationError('');
                      }}
                      aria-pressed={poolDuration === '30min'}
                      className={`p-3 rounded-xl border text-left cursor-pointer flex items-center justify-between gap-2 ${
                        poolDuration === '30min'
                          ? 'border-black bg-black text-white shadow-sm'
                          : 'border-neutral-300 bg-white text-black hover:border-black'
                      }`}
                    >
                      <div>
                        <span className="block font-bold text-xs sm:text-sm">30 Minutes</span>
                        <span
                          className={`block text-[10px] ${
                            poolDuration === '30min' ? 'text-neutral-300' : 'text-neutral-600'
                          }`}
                        >
                          Extended session
                        </span>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          poolDuration === '30min' ? 'text-white' : 'text-black'
                        }`}
                      >
                        ₹{gamingRates.pool30Price}
                      </span>
                    </motion.button>
                  </div>
                </div>

                {/* Name & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-neutral-700" />
                      <span>Full Name *</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter full name"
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
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit WhatsApp number"
                        className="w-full bg-white border border-neutral-300 rounded-xl pl-12 pr-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-neutral-700" />
                    <span>Address / Locality *</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Enter address or locality"
                    className="w-full bg-white border border-neutral-300 rounded-xl px-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                  />
                </div>

                {/* Date & Slot */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-neutral-700" />
                      <span>Date *</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-white border border-neutral-300 rounded-xl px-3 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black focus:outline-none focus:border-black"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-black font-semibold mb-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-neutral-700" />
                      <span>Time Slot *</span>
                    </label>
                    <select
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      className="w-full bg-white border border-neutral-300 rounded-xl px-3 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black focus:outline-none focus:border-black"
                    >
                      {timeSlots.map((ts) => (
                        <option key={ts} value={ts} className="bg-white text-black">
                          {ts}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Guests (2 or 4 People) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="text-[11px] text-black font-semibold flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-neutral-700" />
                      <span>How many guests? *</span>
                    </label>
                    <span className="text-[10px] font-mono text-neutral-600 uppercase">
                      2 or 4 People
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {([2, 4] as const).map((count) => {
                      const isSelected = guests === count;
                      return (
                        <motion.button
                          key={count}
                          type="button"
                          whileHover={{ y: -1.5, scale: 1.01 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            setGuests(count);
                            setValidationError('');
                          }}
                          aria-pressed={isSelected}
                          className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-xs font-bold cursor-pointer flex items-center justify-center gap-2 ${
                            isSelected
                              ? 'border-black bg-black text-white shadow-sm'
                              : 'border-neutral-300 bg-white text-neutral-700 hover:border-black hover:text-black'
                          }`}
                        >
                          <Users className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-neutral-700'}`} />
                          <span>{count} People</span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-black font-semibold mb-1">
                    Notes / Match Preference (Optional)
                  </label>
                  <input
                    type="text"
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Optional match preference"
                    className="w-full bg-white border border-neutral-300 rounded-xl px-3.5 min-h-[44px] text-base sm:text-xs scroll-my-4 text-black placeholder-neutral-400 focus:outline-none focus:border-black"
                  />
                </div>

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

                <motion.button
                  whileHover={{ y: -1.5, scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="w-full min-h-[48px] rounded-xl bg-black hover:bg-neutral-800 text-white font-bold text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <WhatsAppIcon className="w-4 h-4 text-white" />
                  <span>Book via WhatsApp ({whatsappDisplay})</span>
                </motion.button>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
