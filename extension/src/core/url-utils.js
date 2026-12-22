/*
 * Bookmark Scope - Domain & Page Manager
 * Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License.
 */

// MAINTAINABILITY NOTE: MULTI_PART_TLDS is a static list of known second-level
// TLDs (e.g. co.uk, com.au). It is intentionally hardcoded to avoid a network
// dependency on the Public Suffix List at runtime. If a new SLD is missing,
// domain-mode matching will still work correctly — it will just use the wrong
// registrable domain (e.g. treating "foo.co.uk" as ".co.uk" rather than
// "foo.co.uk"). Add missing entries here when users report incorrect grouping.
// Reference: https://publicsuffix.org/list/public_suffix_list.dat
import { PUBLIC_SUFFIX_RULES } from './public-suffix-rules.js';
const suffixRules = new Set(PUBLIC_SUFFIX_RULES);

function normalizePathname(pathname) {
  if (!pathname || pathname === '/') {
    return '/';
  }
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed || '/';
}

function normalizeSearch(search, ignoreQueryString) {
  if (ignoreQueryString) return '';
  return search || '';
}

function normalizeHash(hash, ignoreHashFragment) {
  if (ignoreHashFragment) return '';
  return hash || '';
}

// The answer depends only on the host name and the constant rule set, and a library repeats a few hundred hosts.
const DOMAIN_CACHE_LIMIT = 50000;
const domainCache = new Map();

export function getRegistrableDomain(hostname) {
  const cached = domainCache.get(hostname);
  if (cached !== undefined) return cached;
  const domain = computeRegistrableDomain(hostname);
  if (domainCache.size >= DOMAIN_CACHE_LIMIT) domainCache.clear();
  domainCache.set(hostname, domain);
  return domain;
}

function computeRegistrableDomain(hostname) {
  let normalized = String(hostname || '').toLowerCase().trim().replace(/\.+$/, '');
  if (!normalized) return '';
  if (normalized === 'localhost' || normalized.includes(':') || /^\d{1,3}(\.\d{1,3}){3}$/.test(normalized)) return normalized;
  try { normalized = new URL('https://' + normalized).hostname; } catch { return ''; }
  const parts = normalized.split('.');
  let suffixLength = 1;
  for (let i = 0; i < parts.length; i++) {
    const candidate = parts.slice(i).join('.');
    if (suffixRules.has('!' + candidate)) {
      suffixLength = parts.length - i - 1;
      break;
    }
    if (suffixRules.has(candidate)) suffixLength = Math.max(suffixLength, parts.length - i);
    if (i > 0 && suffixRules.has('*.' + candidate)) suffixLength = Math.max(suffixLength, parts.length - i + 1);
  }
  return parts.slice(-Math.min(parts.length, suffixLength + 1)).join('.');
}

export function parseUrlSafe(rawUrl, options = {}) {
  const {
    ignoreQueryString = false,
    ignoreHashFragment = true
  } = options;

  try {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return { valid: false, reason: 'unsupported_scheme', rawUrl };
    }

    const hostname = url.hostname.toLowerCase();
    const pathname = normalizePathname(url.pathname);
    const search = normalizeSearch(url.search, ignoreQueryString);
    const hash = normalizeHash(url.hash, ignoreHashFragment);

    return {
      valid: true,
      rawUrl,
      protocol: url.protocol,
      hostname,
      domain: getRegistrableDomain(hostname),
      pathname,
      search,
      hash,
      normalizedPageKey: `${url.protocol}//${url.host.toLowerCase()}${pathname}${search}${hash}`,
      displayUrl: `${url.protocol}//${url.host.toLowerCase()}${pathname}${url.search || ''}${url.hash || ''}`
    };
  } catch {
    return { valid: false, reason: 'invalid_url', rawUrl };
  }
}

// Parameters that only say where a visit came from.
const TRACKING_PARAMETER = /^(utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|igshid|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|ref_src)$/i;

export function hasTrackingParameters(url) {
  try { return [...new URL(url).searchParams.keys()].some((name) => TRACKING_PARAMETER.test(name)); } catch { return false; }
}

/**
 * Looser identity than normalizedPageKey: addresses that most likely open the same
 * page. It ignores http or https, "www.", tracking parameters and the order of the
 * others. A fragment counts only when it is a route ("#/" or "#!").
 */
export function getNearPageKey(rawUrl) {
  const parsed = parseUrlSafe(rawUrl);
  if (!parsed.valid) return String(rawUrl);
  const url = new URL(rawUrl);
  const parameters = [...url.searchParams].filter(([name]) => !TRACKING_PARAMETER.test(name)).sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0));
  const search = parameters.length ? `?${new URLSearchParams(parameters)}` : '';
  const route = /^#[/!]/.test(url.hash) ? url.hash : '';
  return `${url.host.toLowerCase().replace(/^www\./, '')}${parsed.pathname}${search}${route}`;
}

export function getMatchTarget(tabUrl, options = {}) {
  const parsed = parseUrlSafe(tabUrl, options);
  if (!parsed.valid) {
    return {
      valid: false,
      label: 'Unsupported page',
      subtitle: 'Open an http or https page to inspect matching bookmarks.'
    };
  }

  return {
    valid: true,
    ...parsed,
    label: parsed.displayUrl,
    subtitle: `${parsed.hostname} · ${parsed.domain}`
  };
}

export function matchesMode(bookmarkMeta, target, mode) {
  if (!bookmarkMeta.parsed.valid || !target.valid) return false;

  switch (mode) {
    case 'page':
      return bookmarkMeta.parsed.normalizedPageKey === target.normalizedPageKey;
    case 'host':
      return bookmarkMeta.parsed.hostname === target.hostname;
    case 'domain':
      return bookmarkMeta.parsed.domain === target.domain;
    default:
      return false;
  }
}
