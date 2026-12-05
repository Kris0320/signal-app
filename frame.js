/* Signal · event pictures shown whole (design review, 2026-12-03).
 *
 * Event posters were cropped to the middle of their frame, cutting off titles and faces. Now a poster whose shape
 * differs from its frame is shown whole; the rest is filled with its own edges, stretched and softened (frame-bg).
 * (The poster hosts do not let the page read pixels, so the flat edge-colour fill used for article pictures is not
 * possible here; drawing the edges on a canvas needs no reading.) City photos,
 * the last step of the event image ladder, stay full-bleed: cropping a photo of a skyline loses nothing.
 *
 *   <img ... onload="SignalFrame(this)">   (script.js ladderImg)
 */
window.SignalFrame = img => {
  const box = img.parentElement;
  if (!box || !img.naturalWidth) return;
  const photo = /wikimedia|wikipedia/.test(img.currentSrc || img.src);
  const fa = box.clientWidth / (box.clientHeight || 1), ia = img.naturalWidth / img.naturalHeight;
  const fits = Math.abs(ia - fa) / fa < 0.08;
  box.querySelector(":scope > .frame-bg")?.remove();
  box.classList.toggle("is-framed", !photo && !fits);
  if (photo || fits) return;
  // The fill: the poster's own outermost strip (2 %), stretched across the empty space on each side, then softened, so
  // the colour beside each edge is that edge's own colour (owner, 2026-12-05: a zoomed blur of the whole poster looked
  // lighter than it and did not join). A canvas may draw a picture from another host; only reading it back is blocked.
  const M = 12;                                  // the canvas reaches past the frame, so the blur has no dark rim
  const W = Math.round(box.clientWidth), H = Math.round(box.clientHeight);
  const nw = img.naturalWidth, nh = img.naturalHeight;
  const bg = document.createElement("canvas");
  bg.className = "frame-bg";
  bg.width = W + 2 * M; bg.height = H + 2 * M;
  const g = bg.getContext("2d");
  if (ia < fa) {                                 // narrower than the frame: fill left and right
    const cw = H * ia, gap = (W - cw) / 2, sw = Math.max(1, nw * 0.02);
    for (const [y, h] of [[0, H + 2 * M], [M, H]]) {   // first to the canvas's own edge, then lined up with the poster
      g.drawImage(img, 0, 0, sw, nh, 0, y, M + gap + 2, h);
      g.drawImage(img, nw - sw, 0, sw, nh, M + gap + cw - 2, y, gap + M + 2, h);
    }
    g.drawImage(img, M + gap, M, cw, H);
  } else {                                       // wider than the frame: fill above and below
    const ch = W / ia, gap = (H - ch) / 2, sh = Math.max(1, nh * 0.02);
    for (const [x, w] of [[0, W + 2 * M], [M, W]]) {
      g.drawImage(img, 0, 0, nw, sh, x, 0, w, M + gap + 2);
      g.drawImage(img, 0, nh - sh, nw, sh, x, M + gap + ch - 2, w, gap + M + 2);
    }
    g.drawImage(img, M, M + gap, W, ch);
  }
  box.prepend(bg);
};
