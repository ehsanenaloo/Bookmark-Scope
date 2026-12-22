export const USER_GUIDE_URL = 'https://enaloo.com/apps/bookmark-scope/';

const DEFAULT_FOOTER_ITEMS =Object.freeze([
  Object.freeze({
    id: 'about',
    labelKey: 'About',
    messageKey: 'Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License.',
    ctaLabelKey: 'Open WebSite',
    showCtaButton: true,
    action: 'info'
  }),
  Object.freeze({
    id: 'github',
    labelKey: 'GitHub',
    messageKey: 'Source code, releases, and project details.',
    ctaLabelKey: 'Open GitHub',
    showCtaButton: true,
    url: 'https://github.com/ehsanenaloo/Bookmark-Scope',
    action: 'link'
  }),
  Object.freeze({
    id: 'rate',
    labelKey: 'Rate',
    messageKey: 'Enjoying the extension? A good rating helps the extension build trust faster.',
    ctaLabelKey: 'Rate On Store',
    showCtaButton: true,
    action: 'link'
  }),
  Object.freeze({
    id: 'support',
    labelKey: 'Support',
    messageKey: 'Saving you time? Help keep the project going.',
    ctaLabelKey: 'Support',
    showCtaButton: true,
    url: 'https://enaloo.com/support/',
    action: 'link'
  })
]);

export const DEFAULT_FOOTER_NAV_CONFIG = Object.freeze({
  autoRotate: true,
  rotateEveryMs: 5000,
  storeExtensionId: '',
  items: DEFAULT_FOOTER_ITEMS
});

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeBoolean(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

function normalizeRotateEveryMs(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeString(value, fallback = '') {
  const normalized = typeof value === 'string' ? value.trim() : '';
  return normalized || fallback;
}

function normalizeFooterItem(item, fallbackItem, index) {
  const source = isPlainObject(item) ? item : {};
  const fallback = fallbackItem || {};
  return {
    id: normalizeString(source.id, normalizeString(fallback.id, `item-${index + 1}`)),
    labelKey: normalizeString(source.labelKey, normalizeString(fallback.labelKey)),
    label: normalizeString(source.label, normalizeString(fallback.label)),
    messageKey: normalizeString(source.messageKey, normalizeString(fallback.messageKey)),
    message: normalizeString(source.message, normalizeString(fallback.message)),
    ctaLabelKey: normalizeString(source.ctaLabelKey, normalizeString(fallback.ctaLabelKey)),
    ctaLabel: normalizeString(source.ctaLabel, normalizeString(fallback.ctaLabel)),
    showCtaButton: normalizeBoolean(source.showCtaButton, normalizeBoolean(fallback.showCtaButton, true)),
    url: normalizeString(source.url, normalizeString(fallback.url)),
    action: normalizeString(source.action, normalizeString(fallback.action, 'info'))
  };
}

function createFallbackItemMap(items) {
  return new Map(items.map((item, index) => [normalizeString(item.id, `item-${index + 1}`), item]));
}

function normalizeFooterItems(items, fallbackItems) {
  const fallbackMap = createFallbackItemMap(fallbackItems);
  const sourceItems = Array.isArray(items) && items.length ? items : fallbackItems;

  return sourceItems
    .map((item, index) => {
      const itemId = normalizeString(item?.id, `item-${index + 1}`);
      return normalizeFooterItem(item, fallbackMap.get(itemId) || fallbackItems[index], index);
    })
    .filter((item, index, collection) => item.id && collection.findIndex((candidate) => candidate.id === item.id) === index);
}

export function readFooterNavConfig(rawConfig = globalThis.FOOTER_NAV_CONFIG) {
  const source = isPlainObject(rawConfig) ? rawConfig : {};
  return {
    autoRotate: normalizeBoolean(source.autoRotate, DEFAULT_FOOTER_NAV_CONFIG.autoRotate),
    rotateEveryMs: normalizeRotateEveryMs(source.rotateEveryMs, DEFAULT_FOOTER_NAV_CONFIG.rotateEveryMs),
    storeExtensionId: normalizeString(source.storeExtensionId, DEFAULT_FOOTER_NAV_CONFIG.storeExtensionId),
    items: normalizeFooterItems(source.items, DEFAULT_FOOTER_NAV_CONFIG.items)
  };
}

const CHROME_STORE_ID = 'cdonpinfefphkfdcffnangpmjjkoklfo';
const EDGE_STORE_ID = 'ioonncgajlliiajlebblkfkgagcgcnae';
const FIREFOX_STORE_REVIEWS_URL = 'https://addons.mozilla.org/firefox/addon/bookmark-scope/reviews/';

export function detectStoreBrowser(
  runtimeUrl = globalThis.browser?.runtime?.getURL?.('') || globalThis.chrome?.runtime?.getURL?.('') || '',
  userAgent = globalThis.navigator?.userAgent || ''
) {
  if (/^moz-extension:/i.test(runtimeUrl)) return 'firefox';
  if (/\bEdg(?:e|A|iOS)?\//.test(userAgent)) return 'edge';
  return 'chrome';
}

export function getFooterReviewUrl(config, browserKind = detectStoreBrowser()) {
  if (browserKind === 'firefox') return FIREFOX_STORE_REVIEWS_URL;
  if (browserKind === 'edge') return `https://microsoftedge.microsoft.com/addons/detail/${EDGE_STORE_ID}`;
  const extensionId = normalizeString(config?.storeExtensionId, CHROME_STORE_ID);
  return `https://chromewebstore.google.com/detail/${extensionId}/reviews`;
}
