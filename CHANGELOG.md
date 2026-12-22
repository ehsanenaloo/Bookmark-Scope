# Changelog

All notable changes to Bookmark Scope are listed here.

The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [5.4.0] - 2026-12-22

### Added

- **Backups** in the Tools menu keeps up to seven snapshots in your browser, by hand or every day, week or month. It is off until you turn it on.
- **Near duplicates** finds copies of a page that differ only in http or https, www or tracking parameters.
- An import can recreate the folders of the file. Pocket's CSV export can be imported too.
- **Remove site access** takes back the access that you gave for link checks.

### Changed

- The menus of the popup and the dashboard have a new, matching look.
- The side panel, grouped views, large imports and restores are much faster in large libraries.
- The texts of all newer features are translated in all languages.
- Better support for screen readers, the keyboard, high contrast and zoom up to 400 %.
- Search ignores accents and treats Arabic and Persian forms of a letter, and their digits, as the same.
- Link checks send no cookies and no referrer. Links that ask for a sign-in or refuse automatic checks show **Could not check** and are no longer called broken.
- Opening many bookmarks at once uses background tabs, asks first above 10 and stops at 100.
- Messages are clearer, **Enter** saves an edited bookmark, and Options warns you about unsaved changes.

### Fixed

- White site icons can be seen in the light theme, and black ones in the dark theme.
- **Undo** no longer misses a click when the list is updated at the same moment, and **Repair redirected** offers it too.
- An open dashboard no longer puts back old values of settings that you changed in Options.
- Tags with spaces stay whole when you import from Raindrop or Pocket.
- The `health:` search also finds results of earlier and scheduled link scans.
- The **Rate** link opens the store of the browser in use.
- The keys 1, 2 and 3 no longer empty the dashboard list, and typing in a field no longer runs shortcuts.
- In right-to-left languages, titles and addresses stand next to their icon.

## [5.3.0] - 2026-10-29

### Added

- A side panel for Chrome, Edge and Firefox. It stays open beside the page and has two views: **This site** and **All**. Open it from the browser's side panel menu or with **Open side panel** in the popup menu. The **By folder** button groups the list as a folder tree with counts, in both views. In that tree you can drag a bookmark or a folder onto a folder to move it, with Undo. The popup header has a button that opens the panel. Press Alt+Shift+S to open it. The panel remembers its view and folder. Chrome and Edge now list the extension with a new `sidePanel` permission.
- Folder management in the dashboard. Create, rename, move and delete empty folders from **Manage folders…** in the list menu.
- **Move to folder** moves selected bookmarks, or one bookmark from its row menu, into a folder you pick. You can make a new folder in the same dialog. A toast offers Undo.
- With **Group by folder**, drop bookmarks on a group header to move them into that folder.
- A short welcome page opens once, in a background tab, after a fresh install.
- "Report a problem" and "Suggest a feature" buttons in the About dialogs open a feedback page on the website. They send nothing from the extension.
- After you remove the extension, your browser opens a short, optional survey that asks why. The extension adds only the version, language, browser, operating system and a rough install age to the address. It sends no bookmark data and no identifier.

### Fixed

- In the side panel, folders are announced as buttons that open or close, so screen readers no longer treat the list as a tree they cannot move through.
- In the side panel, a folder you open or close with Enter or Space keeps keyboard focus.
- A link scan that was paused while saving its last results now finishes instead of staying paused at 100%.
- If an import was cut off, the next import no longer records a bookmark you added yourself as part of it. Such bookmarks are listed as unverified in the import record. An import also does not start if the check of the earlier one fails.
- Importing with "Skip matches" or "Merge tags" is much faster on a large library: the bookmark list is read once per 250 items instead of once per item.
- A resumable scan that stops on an unexpected error is now marked **Failed** with the reason, and **Resume** continues from the saved position. A scan that was cut off by a closed page shows as paused.
- Resumable scans of very large libraries no longer risk running out of extension storage, and save their progress with far fewer writes.
- The manual and the scheduled link scan no longer run at the same time.
- If an import is cut off, the next import checks which bookmarks of it were created, and the import record says so.
- Link-health counts say "unique addresses" where duplicates are counted once.

