/**
 * Locks page scrolling behind a full-screen layer (menu, image viewer) and
 * returns a function that unlocks it. Pinning the body in place works on iOS
 * Safari, where overflow: hidden alone does not, and the exact scroll
 * position is restored afterwards.
 */
export function lockScroll() {
  const y = window.scrollY;
  const body = document.body.style;
  const prev = { position: body.position, top: body.top, left: body.left, right: body.right };
  body.position = "fixed";
  body.top = `-${y}px`;
  body.left = "0";
  body.right = "0";
  document.documentElement.dataset.scrollLocked = "";
  const path = window.location.pathname;
  return () => {
    Object.assign(body, prev);
    delete document.documentElement.dataset.scrollLocked;
    // After navigating away (e.g. from the menu) the new page keeps its own position.
    if (window.location.pathname === path) window.scrollTo({ top: y, left: 0, behavior: "instant" });
  };
}
