import type { WhatsAppDashboard } from './types';
interface MetaSdk {
  init(options: Record<string, unknown>): void;
  login(
    callback: (response: { authResponse?: { code?: string } }) => void,
    options: Record<string, unknown>,
  ): void;
}
declare global {
  interface Window {
    FB?: MetaSdk;
    fbAsyncInit?: () => void;
  }
}
let sdkPromise: Promise<MetaSdk> | undefined;
export function loadMetaSdk(config: WhatsAppDashboard['config']): Promise<MetaSdk> {
  if (!config.enabled || !config.appId || !config.configId || !config.version)
    return Promise.reject(new Error('WhatsApp setup is not enabled.'));
  if (!sdkPromise)
    sdkPromise = new Promise<MetaSdk>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        sdkPromise = undefined;
        reject(new Error('Meta did not load. Check your connection or browser privacy settings.'));
      }, 15000);
      const initialize = () => {
        if (!window.FB) return;
        window.FB.init({
          appId: config.appId,
          version: config.version,
          xfbml: false,
          autoLogAppEvents: false,
        });
        window.clearTimeout(timer);
        resolve(window.FB);
      };
      if (window.FB) {
        initialize();
        return;
      }
      window.fbAsyncInit = initialize;
      let script = document.querySelector<HTMLScriptElement>('#school-meta-sdk');
      if (!script) {
        script = document.createElement('script');
        script.id = 'school-meta-sdk';
        script.src = 'https://connect.facebook.net/en_US/sdk.js';
        script.async = true;
        script.onerror = () => {
          window.clearTimeout(timer);
          script?.remove();
          sdkPromise = undefined;
          reject(new Error('Meta could not load. Check your connection and retry.'));
        };
        document.head.append(script);
      }
    });
  return sdkPromise;
}
export function isMetaOrigin(origin: string) {
  return ['https://www.facebook.com', 'https://web.facebook.com', 'https://facebook.com'].includes(
    origin,
  );
}
export function launchMetaSignup(
  configId: string,
): Promise<{ code: string; accountId: string; phoneId: string }> {
  return new Promise((resolve, reject) => {
    let code = '',
      accountId = '',
      phoneId = '';
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', receive);
    };
    const complete = () => {
      if (code && accountId && phoneId) {
        cleanup();
        resolve({ code, accountId, phoneId });
      }
    };
    const receive = (event: MessageEvent) => {
      if (!isMetaOrigin(event.origin) || typeof event.data !== 'string') return;
      try {
        const payload = JSON.parse(event.data);
        if (payload.type !== 'WA_EMBEDDED_SIGNUP') return;
        if (payload.event === 'FINISH') {
          accountId = String(payload.data?.waba_id || '');
          phoneId = String(payload.data?.phone_number_id || '');
          complete();
        } else if (['CANCEL', 'ERROR'].includes(payload.event)) {
          cleanup();
          reject(new Error('Connection was not completed. You can try again.'));
        }
      } catch {
        /* Ignore unrelated window messages. */
      }
    };
    const timer = window.setTimeout(
      () => {
        cleanup();
        reject(new Error('Connection timed out. Start a new connection attempt.'));
      },
      5 * 60 * 1000,
    );
    window.addEventListener('message', receive);
    if (!window.FB) {
      cleanup();
      reject(new Error('Meta is not ready. Please retry.'));
      return;
    }
    window.FB.login(
      (response) => {
        code = response.authResponse?.code || '';
        if (!code) {
          cleanup();
          reject(new Error('Connection was cancelled.'));
        } else complete();
      },
      {
        config_id: configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: { setup: {} },
      },
    );
  });
}
