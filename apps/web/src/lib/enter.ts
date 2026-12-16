/**
 * Tally habit: Enter moves to the next field. Skipped while a dropdown is open
 * (Enter then picks the option) and inside multi-line text. On the last field
 * Enter is left alone so a form can submit.
 */
export function advanceOnEnter(e: React.KeyboardEvent, container: HTMLElement | null): void {
  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || !container) return;
  const t = e.target as HTMLElement;
  if (
    t.getAttribute('aria-expanded') === 'true' ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'BUTTON'
  )
    return;
  const fields = Array.from(
    container.querySelectorAll<HTMLElement>(
      'input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([disabled]), textarea',
    ),
  ).filter((el) => el.offsetParent !== null || el === t);
  const i = fields.indexOf(t);
  const next = i >= 0 ? fields[i + 1] : undefined;
  if (next) {
    e.preventDefault();
    next.focus();
    (next as HTMLInputElement).select?.();
  }
}

/** True while a modal, the search palette or another dialog is open. */
export function overlayOpen(): boolean {
  return document.querySelector('[role=dialog]') !== null;
}
