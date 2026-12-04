import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { safeFetchJson } from '../lib/safeFetch';
import type {
  DietaryPreference,
  ReservationRequest,
  UserOrderRecord,
} from '../types';

interface AuthContextType {
  loading: boolean;
  saveBookingRecord: (booking: ReservationRequest) => Promise<string>;
  saveOrderRecord: (order: Omit<UserOrderRecord, 'id' | 'createdAt'>) => Promise<string>;
  dietaryPreference: DietaryPreference;
  updateDietaryPreference: (pref: DietaryPreference) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const LEGACY_TOKEN_KEY = 'hs_auth_token';
const DIETARY_PREF_KEY = 'hs_dietary_pref';

function parseDietaryPreference(value: unknown): DietaryPreference | undefined {
  return value === 'all' || value === 'veg' || value === 'non-veg' ? value : undefined;
}

function readLocalDietaryPreference(): DietaryPreference {
  try {
    return parseDietaryPreference(localStorage.getItem(DIETARY_PREF_KEY)) ?? 'all';
  } catch {
    return 'all';
  }
}

function writeLocalDietaryPreference(pref: DietaryPreference): void {
  try {
    localStorage.setItem(DIETARY_PREF_KEY, pref);
  } catch {}
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dietaryPreference, setDietaryPreferenceState] = useState<DietaryPreference>(() =>
    readLocalDietaryPreference()
  );

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_TOKEN_KEY);
    } catch {}
  }, []);

  const updateDietaryPreference = useCallback((pref: DietaryPreference) => {
    const valid = parseDietaryPreference(pref);
    if (!valid) return;
    setDietaryPreferenceState(valid);
    writeLocalDietaryPreference(valid);
  }, []);

  const saveBookingRecord = useCallback(async (booking: ReservationRequest): Promise<string> => {
    const res = await safeFetchJson<{
      reservationId?: string;
      details?: Partial<ReservationRequest>;
      error?: string;
    }>('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(booking),
      keepalive: true,
    });

    if (!res.available) {
      const { createCustomerBookingInFirestore } = await import('../lib/firebaseStore');
      const fbCreated = await createCustomerBookingInFirestore('guest', booking, []);
      return fbCreated.reservationId;
    }

    if (!res.ok || !res.data?.reservationId) {
      throw new Error(res.error || 'Failed to log reservation.');
    }

    const reservationId = res.data.reservationId;
    // Mirror guest booking to Firestore cleanly for Admin Portal live view
    void import('../lib/firebaseStore')
      .then(({ createCustomerBookingInFirestore }) =>
        createCustomerBookingInFirestore('guest', booking, [], reservationId)
      )
      .catch(() => {});

    return reservationId;
  }, []);

  const saveOrderRecord = useCallback(
    async (order: Omit<UserOrderRecord, 'id' | 'createdAt'>): Promise<string> => {
      const res = await safeFetchJson<{
        orderId?: string;
        details?: { createdAt?: string; status?: UserOrderRecord['status'] };
        error?: string;
      }>('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order),
        keepalive: true,
      });

      if (!res.available) {
        const { createCustomerOrderInFirestore } = await import('../lib/firebaseStore');
        const createdFb = await createCustomerOrderInFirestore('guest', '', order);
        return createdFb.orderId;
      }

      if (!res.ok || !res.data?.orderId) {
        throw new Error(res.error || 'Failed to log order.');
      }

      const orderId = res.data.orderId;
      // Mirror guest order to Firestore cleanly for Admin Portal live view
      void import('../lib/firebaseStore')
        .then(({ createCustomerOrderInFirestore }) =>
          createCustomerOrderInFirestore('guest', '', order, orderId)
        )
        .catch(() => {});

      return orderId;
    },
    []
  );

  const contextValue = useMemo<AuthContextType>(
    () => ({
      loading: false,
      saveBookingRecord,
      saveOrderRecord,
      dietaryPreference,
      updateDietaryPreference,
    }),
    [saveBookingRecord, saveOrderRecord, dietaryPreference, updateDietaryPreference]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