### Changed

- Chrome and Edge 114 or newer are required, the first versions with the side panel.
- Lists of tens of thousands of bookmarks refresh faster in the side panel, the popup and the dashboard.
- In the popup, click a bookmark's title to open it. Ctrl or Cmd plus click, or a middle click, opens it in a background tab. The separate Open button is gone.
- The popup no longer repeats the site name on every row, which gives the rows more room.
- The Support buttons open https://enaloo.com/support/ and read **Support**. The support text no longer mentions coffee.
- The footers and the About dialogs show "Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License."
- On touch screens the popup fills the screen, and buttons and folder dialogs are larger.
- The dashboard **Library tools** dialog is now a **Tools** menu with five groups. Each row has a hint and many show a live count. A command that cannot run yet is greyed out and says why. The menu works with the arrow keys, Enter and Esc. Manage folders and Move to folder are in the menu too, and the same commands are in the command palette.

## [5.2.2] - 2026-10-13

### Added

- Bookmark Scope is available on Microsoft Edge Add-ons.
- Bookmark Scope is available on Firefox Add-ons.
- A gentle support reminder. Two weeks after you install, and then at most once a month, a small heart appears on the toolbar icon and the popup shows one card with links to support the project or rate it. You can choose "Don't show this again". The extension stores only the install date and the dates the card was shown.

### Changed

- The popup no longer stops at 20 bookmarks. More rows load as you scroll, so a domain with hundreds of bookmarks can be browsed in the popup. Two new settings, "Popup rows" (20, 50, 100, 200 or Unlimited) and "Load more rows while scrolling", control how many rows load at a time.
- The "User guide" button, the README and the support pages open the guide at https://enaloo.com/apps/bookmark-scope/. The old address redirects.

## [5.2.1] - 2026-10-08

### Fixed

- The short description was too long in Tamil, Malayalam, Kannada and Finnish. It is now shorter, so the package meets the 190-character limit of Microsoft Edge Add-ons.

## [5.2.0] - 2026-10-08

### Changed

- The project folders are easier to navigate. The extension root now holds `manifest.json`, `background.js` and a few folders: pages are in `pages/`, icons in `icons/`, shared code in `src/core/` and `src/ui/`, and unit tests in `tests/unit/`. The extension works the same as in 5.1.0.

## [5.1.0] - 2026-10-08

### Added

- Experimental Firefox build for desktop Firefox 140 or newer. Each release includes it as a separate zip.
- A "User guide" button in the About dialog of the popup and the dashboard. It opens the online guide in a new tab.

### Changed

- The privacy policy lists the user guide among the links you can choose to open.

### Fixed

- In Chrome, moving a bookmark down inside the same folder, or undoing that move, put it one place too early.
- In Firefox, the permission prompt for link scans now appears when you click "Start new scan".
- In the dashboard, the Undo button on the "Deleted" and "Restored" messages could miss a quick click. The list now refreshes before the message appears.

## [5.0.0] - 2026-10-08

A new look, eight library tools and many fixes. The Chrome Web Store listing was at 4.44.0 before this release.

Known limitations:

- Imports are flat. Folders are shown as a path, bookmarks are created in the folder you choose, and original dates are not applied.
- "Repair redirected" has no Undo.
- CSV export has not been tested in spreadsheet programs.
- Translations have not been reviewed by native speakers.

### Added

