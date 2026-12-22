/*
 * Bookmark Scope - Domain & Page Manager
 * Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License.
 *
 * ui-utils.js — shared DOM helpers used by both popup.js and dashboard.js.
 * Keep this module free of any state or Chrome API calls so it stays
 * side-effect-free and easy to test.
 */

// Pages are drawn again as a whole, and a screen reader does not report text that is new together with its
// element. This element stays, so a change of its text is read out.
let liveRegion = null;
export function announce(text) {
  if (!liveRegion) {
    liveRegion = document.createElement('div');
    liveRegion.className = 'visually-hidden';
    liveRegion.setAttribute('role', 'status');
    document.body.append(liveRegion);
  }
  if (liveRegion.textContent !== text) liveRegion.textContent = text;
}

function focusLabel(node) {
  // Counts change with a redraw, the words do not.
  return (node.getAttribute('aria-label') || node.textContent || '').replace(/\p{N}+/gu, '').trim();
}

/**
 * Remembers the control in use before `root` is drawn again. The returned function
 * gives the focus to the same control, or to the one in its place, unless
 * something else has the focus by then. Only for keyboard use: after a mouse click
 * the page keeps the focus, so its single-key shortcuts go on working.
 */
export function rememberFocus(root) {
  const node = root.ownerDocument?.activeElement;
  if (!node || node === root || !root.contains?.(node) || node.closest('[role="dialog"], [role="menu"]') || !node.matches(':focus-visible')) return () => {};
  const selector = node.tagName.toLowerCase() + (node.classList[0] ? '.' + CSS.escape(node.classList[0]) : '');
  const label = focusLabel(node);
  const row = node.closest('[data-bookmark-id]')?.dataset.bookmarkId;
  const alike = (scope) => [...scope.querySelectorAll(selector)];
  const place = alike(root).indexOf(node);
  const labelPlace = alike(root).filter((other) => focusLabel(other) === label).indexOf(node);
  return () => {
    const current = root.ownerDocument.activeElement;
    if (current && current !== root.ownerDocument.body) return;
    const all = alike(root);
    const sameRow = row ? all.filter((other) => other.closest('[data-bookmark-id]')?.dataset.bookmarkId === row) : [];
    const named = (sameRow.length ? sameRow : all).filter((other) => focusLabel(other) === label);
    // A control that is gone from its row, such as Cancel, leaves the focus on the row.
    const next = named[sameRow.length ? 0 : labelPlace] || sameRow[0]?.closest('[data-bookmark-id]') || all[Math.min(place, all.length - 1)];
    next?.focus({ preventScroll: true });
  };
}

/**
 * Returns the hostname of a URL, or an empty string on any parse failure.
 * @param {string} url
 * @returns {string}
 */
export function getHostnameSafe(url) {
  try { return new URL(url).hostname || ''; } catch { return ''; }
}

/**
 * Builds the Chrome internal favicon URL for a given page URL.
 * Returns an empty string for non-http(s) URLs, on parse failure, or
 * when running in a browser without the `favicon` permission (Firefox).
 * Callers fall back to the letter-avatar treatment when this returns
 * an empty string, so no extra branching needed at the call site.
 * @param {string} url
 * @param {number} [size=32]
 * @returns {string}
 */
export function getChromeFaviconUrl(url, size = 32) {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) return '';
    // The /_favicon/ endpoint is a Chrome-only feature backed by the
    // `favicon` permission. In Firefox the request 404s, which is
    // visually fine (we fall back to the letter avatar) but generates
    // a console error per row. Detect Firefox and skip the request
    // outright. We import lazily to avoid a circular dependency with
    // browser-api.js.
    if (_isFirefox()) return '';
    return `/_favicon/?pageUrl=${encodeURIComponent(parsed.href)}&size=${size}`;
  } catch {
    return '';
  }
}

// Memoised one-time check so getChromeFaviconUrl stays cheap inside the
// virtual scroller's hot path. Resolved on first call, cached forever.
let _firefoxCheck = null;
function _isFirefox() {
  if (_firefoxCheck !== null) return _firefoxCheck;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.browser?.runtime?.getURL) {
      const url = globalThis.browser.runtime.getURL('');
      _firefoxCheck = typeof url === 'string' && url.startsWith('moz-extension://');
      return _firefoxCheck;
    }
  } catch {}
  _firefoxCheck = false;
  return false;
}

