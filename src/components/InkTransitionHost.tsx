'use client';

import React, { useEffect } from 'react';
import { inkTransition } from '../ink/inkTransition';

interface InkTransitionHostProps {
  routeKey: string;
}

/**
 * Lightweight mount for the keyboard shortcut ('T') and smooth theme toggle controller.
 */
export const InkTransitionHost: React.FC<InkTransitionHostProps> = () => {
  useEffect(() => {
    inkTransition.mount();
    return () => {
      inkTransition.unmount();
    };
  }, []);

  return null;
};
