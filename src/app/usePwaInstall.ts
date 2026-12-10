import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallWindow = Window & { __deferredPrompt?: InstallPromptEvent | null };

function getPrompt() {
  return typeof window === 'undefined' ? null : (window as InstallWindow).__deferredPrompt ?? null;
}
function subscribePrompt(notify: () => void) {
  const beforeInstall = (event: Event) => {
    event.preventDefault();
    (window as InstallWindow).__deferredPrompt = event as InstallPromptEvent;
    notify();
  };
  const installed = () => {
    (window as InstallWindow).__deferredPrompt = null;
    notify();
  };
  window.addEventListener('beforeinstallprompt', beforeInstall);
  window.addEventListener('pwa-prompt-ready', notify);
  window.addEventListener('appinstalled', installed);
  return () => {
    window.removeEventListener('beforeinstallprompt', beforeInstall);
    window.removeEventListener('pwa-prompt-ready', notify);
    window.removeEventListener('appinstalled', installed);
  };
}
const serverPrompt = () => null;

export function usePwaInstall() {
  const deferredPrompt = useSyncExternalStore(subscribePrompt, getPrompt, serverPrompt);

  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  });

  useEffect(() => {
    const handleInstalled = () => setIsInstalled(true);
    window.addEventListener('appinstalled', handleInstalled);
    return () => window.removeEventListener('appinstalled', handleInstalled);
  }, []);

  const ua = typeof window !== 'undefined' ? window.navigator.userAgent.toLowerCase() : '';
  const platform = typeof window !== 'undefined' ? (window.navigator.platform || '') : '';

  // iOS (iPhone, iPad, iPod, or iPadOS with desktop Safari UA)
  const isIos =
    typeof window !== 'undefined' &&
    (/iphone|ipad|ipod/.test(ua) ||
      (platform === 'MacIntel' && window.navigator.maxTouchPoints > 1));

  const isIosChrome = isIos && /crios/.test(ua);
  const isIosFirefox = isIos && /fxios/.test(ua);
  const isIosEdge = isIos && /edgios/.test(ua);
  const isIosSafari = isIos && !isIosChrome && !isIosFirefox && !isIosEdge;

  // macOS (Apple PC) - desktop Mac, excluding iPads with touch
  const isMac =
    typeof window !== 'undefined' &&
    !isIos &&
    (/macintosh|mac os x/.test(ua) || platform.toLowerCase().includes('mac'));

  const isMacSafari =
    isMac && /safari/.test(ua) && !/chrome|chromium|edg|firefox/.test(ua);
  const isMacChrome = isMac && (/chrome|chromium/.test(ua) || /edg/.test(ua));

  const isAndroid = typeof window !== 'undefined' && /android/.test(ua);
  const isWindows = typeof window !== 'undefined' && /windows|win32/.test(ua);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    const promptEvent =
      deferredPrompt || getPrompt();

    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        (window as InstallWindow).__deferredPrompt = null;
        window.dispatchEvent(new Event('pwa-prompt-ready'));
        if (choice && choice.outcome === 'accepted') {
          setIsInstalled(true);
        }
        return true;
      } catch (err) {
        console.error('PWA install error', err);
      }
    }
    return false;
  }, [deferredPrompt]);

  const hasNativePrompt = Boolean(
    deferredPrompt || getPrompt()
  );

  return {
    isInstallable: !isInstalled,
    isInstalled,
    isIos,
    isIosChrome,
    isIosSafari,
    isMac,
    isMacSafari,
    isMacChrome,
    isAndroid,
    isWindows,
    hasNativePrompt,
    promptInstall,
  };
}