/** Test seam to reset the cached Firefox check. */
export function _resetFaviconBrowserCheckForTesting() {
  _firefoxCheck = null;
}

const shownToasts = new WeakMap();

/**
 * Empties the page for a redraw but leaves the message on it that is still current.
 * A new message element would lose a click that has begun, for example on Undo,
 * and screen readers would read the message again.
 */
export function clearForRedraw(root, toast) {
  for (const node of [...root.childNodes]) {
    if (!toast || shownToasts.get(node) !== toast) node.remove();
  }
}

/** Shows the current message, or takes the old one away. The element of an unchanged message stays. */
export function updateToast(root, toast, build) {
  const shown = root.querySelector('.toast');
  if (shown && toast && shownToasts.get(shown) === toast) return;
  shown?.remove();
  if (!toast) return;
  const node = build(toast);
  shownToasts.set(node, toast);
  root.append(node);
}

/**
 * Tells whether a site icon is a see-through shape in one very light or very dark
 * tone. Such an icon cannot be seen on a surface of the same tone. Browsers keep
 * the icon that a site offered for the theme of the browser, which can differ
 * from the theme chosen here.
 * @param {ArrayLike<number>} data  RGBA values
 * @returns {'light'|'dark'|''}
 */
export function getIconTone(data) {
  let shown = 0;
  let light = 0;
  let dark = 0;
  const pixels = data.length / 4;
  const linear = (value) => (value / 255) ** 2.2;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255;
    const luminance = 0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]);
    shown += alpha;
    if (luminance > 0.55) light += alpha;
    if (luminance < 0.06) dark += alpha;
  }
  // An icon that fills its whole square brings its own background.
  if (!shown || shown > pixels * 0.97) return '';
  if (light >= shown * 0.85) return 'light';
  return dark >= shown * 0.85 ? 'dark' : '';
}

const ICON_SAMPLE_PX = 16;
// The side panel can stay open for hours, so only the looks used last are kept.
export const ICON_LOOKS_MAX = 2048;
const iconLooks = new Map();
/** Returns the kept look of an icon, or makes it, and drops the one that was not used for the longest time. */
export function keepIconLook(src, make, looks = iconLooks) {
  const look = looks.get(src) || make();
  looks.delete(src);
  looks.set(src, look);
  if (looks.size > ICON_LOOKS_MAX) looks.delete(looks.keys().next().value);
  return look;
}
let iconCanvas = null;
function readIconPixels(img) {
  iconCanvas ||= new OffscreenCanvas(ICON_SAMPLE_PX, ICON_SAMPLE_PX).getContext('2d', { willReadFrequently: true });
  iconCanvas.clearRect(0, 0, ICON_SAMPLE_PX, ICON_SAMPLE_PX);
  iconCanvas.drawImage(img, 0, 0, ICON_SAMPLE_PX, ICON_SAMPLE_PX);
  return iconCanvas.getImageData(0, 0, ICON_SAMPLE_PX, ICON_SAMPLE_PX).data;
}

function readIconLook(img) {
  const look = { tone: '', pixels: '', isDefault: null };
  try {
    const data = readIconPixels(img);
    look.tone = getIconTone(data);
    if (look.tone) look.pixels = data.join();
  } catch { /* the icon is shown as it is */ }
  return look;
}

// The picture that the browser gives for a page without an icon. The address belongs to no site; nothing is sent.
let defaultIconPixels = null;
async function isDefaultIcon(look) {
  defaultIconPixels ||= (async () => {
    try {
      const img = new Image();
      img.src = getChromeFaviconUrl('https://no-icon.invalid/');
      await img.decode();
      return readIconPixels(img).join();
    } catch { return null; }
  })();
  const pixels = await defaultIconPixels;
  look.isDefault ??= look.pixels === pixels;
  look.pixels = '';
  return look.isDefault;
}

async function markIconTone(wrap, img) {
  const look = keepIconLook(img.src, () => readIconLook(img));
  if (look.tone && (look.isDefault ?? await isDefaultIcon(look))) wrap.dataset.iconDefault = '';
  wrap.dataset.iconTone = look.tone || 'mixed';
}

