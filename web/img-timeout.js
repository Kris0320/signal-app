/* Signal · images that hang count as failed.
 *
 * On a network that cannot reach a site (an iPhone test on 2026-12-02: every overseas image host timed out while
 * every China-hosted one loaded), an image neither loads nor errors; it just waits, and the card shows an empty box.
 * Every picture in the app already has an onerror fallback (next step of the image ladder, a tile, or removal), so
 * after TIMEOUT ms an unfinished image gets a synthetic "error" event, which runs that same fallback.
 */
(() => {
  "use strict";
  const TIMEOUT = 5000;
  const PATIENT = 15000;  // large cover images (data-patient): slow over a VPN, but they do arrive
  const seen = new WeakMap();  // img -> { src, t } when we started waiting for that src

  setInterval(() => {
    const now = Date.now();
    for (const img of document.images) {
      if (!img.getAttribute("src") || img.complete) { seen.delete(img); continue; }
      // Lazy images only start loading near the screen; only time those that are visible now.
      const r = img.getBoundingClientRect();
      const visible = img.getClientRects().length > 0 && r.bottom > -200 && r.top < innerHeight + 200 && r.width > 0;
      if (!visible) { seen.delete(img); continue; }
      const s = seen.get(img);
      if (!s || s.src !== img.currentSrc + img.src) { seen.set(img, { src: img.currentSrc + img.src, t: now }); continue; }
      if (now - s.t < (img.dataset.patient ? PATIENT : TIMEOUT)) continue;
      seen.delete(img);
      const stuck = img.src;
      img.dataset.timedout = "1";                    // the fallback may skip retrying a host that hangs
      img.dispatchEvent(new Event("error"));         // run the element's own fallback
      if (img.isConnected && img.src === stuck) img.removeAttribute("src");  // no fallback: stop waiting, show nothing
    }
  }, 1000);
})();
