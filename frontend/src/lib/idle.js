/** Does something once the browser has a moment, after a wait. Gives what calls it off. */
export function whenIdle(go, wait) {
  let idle = null;
  const timer = setTimeout(() => { if (window.requestIdleCallback) idle = requestIdleCallback(go, { timeout: 2000 }); else go(); }, wait);
  return () => { clearTimeout(timer); if (idle !== null) cancelIdleCallback(idle); };
}