- Snapshots save your bookmark library so you can restore it later. A restore shows a preview and adds only what is missing.
- Merge duplicates shows a preview and lets you choose which bookmark to keep. Tags are combined.
- Link scans can be paused, resumed and cancelled. Progress is saved.
- Saved views store a search, filter and sort so you can open them in one click.
- Bulk tag tools add, remove, rename and merge tags on many bookmarks after a preview. Undo is available.
- Import shows a preview with the destination folder and any warnings. For duplicates you can keep, skip or merge.
- Import accepts `bookmarks.html` files from major browsers and bookmark managers, and keeps Firefox tags. Bookmarklets and non-web links are skipped.
- Export visible bookmarks as CSV. The file can be imported again.
- Diagnostic export shows what it will include before you download it.
- A command palette lists all actions. Open it with Ctrl+Shift+P (Cmd+Shift+P on Mac).
- A sort control orders the dashboard by title, address, newest, oldest or folder path. Your choice is remembered and saved with views.
- Review reminders can be turned on in Settings, with an interval of 1 to 365 days.
- The dashboard has an About dialog, and the popup About tab shows the author.

### Changed

- The popup, dashboard and settings have a new design with light and dark themes, new icons (Lucide) and clearer dialogs.
- The popup lists up to 20 matching bookmarks instead of 8.
- Settings use section cards and a save bar that stays in view. The selected section stays selected after you save.
- Menus, dialogs and controls work better with the keyboard.
- Library tools stay available while you select bookmarks.
- Previews for snapshots, imports and tag changes show readable names and results.
- About 24 settings and About texts that were still in English are now translated in 46 languages. Translations in the wrong language or script were corrected in 12 languages.
- Stored data moved to a newer format. Your bookmarks, tags and settings are kept. Old link-check results are cleared.

### Fixed

- The Stop button now stops a running link scan. Scans also stop on cancel or timeout, and old results from before a reset are ignored.
- Adding or removing a tag on a dashboard row no longer fails.
- Links from the right-click menu and the 1, 2 and 3 scope shortcuts open the right view.
- The popup width setting works. Compact is 380 px and Comfortable is 420 px.
- A bookmark is no longer marked as redirected when only the #fragment or the letter case of the host differs.
- Pages with a non-default port are no longer treated as the same page as the default port.
- The toolbar badge follows your matching preferences.
- The scheduled scan section in Settings has its text back, and the merge confirmation shows "newest" and "oldest" in your language.
- Deleting or moving many bookmarks keeps tags and order if some changes fail. Undo can retry what is left.
- Scheduled scans and reminders stay scheduled after an early exit.
- Long lists keep their scroll position when storage refreshes.
- Imports that stop partway are recorded, and the result shows what was done. A new bookmark is rolled back if saving its tags fails.
- Pocket titles with HTML entities import correctly.
- Missing translation entries and placeholders were added.

### Security

- CSV cells that look like spreadsheet formulas are made safe on export.

### Removed

- The fixed extension key and update address were removed from the manifest. The Chrome Web Store manages both. An unpacked build now gets its own extension ID and does not share data with the Store version.

## [4.44.0] - 2026-05-27

### Fixed

- Dragging several selected bookmarks within one folder now puts them in the right order and place. Before, they could land in the wrong slots or in reverse order.

## [4.43.0] - 2026-05-27

### Added

- New text from versions 4.38 to 4.42 is translated into Persian, Russian, Japanese, Spanish, French, German and Simplified Chinese.
- Other languages show these new texts in English.

## [4.42.0] - 2026-05-27

### Changed

- The code was prepared for a Firefox build.
- Favicons are skipped in browsers that do not provide them, so rows show a letter instead of errors.

## [4.41.0] - 2026-05-27

### Added

- Import from Pocket, Pinboard and Raindrop.io exports. Tags are kept.
- An "Import bookmarks" item in the dashboard list menu. It accepts HTML, JSON, CSV and text files and detects the format from the file.

### Security

- Imports skip links that are not http or https.

## [4.40.0] - 2026-05-27

### Added

- Tags: add your own labels to any bookmark, without changing the bookmark in Chrome.
- A tag strip above the list filters by your most used tags. Choosing several tags shows bookmarks that have all of them.
- Tags are lowercase and limited to 32 characters, 20 per bookmark and 500 in total.
- Tags are removed when their bookmark is deleted.

