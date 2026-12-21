/**
 * Audit E-14 (PLAN D139): the candidates' and clients' apps re-fetch their live queries when the tab or app comes back to
 * the front, so a change staff made shows without an «Actualizar» button. At most once per `minGapMs`. Returns the stop function.
 */
export function refreshOnFocus(
  target: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>,
  refresh: () => void,
  now: () => number = Date.now,
  minGapMs = 30_000,
): () => void {
  let last = now();
  const onVisible = () => {
    if (target.visibilityState !== 'visible') return;
    const t = now();
    if (t - last < minGapMs) return;
    last = t;
    refresh();
  };
  target.addEventListener('visibilitychange', onVisible);
  return () => target.removeEventListener('visibilitychange', onVisible);
}
