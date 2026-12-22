/*
 * Bookmark Scope - Domain & Page Manager
 * Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License.
 */

export const MATCH_MODES = {
  PAGE: 'page',
  HOST: 'host',
  DOMAIN: 'domain'
};

export const SORT_OPTIONS = {
  TITLE_ASC: 'title-asc',
  URL_ASC: 'url-asc',
  NEWEST: 'newest',
  OLDEST: 'oldest',
  PATH_ASC: 'path-asc'
};

// Default number of rows the popup list shows (and loads per scroll step).
export const POPUP_MAX_ROWS = 20;
// Choices in Options. 0 means no limit.
export const POPUP_ROW_LIMIT_UNLIMITED = 0;
export const SIDE_PANEL_VIEWS = Object.freeze({ SITE: 'site', ALL: 'all' });
export const POPUP_ROW_LIMIT_CHOICES = [20, 50, 100, 200, POPUP_ROW_LIMIT_UNLIMITED];

export const POPUP_WIDTHS = {
  COMPACT: 'compact',
  COMFORTABLE: 'comfortable'
};

export const THEME_MODES = {
  SYSTEM: 'system',
  LIGHT: 'light',
  DARK: 'dark'
};

export const COLOR_PALETTES = {
  TEAL: 'teal',
  BLUE: 'blue',
  INDIGO: 'indigo',
  NEUTRAL: 'neutral'
};

export const MERGE_STRATEGIES = {
  KEEP_NEWEST: 'keep-newest',
  KEEP_OLDEST: 'keep-oldest'
};

export const CLEANUP_FILTERS = {
  ALL: 'all',
  DUPLICATES: 'duplicates',
  UNTITLED: 'untitled',
  OLD: 'old',
  TITLE_COLLISIONS: 'title-collisions'
};

export const OLD_BOOKMARK_DAYS = 730;

export const DASHBOARD_MODE = 'library';

export const STORAGE_KEYS = {
  POPUP_MODE: 'popupMode',
  POPUP_SORT: 'popupSort',
  DUPLICATES_ONLY: 'duplicatesOnly',
  IGNORE_QUERY: 'ignoreQueryString',
  IGNORE_HASH: 'ignoreHashFragment',
  POPUP_WIDTH: 'popupWidth',
  POPUP_ROW_LIMIT: 'popupRowLimit',
  POPUP_LAZY_LOAD: 'popupLazyLoad',
  SIDE_PANEL_VIEW: 'sidePanelView',
  SIDE_PANEL_FOLDER: 'sidePanelFolder',
  SIDE_PANEL_GROUP: 'sidePanelGroup',
  MERGE_STRATEGY: 'mergeStrategy',
  CLEANUP_FILTER: 'cleanupFilter',
  REVIEW_SESSIONS: 'reviewSessions',
  CLEANUP_HISTORY: 'cleanupHistory',
  REVIEW_REMINDER_ENABLED: 'reviewReminderEnabled',
  REVIEW_REMINDER_INTERVAL_DAYS: 'reviewReminderIntervalDays',
  REVIEW_REMINDER_LAST_REVIEW_AT: 'reviewReminderLastReviewAt',
  REVIEW_REMINDER_NEXT_AT: 'reviewReminderNextAt',
  THEME_MODE: 'themeMode',
  COLOR_PALETTE: 'colorPalette',
  PIN_ONBOARDING_VISIBLE: 'pinOnboardingVisible',
  LOCALE_PREFERENCE: 'localePreference',
  LOCALE_OVERRIDES: 'localeOverrides',
  STORAGE_SCHEMA_VERSION: 'storageSchemaVersion',
  STORAGE_SCHEMA_UPDATED_AT: 'storageSchemaUpdatedAt',
  DIAGNOSTIC_EVENTS: 'diagnosticEvents',
  // Link results as one JSON text: the browser stores one long text several times
  // faster than an object with thousands of fields. HEALTH_CACHE is the older object.
  HEALTH_RESULTS: 'healthResults',
  HEALTH_CACHE: 'healthCache',
  HEALTH_CACHE_GENERATION: 'healthCacheGeneration',
  HEALTH_CACHE_KEY_VERSION: 'healthCacheKeyVersion',
  BG_HEALTH_SCAN_CURSOR: 'bgHealthScanCursor',
  IMPORT_JOURNAL: 'importJournal',
  // The import and the restore in progress. Finished operations move to the journal keys.
  IMPORT_ACTIVE: 'importActive',
  SNAPSHOT_RESTORE_ACTIVE: 'snapshotRestoreActive',
  SMART_VIEWS: 'smartViews',
  HEALTH_SCAN_JOB: 'healthScanJob',
  HEALTH_SCAN_TARGETS: 'healthScanTargets',
  SNAPSHOT_RESTORE_JOURNAL: 'snapshotRestoreJournal',
  // Automatic local backups; 0 days means off. The backups are in IndexedDB.
  BACKUP_INTERVAL_DAYS: 'backupIntervalDays',
  BACKUP_LAST_RUN_AT: 'backupLastRunAt',
  // Support reminder state. Owned by support-nudge-service.js and deliberately outside the sanitized schema snapshot.
  SUPPORT_NUDGE: 'supportNudge',
  BG_HEALTH_SCAN_ENABLED: 'bgHealthScanEnabled',
  BG_HEALTH_SCAN_INTERVAL_DAYS: 'bgHealthScanIntervalDays',
  BG_HEALTH_SCAN_LAST_RUN_AT: 'bgHealthScanLastRunAt',
  BG_HEALTH_SCAN_LAST_BROKEN_COUNT: 'bgHealthScanLastBrokenCount',
  // Tags overlay: map of bookmarkId → array of tag strings. Tags are
  // user-defined, orthogonal to Chrome's folder hierarchy.
  TAGS_BY_BOOKMARK: 'tagsByBookmark'
};



