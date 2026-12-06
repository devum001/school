/** Returns fixed topbar bottom offset when the mobile/tablet topbar is sticky/fixed, else 0. */
export function getStickyViewportTop(): number {
  if (typeof document === 'undefined') return 0;
  const topbar = document.querySelector('.topbar') as HTMLElement | null;
  if (!topbar) return 0;
  const style = window.getComputedStyle(topbar);
  if (style.position !== 'sticky' && style.position !== 'fixed') return 0;
  const rect = topbar.getBoundingClientRect();
  return rect.height > 0 && rect.bottom > 0 && rect.top <= 1 ? Math.round(rect.bottom) : 0;
}
