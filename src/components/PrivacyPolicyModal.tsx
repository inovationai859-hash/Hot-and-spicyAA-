import React, { useRef } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { useDialogKeyboard } from '../hooks/useDialogKeyboard';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { venueSettings } = useCatalog();
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogKeyboard(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  return (
    <div
      data-lenis-prevent
      onClick={onClose}
      className="hs-modal-backdrop fixed inset-0 z-[1100] flex items-center justify-center p-3 sm:p-4 bg-[rgba(0,0,0,0.75)] overscroll-none"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-policy-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="hs-modal-panel relative w-full max-w-2xl rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col text-black focus:outline-none"
      >
        {/* Header */}
        <div className="shrink-0 p-5 sm:p-6 bg-white border-b border-neutral-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-neutral-100 border border-neutral-300 text-black shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="privacy-policy-title"
                className="font-luxury text-xl sm:text-2xl font-bold text-black"
              >
                Privacy Policy
              </h2>
              <p className="text-[11px] text-neutral-600">
                Hot &amp; Spicy · {venueSettings.address}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-neutral-700 hover:text-black hover:bg-neutral-100 border border-transparent hover:border-neutral-200 cursor-pointer"
            aria-label="Close Privacy Policy"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div
          data-lenis-prevent
          data-dialog-scroll
          className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y space-y-5 text-xs sm:text-sm text-neutral-800 leading-relaxed"
        >
          <section className="space-y-1.5">
            <h3 className="font-bold text-sm sm:text-base text-black">
              1. Information We Collect
            </h3>
            <p>
              When you place an order or reserve an 8-Ball Pool slot at Hot &amp; Spicy, we collect only the details needed to fulfill your request:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-neutral-700">
              <li>
                <strong className="text-black">Food Orders:</strong> Your name, 10-digit WhatsApp phone number, selected dining table (Table 1–6) for Dine-In, preferred pickup time for Takeaway (no customer address required), or delivery address for Delivery orders, plus order items and optional preparation notes.
              </li>
              <li>
                <strong className="text-black">8-Ball Pool Bookings:</strong> Your name, 10-digit WhatsApp phone number, session duration (15 or 30 minutes), preferred date and time slot, guest count, and 18+ age confirmation.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-sm sm:text-base text-black">
              2. How We Use Your Information
            </h3>
            <p>
              Your contact details and booking selections are used strictly to prepare your dishes, manage table and 8-Ball Pool availability at our Bansberia venue, and open your pre-filled reservation or order directly in WhatsApp. We do not sell, rent, or share your phone number or personal details with third-party marketers or data brokers.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-sm sm:text-base text-black">
              3. WhatsApp Direct Handoff
            </h3>
            <p>
              When you confirm a pool booking or cart order, your browser opens WhatsApp directly with your summary addressed to our official venue desk ({venueSettings.whatsappNumber}). Messages sent inside WhatsApp are governed by WhatsApp’s own privacy terms once initiated by you.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-sm sm:text-base text-black">
              4. Browser Storage &amp; Interactive Map
            </h3>
            <p>
              We store only lightweight preferences in your browser’s local storage to remember your theme mode (Light/Dark) and dietary menu filter (All/Veg/Non-Veg). Our Location section embeds Google Maps to help you navigate to {venueSettings.address}.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-sm sm:text-base text-black">
              5. Ordering Hours, Age Policy &amp; Contact Us
            </h3>
            <p>
              Kitchen last order and 8-Ball Pool bookings close daily at{' '}
              <strong className="text-black">{venueSettings.kitchenLastOrder} IST</strong> (no restaurant or pool orders are accepted after {venueSettings.kitchenLastOrder}), and all orders require confirmation that you are 18 years or older. If you wish to update or remove a logged order or pool reservation record, contact our desk directly via phone or WhatsApp at{' '}
              <strong className="text-black">{venueSettings.whatsappNumber}</strong> or visit us at{' '}
              <strong className="text-black">{venueSettings.address}</strong>.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="shrink-0 p-4 sm:p-5 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 min-h-[42px] rounded-xl bg-black hover:bg-neutral-800 text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
