import { MATCH_MODES, POPUP_MAX_ROWS, POPUP_ROW_LIMIT_UNLIMITED } from '../core/constants.js';
import { getBookmarksManagerUrl } from '../platform/browser-api.js';
import { describeBookmarkUrl } from './url-label.js';
import { announce, updateToast } from '../ui/ui-utils.js';
import { featureText } from '../locales/feature-messages.js';
import { joinParts } from '../locales/i18n.js';

const SCROLL_LOAD_MARGIN_PX = 240;

export function createPopupMatchesToast(deps) {
  const {
    state,
    formatNumber,
    createFaviconNode,
    debounce,
    createIconButton,
    t,
    create,
    setSearchRef,
    groupDuplicates,
    actions,
    onMoveBookmark = null
  } = deps;

  function isLibraryView() {
    return state.view === 'all';
  }

  function modeLabel(mode) {
    switch (mode) {
      case MATCH_MODES.PAGE:
        return t('This page');
      case MATCH_MODES.HOST:
        return t('This host');
      default:
        return t('This domain');
    }
  }

  function duplicateGroupsCount(items) {
    return groupDuplicates(items).size;
  }

  function renderCompactReview() {
    const dupGroups = duplicateGroupsCount(state.scopeBookmarks);
    const issues = [];
    if (dupGroups) issues.push(t('{{count}} duplicate', { count: formatNumber(dupGroups) }));
    if (state.scopeSummary.oldCount) issues.push(t('{{count}} old', { count: formatNumber(state.scopeSummary.oldCount) }));
    if (state.scopeSummary.untitledCount) issues.push(t('{{count}} untitled', { count: formatNumber(state.scopeSummary.untitledCount) }));
    if (state.scopeSummary.titleCollisionCount) issues.push(t('{{count}} collisions', { count: formatNumber(state.scopeSummary.titleCollisionCount) }));
    if (!issues.length) return null;
    const line = create('div', 'compact-review-line compact-review-line-inline');
    line.append(create('span', 'review-dot', '•'));
    line.append(create('div', 'helper', t('Needs review: {{issues}}', { issues: joinParts(issues) })));
    return line;
  }

  function formatAgeBadge(days) {
    if (!Number.isFinite(days) || days < 0) return t('Old');
    if (days >= 365) return t('Old · ~{{count}}y', { count: formatNumber(Math.max(1, Math.round(days / 365))) });
    if (days >= 45) return t('Old · ~{{count}}mo', { count: formatNumber(Math.max(2, Math.round(days / 30))) });
    return t('Old · {{count}}d', { count: formatNumber(days) });
  }

  function chip(label, tone = '') {
    return create('div', `chip${tone ? ` ${tone}` : ''}`, label);
  }

  function createEmpty(title, copy, buttons) {
    const empty = create('div', 'empty');
    empty.append(create('div', 'empty-title', title));
    if (copy) empty.append(create('div', 'empty-copy', copy));
    for (const [label, handler] of buttons) {
      const button = create('button', 'button ghost-button', label);
      button.type = 'button';
      button.addEventListener('click', handler);
      empty.append(button);
    }
    return empty;
  }

  function createListEmpty() {
    if (state.query) {
      return createEmpty(featureText('No bookmarks match this filter.'), '', [[t('Clear search'), () => {
        state.query = '';
        actions.recalculate();
        deps.render({ preserveSearchFocus: true, selectionStart: 0, selectionEnd: 0 });
      }]]);
    }
    if (isLibraryView()) return createEmpty(state.allBookmarks.length ? featureText('No bookmarks match this filter.') : t('No bookmarks yet'), '', []);
    return createEmpty(t('No bookmarks for {{mode}}', { mode: modeLabel(state.mode).toLowerCase() }), '', [[t('Bookmark current page'), () => actions.bookmarkCurrentPage()]]);
  }

  function renderItem(bookmark, { inFolderTree = false } = {}) {
    const item = create('div', 'item');
    // The buttons of every row have the same names, so the row says which bookmark they belong to.
    item.setAttribute('role', 'group');
    item.setAttribute('aria-label', bookmark.title || bookmark.url);
    const top = create('div', 'item-top');
    const main = create('div', 'item-main');
    const favicon = createFaviconNode(bookmark, create);
    const body = create('div');
    const title = create('h3', 'item-title');
    const link = create('a', 'item-link', bookmark.title);
    link.href = bookmark.url;
    link.dir = 'auto';
    link.title = bookmark.url || '';
    link.addEventListener('click', (event) => {
      event.preventDefault();
      actions.openUrl(bookmark.url, { background: event.ctrlKey || event.metaKey });
    });
    link.addEventListener('auxclick', (event) => {
      if (event.button !== 1) return;
      event.preventDefault();
      actions.openUrl(bookmark.url, { background: true });
    });
    title.append(link);
    body.append(title);

    const urlLabel = describeBookmarkUrl(bookmark, isLibraryView() ? null : state.target);
    if (urlLabel) {
      const url = create('div', 'item-url', urlLabel);
      url.dir = 'auto';
      url.title = bookmark.url || '';
      body.append(url);
    }
    // Under its own folder in the tree the path would only repeat the row above.
    if (!inFolderTree) {
      const path = create('div', 'item-path', bookmark.path || t('Root'));
      path.dir = 'auto';
      path.title = bookmark.path || t('Root');
      body.append(path);
    }

    const actionsWrap = create('div', 'item-actions');
    const folder = createIconButton('folder', t('Show in bookmarks'), 'icon-button');
    folder.addEventListener('click', () => actions.openFolder(bookmark.parentId));
    const remove = createIconButton('trash', t('Delete'), 'icon-button');
    remove.addEventListener('click', () => actions.deleteBookmark(bookmark));
    const buttons = getBookmarksManagerUrl(bookmark.parentId) ? [folder, remove] : [remove];
    if (onMoveBookmark) {
      const move = createIconButton('folderInput', featureText('Move to folder'), 'icon-button');
      move.addEventListener('click', () => onMoveBookmark(bookmark));
      buttons.unshift(move);
    }
    actionsWrap.append(...buttons);

    main.append(favicon, body);
    top.append(main, actionsWrap);
    item.append(top);

    const badges = create('div', 'badges');
    if (bookmark.isDuplicate) badges.append(chip(t('Duplicate'), 'status-duplicate'));
    if (bookmark.isOld) {
      const oldChip = chip(formatAgeBadge(bookmark.ageDays), 'warning');
      oldChip.title = t('{{count}} days old', { count: formatNumber(bookmark.ageDays) });
      badges.append(oldChip);
    }
    if (bookmark.isUntitled) badges.append(chip(t('Untitled'), 'status-untitled'));
    if (bookmark.hasTitleCollision) badges.append(chip(t('Title collision'), 'status-collision'));
    if (badges.childNodes.length) item.append(badges);
    return item;
  }

  function renderMatches(root) {
    const section = create('div', 'section popup-home');
    if (!isLibraryView() && !state.target?.valid) {
      section.append(createEmpty(t('This page is not supported'), t('Open a website to see its bookmarks here.'), []));
      root.append(section);
      return;
    }

    const controlStrip = create('div', 'control-strip-inline');
    const searchWrap = create('div', 'search-wrap search-wrap-inline-compact');
    const search = create('input', 'input input-compact input-inline-search');
    search.type = 'search';
    search.placeholder = t('Search bookmarks');
    search.setAttribute('aria-label', t('Filter visible bookmarks in this scope'));
    search.value = state.query;
    search.title = t('Filter visible bookmarks in this scope');

    const debouncedSearch = debounce((selStart, selEnd) => {
      actions.recalculate();
      deps.render({ preserveSearchFocus: true, selectionStart: selStart, selectionEnd: selEnd });
      announce(t('{{shown}} shown · {{total}} total', { shown: formatNumber(state.visibleBookmarks.length), total: formatNumber(state.scopeBookmarks.length) }));
    }, 150);

    search.addEventListener('input', (event) => {
      const value = event.target.value;
      const selectionStart = typeof event.target.selectionStart === 'number' ? event.target.selectionStart : value.length;
      const selectionEnd = typeof event.target.selectionEnd === 'number' ? event.target.selectionEnd : selectionStart;
      state.query = value;
      debouncedSearch(selectionStart, selectionEnd);
    });
    setSearchRef(search);
    searchWrap.append(search);

    const scopeSeg = create('div', 'scope-seg-control');
    scopeSeg.setAttribute('role', 'group');
    scopeSeg.setAttribute('aria-label', t('Choose current bookmark scope'));
    [[MATCH_MODES.PAGE, t('Page')], [MATCH_MODES.HOST, t('Host')], [MATCH_MODES.DOMAIN, t('Domain')]].forEach(([value, label]) => {
      const btn = create('button', `scope-seg-btn${state.mode === value ? ' active' : ''}`);
      btn.type = 'button';
      btn.textContent = label;
      btn.title = t('Choose current bookmark scope');
      btn.setAttribute('aria-pressed', state.mode === value ? 'true' : 'false');
      btn.addEventListener('click', () => actions.updateMode(value));
      scopeSeg.append(btn);
    });

    controlStrip.append(searchWrap);
    if (!isLibraryView()) controlStrip.append(scopeSeg);
    section.append(controlStrip);
    const reviewLine = renderCompactReview();
    if (reviewLine) section.append(reviewLine);

    // When fuzzy fallback rescued an otherwise-empty result set, surface
    // that so the user knows why the ranking looks different and that
    // matches may be approximate.
    if (state.visibleFromFuzzy && state.query) {
      const fuzzyHint = create('div', 'compact-review-line compact-review-line-inline');
      fuzzyHint.append(create('span', 'review-dot', '~'));
      fuzzyHint.append(create('div', 'helper', t('No exact matches — showing fuzzy results.')));
      section.append(fuzzyHint);
    }

    const list = create('div', 'list');
    if (state.groupByFolder && deps.renderFolderTree && deps.renderFolderTree(list)) {
      // grouped by folder by the side panel
    } else if (!state.visibleBookmarks.length) {
      list.append(createListEmpty());
    } else {
      let rendered = 0;
      const total = state.visibleBookmarks.length;
      const limit = state.rowLimit === POPUP_ROW_LIMIT_UNLIMITED ? total : (state.rowLimit || POPUP_MAX_ROWS);
      const lazyLoad = state.lazyLoad !== false;
      const appendBatch = () => {
        const next = Math.min(total, rendered + limit);
        const fragment = document.createDocumentFragment();
        for (; rendered < next; rendered += 1) fragment.append(renderItem(state.visibleBookmarks[rendered]));
        list.append(fragment);
      };
      appendBatch();
      while (lazyLoad && rendered < total && rendered < (state.restoreRowCount || 0)) appendBatch();
      if (rendered < total && !lazyLoad) {
        list.append(create('div', 'helper', t('Showing {{shown}} of {{count}}. Open the dashboard to see all.', { shown: formatNumber(rendered), count: formatNumber(total) })));
      } else if (rendered < total) {
        list.addEventListener('scroll', () => {
          if (rendered < total && list.scrollHeight - list.scrollTop - list.clientHeight < SCROLL_LOAD_MARGIN_PX) appendBatch();
        }, { passive: true });
      }
    }

    section.append(list);
    root.append(section);
  }

  function renderToast(root) {
    updateToast(root, state.toast, createToastNode);
  }

  function createToastNode() {
    const toast = create('div', `toast${state.toast.error ? ' error' : ''}`);
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.append(create('div', 'toast-copy', state.toast.message));
    if (state.toast.action?.label && typeof state.toast.action.handler === 'function') {
      const action = create('button', 'button toast-action-button');
      action.type = 'button';
      action.textContent = state.toast.action.label;
      action.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        window.clearTimeout(deps.setToastTimerRef.current);
        await state.toast.action.handler();
      });
      toast.append(action);
    }
    return toast;
  }

  return { modeLabel, duplicateGroupsCount, renderMatches, renderToast, renderItem };
}
