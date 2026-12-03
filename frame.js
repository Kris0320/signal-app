/* Signal · event pictures shown whole (design review, 2026-12-03).
 *
 * Event posters were cropped to the middle of their frame, cutting off titles and faces. Now a poster whose shape
 * differs from its frame is shown whole, over a soft, dim blur of itself that fills the rest. (The poster hosts do
 * not let the page read pixels, so the edge-colour fill used for article pictures is not possible here.) City photos,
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
  const bg = document.createElement("img");
  bg.className = "frame-bg";
  bg.alt = "";
  bg.referrerPolicy = img.referrerPolicy || "no-referrer";
  bg.src = img.currentSrc || img.src;
  box.prepend(bg);
};
