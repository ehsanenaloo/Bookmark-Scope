/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */
import { OPTIONAL_HOST_PATTERNS } from '../core/constants.js';
import { containsPermissions, removePermissions } from '../platform/browser-api.js';
import { loadBgHealthScanSettings, saveBgHealthScanSettings } from '../services/scheduled-health-scan-service.js';
import { featureText as l } from '../locales/feature-messages.js';

const request = () => ({ origins: [...OPTIONAL_HOST_PATTERNS] });

export const hasSiteAccess = () => containsPermissions(request());

/** The browser keeps the access given for a link check until it is removed here or in its settings. */
export function createSiteAccessTools({ state, t, setToast, showConfirmDialog }) {
  async function removeSiteAccess() {
    if (state.isInspectingHealth || state.inspectLaunchPending || state.resumableScanRunning) {
      setToast(l('Stop the link check first.'), { error: true });
      return false;
    }
    if (!await hasSiteAccess()) {
      setToast(l('Bookmark Scope has no access to sites.'));
      return false;
    }
    const { enabled } = await loadBgHealthScanSettings();
    if (enabled && !await showConfirmDialog({
      title: l('Remove site access?'),
      message: l('The scheduled link scan needs this access. It will be turned off.'),
      confirmLabel: l('Remove site access'),
      cancelLabel: t('Cancel')
    })) return false;
    if (!await removePermissions(request())) {
      setToast(l('The browser did not remove the access.'), { error: true });
      return false;
    }
    if (enabled) await saveBgHealthScanSettings({ enabled: false });
    state.healthPermissionState = 'prompt';
    setToast(l('Site access removed. The next link check asks for it again.'));
    return true;
  }

  /** Options for the message after a check: an offer to remove the access, unless the scheduled scan needs it. */
  async function afterCheckOffer() {
    const { enabled } = await loadBgHealthScanSettings();
    return enabled || !await hasSiteAccess() ? {} : { actionLabel: l('Remove site access'), action: () => removeSiteAccess(), duration: 8000 };
  }

  return { removeSiteAccess, afterCheckOffer };
}
