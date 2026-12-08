// If a cover photo or inline image fails to load, swap in a second photo source,
// then a soft gradient, so the layout never shows a broken image icon.
const GRADIENT =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f2a26"/><stop offset="1" stop-color="#e5482b"/></linearGradient></defs><rect width="1400" height="900" fill="url(#g)"/></svg>'
  );

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);

export function installImageFallback() {
  document.addEventListener(
    "error",
    (e) => {
      const el = e.target;
      if (!(el instanceof HTMLImageElement) || el.classList.contains("avatar")) return;
      const step = Number(el.dataset.fallback || 0);
      if (step === 0) {
        el.dataset.fallback = "1";
        el.src = `https://picsum.photos/seed/inkwell-${hash(el.src) % 1000}/1400/900`;
      } else if (step === 1) {
        el.dataset.fallback = "2";
        el.src = GRADIENT;
      }
    },
    true
  );
}