export const DASHBOARD_STORAGE_KEYS = {
  MODE: 'dashboardMode',
  SORT: 'dashboardSort',
  DUPLICATES_ONLY: 'dashboardDuplicatesOnly',
  CLEANUP_FILTER: 'dashboardCleanupFilter',
  SIDEBAR_COLLAPSED: 'dashboardSidebarCollapsed',
  GROUP_BY: 'dashboardGroupBy',
  GROUP_SORT: 'dashboardGroupSort'
};

export const GROUP_BY_OPTIONS = {
  FLAT: 'flat',
  DOMAIN: 'domain',
  FOLDER: 'folder',
  STATUS: 'status'
};

export const GROUP_SORT_OPTIONS = {
  DEFAULT: 'default',
  SIZE_DESC: 'size-desc',
  ALPHA_ASC: 'alpha-asc'
};

export const KEYBOARD_SHORTCUTS = {
  SEARCH: '/',
  MODE_PAGE: '1',
  MODE_HOST: '2',
  MODE_DOMAIN: '3'
};


export const HEALTH_STATUSES = {
  UNKNOWN: 'unknown',
  HEALTHY: 'healthy',
  REDIRECTED: 'redirected',
  BROKEN: 'broken',
  SERVER_ERROR: 'server-error',
  UNREACHABLE: 'unreachable'
};

export const HEALTH_SCAN_TIMEOUT_MS = 8000;
export const HEALTH_SCAN_CONCURRENCY = 4;

// Health cache: persisted across dashboard sessions so long scans aren't
// thrown away when the tab closes. Capped to keep storage usage bounded
// (each record is ~150 bytes; 5000 * 150 ≈ 750KB, well within the local
// storage quota). Entries older than the TTL are treated as stale and
// re-fetched on the next inspect run.
// Two limits: the number of results, and their size in JSON characters, because
// extension storage is shared with tags, scan targets and recovery records.
export const HEALTH_CACHE_MAX_ENTRIES = 20000;
export const HEALTH_CACHE_MAX_SIZE = 3 * 1024 * 1024;
export const HEALTH_CACHE_EVICTION_BATCH = 1000;
export const HEALTH_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
// A scheduled scan needs several runs for a large library, so its results may live longer.
export const HEALTH_CACHE_MAX_TTL_MS = 100 * 24 * 60 * 60 * 1000;

// Background scheduled health scan: runs at a user-configurable interval
// from a chrome.alarms callback. Caps are conservative because the scan
// runs in the service worker which Chrome can terminate at any time.
export const BG_HEALTH_SCAN_MAX_PER_RUN = 250;
// Browsers may stop background work that takes about five minutes.
export const BG_HEALTH_SCAN_MAX_RUN_MS = 4 * 60 * 1000;
// One lock for the manual and the scheduled scan: they never run together.
export const HEALTH_SCAN_LOCK_NAME = 'bookmark-scope-health-scan';
export const BG_HEALTH_SCAN_DEFAULT_INTERVAL_DAYS = 7;

// Tag system: user-defined labels stored as a bookmarkId → tags[] map in
// chrome.storage.local. Limits are conservative to keep the overlay
// inside the local storage quota and avoid UI dialogs growing without
// bound. Tag strings are normalised to lowercase, trimmed, and stripped
// of whitespace/control characters at the input layer.
export const TAG_MAX_LENGTH = 32;
export const TAG_MAX_PER_BOOKMARK = 20;
export const TAG_MAX_UNIQUE_TAGS = 500;

export const SEARCH_CACHE_MAX_SIZE = 100;


export const OPTIONAL_HOST_PATTERNS = Object.freeze(['http://*/*', 'https://*/*']);
