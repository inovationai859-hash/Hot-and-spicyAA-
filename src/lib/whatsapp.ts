export interface WhatsAppLaunchResult {
  nativeUrl: string;
  webUrl: string;
  usedNativeScheme: boolean;
}

export function buildWhatsAppUrls(digits: string, encodedText: string): {
  nativeUrl: string;
  webUrl: string;
} {
  const cleanDigits = digits.replace(/\D/g, '');
  return {
    nativeUrl: `whatsapp://send?phone=${cleanDigits}&text=${encodedText}`,
    webUrl: `https://wa.me/${cleanDigits}?text=${encodedText}`,
  };
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
}

/**
 * Must be called synchronously inside a user click/submit handler so browsers
 * preserve user activation and hand off straight to WhatsApp without routing
 * the current page to an intermediate screen or third-party landing page.
 */
export function launchWhatsAppDirectly(
  digits: string,
  encodedText: string
): WhatsAppLaunchResult {
  const { nativeUrl, webUrl } = buildWhatsAppUrls(digits, encodedText);
  const mobile = isMobileDevice();

  try {
    const link = document.createElement('a');
    link.href = mobile ? nativeUrl : webUrl;
    if (!mobile) {
      link.target = '_blank';
    }
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Toast fallback button lets the user trigger WhatsApp manually if restricted
  }

  return { nativeUrl, webUrl, usedNativeScheme: mobile };
}