/**
 * Creates a favicon node for a bookmark list item.
 * Shows a letter-avatar fallback and lazily loads the Chrome favicon.
 * @param {{ url: string, title: string }} bookmark
 * @param {Function} create  — the host file's create(tag, className, text) helper
 * @returns {HTMLElement}
 */
export function createFaviconNode(bookmark, create) {
  const host = getHostnameSafe(bookmark.url);
  const wrap = create('div', 'item-favicon');
  const fallback = create('span', 'item-favicon-fallback',
    (host || bookmark.title || '?').trim().charAt(0).toUpperCase() || '?'
  );
  wrap.append(fallback);

  const chromeFaviconUrl = getChromeFaviconUrl(bookmark.url, 32);
  if (host && chromeFaviconUrl) {
    const img = create('img', 'item-favicon-img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', () => {
      wrap.classList.add('has-image');
      markIconTone(wrap, img);
    });
    img.addEventListener('error', () => {
      img.remove();
      wrap.classList.remove('has-image');
    }, { once: true });
    img.src = chromeFaviconUrl;
    wrap.prepend(img);
  }
  return wrap;
}

/**
 * Traps keyboard focus inside a container element (modal / dialog).
 * Returns a cleanup function that removes the listener.
 *
 * Usage:
 *   const release = trapFocus(modalEl);
 *   // later, when modal closes:
 *   release();
 *
 * @param {HTMLElement} container
 * @returns {() => void} cleanup function
 */
const focusTraps = new WeakMap();

export function trapFocus(container) {
  const ownerDocument = container.ownerDocument || document;
  const traps = focusTraps.get(ownerDocument) || [];
  focusTraps.set(ownerDocument, traps);
  const token = {};
  traps.push(token);
  const originalTabIndex = container.getAttribute('tabindex');
  const isActive = () => traps[traps.length - 1] === token;
  const FOCUSABLE = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'summary',
    '[tabindex]:not([tabindex="-1"])'
  ].join(', ');

  function getFocusable() {
    return Array.from(container.querySelectorAll(FOCUSABLE))
      .filter((el) => {
        if(el.disabled || el.type === 'hidden' || el.tabIndex < 0 || el.closest('[hidden]') || el.closest('[aria-hidden="true"]'))return false;
        for(let parent=el.parentElement;parent && parent!==container;parent=parent.parentElement){
          if(parent.tagName==='DETAILS' && !parent.open && parent.querySelector('summary')!==el)return false;
        }
        return true;
      });
  }

  function focusInside(last = false) {
    const focusable = getFocusable();
    if (focusable.length) (last ? focusable[focusable.length - 1] : focusable[0]).focus();
    else {
      container.setAttribute('tabindex', '-1');
      container.focus();
    }
  }

  function onFocusIn(event) {
    if (isActive() && !container.contains(event.target)) focusInside();
  }

  function onKeyDown(event) {
    if (!isActive() || event.key !== 'Tab') return;
    const focusable = getFocusable();
    if (!focusable.length) { event.preventDefault(); focusInside(); return; }

    if (!container.contains(ownerDocument.activeElement) || ownerDocument.activeElement === container) {
      event.preventDefault();
      focusInside(event.shiftKey);
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey) {
      if (ownerDocument.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    } else {
      if (ownerDocument.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  ownerDocument.addEventListener('keydown', onKeyDown, true);
  ownerDocument.addEventListener('focusin', onFocusIn, true);

  // Move focus into the modal on open — first focusable element
  focusInside();

  return () => {
    ownerDocument.removeEventListener('keydown', onKeyDown, true);
    ownerDocument.removeEventListener('focusin', onFocusIn, true);
    const index = traps.indexOf(token);
    if (index !== -1) traps.splice(index, 1);
    if (!traps.length) focusTraps.delete(ownerDocument);
    if (originalTabIndex === null) container.removeAttribute('tabindex');
    else container.setAttribute('tabindex', originalTabIndex);
  };
}

/**
 * Simple debounce: delays fn execution until ms have passed since the last call.
 * @param {Function} fn
 * @param {number} ms
 * @returns {Function}
 */
export function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