## [4.39.0] - 2026-05-27

### Added

- Drag and drop in the dashboard moves one or several bookmarks within a folder or into another folder.
- A line shows where the bookmark will land.
- An Undo button appears for 5 seconds after each move.

## [4.38.0] - 2026-05-27

### Added

- Fuzzy search in the popup finds bookmarks from partial or out-of-order text when normal search finds nothing.
- The right-click menu can show all bookmarks of a domain and find duplicates of a page or link.
- An optional scheduled link scan checks a small batch of bookmarks every few days and sends one notification when new broken links appear.

## [4.37.0] - 2026-05-27

### Added

- "Clear cached health data" in the list menu removes saved link-check results and leaves your bookmarks alone.

### Fixed

- CSV import and export now handle commas, line breaks and quotes inside cells, so an exported file imports back without loss.
- The list no longer goes blank when you scroll slowly.
- The settings page saves reliably when you close it.

## [4.36.0] - 2026-05-27

### Added

- Link-check results are now saved between dashboard visits for 7 days.
- Clicking the filled star in the popup removes the bookmark, with Undo.
- The popup and dashboard update when bookmarks change elsewhere.

### Fixed

- The oldest link-check results are cleared first when the saved list is full.
- The popup star button is faster with large libraries.
- "Repair redirected" now clears only the results it changed.

## [4.35.0] - 2026-05-27

### Fixed

- The toolbar badge now follows the popup mode you chose: Page, Host or Domain.
- Stopping a link scan now works after the scan retries with GET.
- The Duplicate, Untitled and Title collision labels in the popup are translated.

### Security

- Imports now reject links that are not http or https, such as `javascript:` and `data:`.

## [4.34.0] - 2026-04-14

### Fixed

- The dashboard list now updates right after you delete one or more bookmarks.
- The review reminder now repeats after its set interval, not after one day.
- Link checks skip file, browser and other non-web addresses.

## [4.33.0] - 2026-04-08

### Fixed

- Servers that answer a HEAD request with "405 Method Not Allowed" are no longer marked as broken.
- Menus close with one click instead of being handled twice.
- Two link scans can no longer start at once while a permission prompt is open.

### Changed

- The popup and dashboard redraw less, and number and date formatting is faster.

## [4.32.0] - 2026-04-08

### Fixed

- Startup no longer rewrites stored settings when nothing changed.
- A broken JSON import file now gives an error and does not crash the import.
- "Repair redirected" now finds the redirected bookmarks.
- Turning reminders off stays off when you mark bookmarks as reviewed, and deferring a reminder uses your chosen interval.
- The bulk bar shows the correct total, and scan progress is reset after a scan finishes.
- Filter labels are translated, and log writes no longer overwrite each other.

## [4.31.0] - 2026-04-08

### Fixed

- Several smaller bug fixes.

[Unreleased]: https://github.com/ehsanenaloo/Bookmark-Scope/compare/v5.4.0...main
[5.4.0]: https://github.com/ehsanenaloo/Bookmark-Scope/compare/v5.3.0...v5.4.0
[5.3.0]: https://github.com/ehsanenaloo/Bookmark-Scope/compare/v5.2.2...v5.3.0
[5.2.2]: https://github.com/ehsanenaloo/Bookmark-Scope/compare/v5.2.1...v5.2.2
[5.2.1]: https://github.com/ehsanenaloo/Bookmark-Scope/compare/v5.2.0...v5.2.1
[5.2.0]: https://github.com/ehsanenaloo/Bookmark-Scope/compare/v5.1.0...v5.2.0
[5.1.0]: https://github.com/ehsanenaloo/Bookmark-Scope/compare/v5.0.0...v5.1.0
[5.0.0]: https://github.com/ehsanenaloo/Bookmark-Scope/releases/tag/v5.0.0
