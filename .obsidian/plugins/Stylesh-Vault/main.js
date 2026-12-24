// ============================================================
//  StyleshVault — Obsidian Plugin
// ============================================================

const {
    Plugin, PluginSettingTab, Setting, MarkdownView, FileView, WorkspaceLeaf,
    getIcon, getIconIds, addIcon, SuggestModal, TFile, TFolder,
    debounce, Menu, Modal, Notice, setIcon,
    requestUrl, arrayBufferToBase64
} = require("obsidian");

// ─────────────────────────────────────────────────────────────
//  Constants
// ─────────────────────────────────────────────────────────────

const DEFAULT_SETTINGS = {
    enableBanner:               true,
    bannerProperty:             "banner",
    ShowHiddenPropsWhileEditing:       false,
    bannerPositionProperty:     "banner_y",
    bannerHeight:               170,
    bannerMargin:               0,
    bannerFading:               false,
    enableIcon:                 true,
    iconProperty:               "icon",
    iconSize:                   40,
    iconTopMargin:              145,
    iconTopMarginWithoutBanner: 0,
    iconLeftMargin:             22,
    iconGap:                    10,
    bannerIconGap:              0,
    iconInTitle:                true,
    showFileExplorerIcons:      true,
    mirrorNativeIcons:          true,
    hidePropsOnEditorOnly:      false,
    folderIcons:                {},
    folderIconsIndex:           {},
    fileIcons:                  {},
    hiddenProperties:           [],
    temporaryHiddenProperties:  [],
    temporaryViewTimeout:       60,
    uiProperty:                 "ui",
    enableCache:                true,
    cacheExpiryDays:            30,
    GlobalCache:             "offline",
    hideScrollbars:             true,
    iconColorPreferences:       {}
};

const VIDEO_EXTENSIONS   = [".mp4", ".webm", ".mov"];
const IMAGE_EXTENSIONS   = ["png", "jpg", "jpeg", "gif", "bmp", "svg", "webp", "mp4"];
const ICON_TIMEOUT_MS    = 5000;
const PROPERTY_EDIT_GRACE_MS = 1000;

// ─────────────────────────────────────────────────────────────
//  Pure helper functions
// ─────────────────────────────────────────────────────────────

function formatImageLink(link) {
    if (!link || typeof link !== "string") return "";
    return link.replace(/^!?\[\[|\]\]$/g, "");
}

function isEmoji(str) {
    return /^\p{Emoji}$/u.test(str) &&
        str.indexOf(".") === -1 &&
        str.indexOf("/") === -1;
}

function isExternalSvgUrl(url) {
    if (!url || typeof url !== "string") return false;
    return url.split("?")[0].toLowerCase().endsWith(".svg");
}

function isExternalUrl(src) {
    return typeof src === "string" &&
        (src.indexOf("http://") === 0 || src.indexOf("https://") === 0);
}

function isVideoSrc(src) {
    var lower = src.toLowerCase();
    for (var i = 0; i < VIDEO_EXTENSIONS.length; i++) {
        if (lower.endsWith(VIDEO_EXTENSIONS[i])) return true;
    }
    return false;
}

function withTimeout(promise, ms, label) {
    return Promise.race([
        promise,
        new Promise(function(_, reject) {
            setTimeout(function() {
                reject(new Error("Timeout: " + label));
            }, ms);
        })
    ]);
}

function applyColorFilter(img, colorPref) {
    if (!colorPref) return;
    var isDark = document.body.classList.contains("theme-dark");
    var shouldInvert =
        (colorPref === "white" && !isDark) ||
        (colorPref === "black" &&  isDark);
    img.style.filter = shouldInvert ? "invert(100%)" : "none";
}

// ─────────────────────────────────────────────────────────────
//  Main Plugin Class
// ─────────────────────────────────────────────────────────────

module.exports = class StyleshVault extends Plugin {

    // ── Lifecycle ─────────────────────────────────────────────

    async onload() {
        var startedAt = performance.now();
        await this.loadSettings();
        var settingsAt = performance.now();

        this.bufferFilePath =
            this.app.vault.configDir + "/plugins/stylesh-vault/buffer.json";

        // Property-editing state
        this.editingProperties     = new Set();
        this.propertyEditTimeout   = null;
        this.temporaryVisibleProps  = new Map();

        // Timer bookkeeping (for clean onunload)
        this.activeTimeouts  = new Map();
        this.activeIntervals = new Map();

        // MutationObserver for file-explorer folder expansion
        this.fileExplorerObserver = null;

        // WeakSet: tracks containers currently mid-render to prevent
        // concurrent duplicate renders on the same DOM element.
        // Entries are GC'd automatically when elements leave the DOM.
        this.renderingContainers = new WeakSet();

        // debouncedUpdate MUST be defined BEFORE registerAllEvents because
        // Obsidian fires layout-change during startup, before onload finishes.
        this.debouncedUpdate = debounce(function() {
            this.updateAllViews();
            this.updateTabIcons();
        }.bind(this), 300, true);

        this.addSettingTab(new StyleshVaultSettingTab(this.app, this));
        this.updateCssVariables();
        this.updateHiddenPropertiesCSS();

        this.registerAllEvents();
        this._registerFileOpenHandler();
        this._registerCommands();
        this._registerContextMenus();
        this._registerDomListeners();

        // Patch getIcon() before onLayoutReady so the sidebar icon is correct
        // on Obsidian's very first render — no flicker.
        var _self = this;
        this.app.workspace.iterateAllLeaves(function(leaf) {
            if (!leaf.view || !(leaf.view instanceof MarkdownView)) return;
            var file     = leaf.view.file;
            var filePath = file ? file.path : ((leaf.getViewState().state) || {}).file || null;
            if (!filePath) return;
            var tfile = file || _self.app.vault.getAbstractFileByPath(filePath);
            if (!(tfile instanceof TFile)) return;
            var fc = _self.app.metadataCache.getFileCache(tfile);
            var fm = fc ? fc.frontmatter : null;
            var iconValue = fm ? fm[_self.settings.iconProperty] : null;
            if (iconValue) _self._patchLeafGetIcon(leaf, iconValue, filePath);
        });

        // Initialise in-memory cache structures immediately so fetch
        // deduplication (pendingFetches) and _isCacheEntryFresh() work from
        // the very first render — even before buffer.json has been read.
        this.imageCache      = {};
        this.cacheTimestamps = {};
        this.pendingFetches  = new Map();

        // URLs (not the cached images themselves) currently used as a
        // banner somewhere in the vault. Kept separate from imageCache's
        // keys so the global interceptor below only ever touches banner
        // traffic — never icon images or anything else this plugin caches.
        this.cachedBannerUrls = this._collectBannerUrlsFromVault();

        // Make an already-cached banner the version served to EVERYONE —
        // this plugin's own renderer, any other plugin, and Obsidian core —
        // by patching the browser entry points a URL has to pass through
        // to reach the network. See the method itself for exactly what
        // this does and does not cover.
        this._installGlobalBannerCacheInterceptor();

        // Load buffer.json off the critical onload path.  Icons and banners
        // start rendering right away using an empty cache; once the file is
        // parsed (typically a few hundred ms later) the populated cache is
        // available for all subsequent resolveLink / fetchAndCacheImage calls.
        // This eliminates the largest single startup delay (~multi-second JSON
        // parse of a large cache blocking the entire plugin load).
        //
        // cacheReady is kept as an awaitable promise (rather than fire-and-
        // forget) so fetchAndCacheImage() can wait on it before deciding a
        // cache miss means "must hit the network" — otherwise a render that
        // fires before this read finishes would see an empty in-memory cache
        // and fetch online even though the image is already on disk. That
        // race is what breaks an already-cached banner loading offline right
        // when the vault opens.
        // Start reading right away, so banners and icons do not wait.
        this._cacheLoaded = false;
        this.cacheReady = this.initCache().then(function() {
            _self._cacheLoaded = true;
            // metadataCache may have indexed more files by now than were
            // available at the synchronous scan above — merge in the rest.
            _self._refreshCachedBannerUrls();
            _self._scheduleCoverRules();
        }).catch(function(err) {
            console.error("StyleshVault: error loading image cache:", err);
        });

        // Bases card covers (see _coverCacheActive). Start in whatever state
        // the current mode/connection calls for, and follow the connection
        // going away and coming back.
        this._refreshCoverCache();
        this.registerDomEvent(window, "offline", function() { _self._refreshCoverCache(); });
        this.registerDomEvent(window, "online",  function() { _self._refreshCoverCache(); });

        // The two scans above are a best effort — on a large vault,
        // metadataCache may still be indexing when they run, so a note's
        // banner can be missing from cachedBannerUrls until something else
        // notices it. These two listeners close that gap without requiring
        // the banner note itself to ever be opened:
        //   - "resolved" fires once, after the very first full-vault
        //     metadata index completes — a definitive catch-up pass.
        //   - "changed" fires per file from then on, so a banner property
        //     added or edited later is picked up immediately too.
        this.registerEvent(
            this.app.metadataCache.on("resolved", function() {
                _self._refreshCachedBannerUrls();
                _self._scheduleCoverRules();
            })
        );
        this.registerEvent(
            this.app.metadataCache.on("changed", function(file) {
                var fc = _self.app.metadataCache.getFileCache(file);
                var fm = fc ? fc.frontmatter : null;
                var bannerValue = fm ? fm[_self.settings.bannerProperty] : null;
                if (!bannerValue || typeof bannerValue !== "string") return;
                var cleaned = formatImageLink(bannerValue);
                if (isExternalUrl(cleaned) && !_self.cachedBannerUrls.has(cleaned)) {
                    _self.cachedBannerUrls.add(cleaned);
                    _self._scheduleCoverRules();
                }
            })
        );

        this.setupPropertyEditListeners();
        this.updateScrollbarStyle();

        this.registerEvent(
            this.app.workspace.on("css-change", function() {
                this.updateIconColorInversion();
            }.bind(this))
        );

        // ── Monkey-patch MarkdownView.prototype.setState ──────────────────
        // Intercepts every view-mode transition globally (file open, Ctrl/Cmd+E,
        // toolbar clicks) BEFORE Obsidian applies the state, so there is zero
        // flicker.  No event listeners or DOM manipulation are used.
        var _pluginSelf = this;
        var _proto = MarkdownView.prototype;
        this._origMarkdownViewSetState = _proto.setState;

        _proto.setState = function(state, result) {
            try {
                // Detect embedded transclusions: a real top-level leaf's containerEl
                // is never inside a .markdown-embed element, but embedded views are.
                // This is the most reliable guard — works even when .leaf/.leaf.view
                // are present on embed contexts in newer Obsidian builds.
                var _containerEl = this.containerEl || (this.leaf && this.leaf.containerEl);
                var _isEmbed = _containerEl
                    ? !!_containerEl.closest(".markdown-embed")
                    : true; // can't determine — treat as embed to be safe

                if (!_isEmbed && state) {
                    // Resolve file — this.file may not be set yet on first open;
                    // fall back to the path Obsidian passes inside the state object.
                    var _filePath = state.file || (state.state && state.state.file);
                    var _file = (this.file instanceof TFile)
                        ? this.file
                        : (_filePath ? _pluginSelf.app.vault.getAbstractFileByPath(_filePath) : null);

                    if (_file instanceof TFile) {
                        var _fc    = _pluginSelf.app.metadataCache.getFileCache(_file);
                        var _fm    = _fc ? _fc.frontmatter : null;
                        var _uiVal = _fm ? _fm[_pluginSelf.settings.uiProperty] : undefined;

                        if (_uiVal === "preview-force") {
                            state = Object.assign({}, state, { mode: "preview", source: false });
                        } else if (_uiVal === "edit-force") {
                            state = Object.assign({}, state, { mode: "source" });
                        }
                    }
                }
            } catch (e) {
                console.error("StyleshVault: setState patch error:", e);
            }
            return _pluginSelf._origMarkdownViewSetState.call(this, state, result);
        };

        // Rewrite an old data.json that still holds the image cache, so it
        // is not parsed again on every start.
        if (this._hasLegacyCache) {
            this.app.workspace.onLayoutReady(function() { _self.saveSettings(); });
        }

        console.log("StyleshVault: onload " +
            Math.round(performance.now() - startedAt) + " ms (settings " +
            Math.round(settingsAt - startedAt) + " ms)");
    }

    onunload() {
        if (this.propertyEditTimeout) clearTimeout(this.propertyEditTimeout);
        this.activeTimeouts.forEach(function(id)  { clearTimeout(id);  });
        this.activeIntervals.forEach(function(id) { clearInterval(id); });
        this.activeTimeouts.clear();
        this.activeIntervals.clear();
        this.temporaryVisibleProps.forEach(function(entry) {
            if (entry.timeout) clearTimeout(entry.timeout);
        });
        this.temporaryVisibleProps.clear();

        // Remove all injected DOM elements
        document.querySelectorAll(
            ".banner-image, .icon-wrapper, .pp-title-icon, .pp-file-icon, .pp-header-icon"
        ).forEach(function(el) { el.remove(); });

        var ppHidden = document.getElementById("pp-hidden-props");
        if (ppHidden) ppHidden.remove();
        document.querySelectorAll(".show-full-properties-btn")
            .forEach(function(btn) { btn.remove(); });

        // Unwrap any legacy pp-title-wrapper elements (backward compatibility)
        document.querySelectorAll(".pp-title-wrapper").forEach(function(w) {
            var title = w.querySelector(".inline-title");
            if (title) w.parentNode.insertBefore(title, w);
            w.remove();
        });

        document.body.classList.remove("hider-scroll");

        // Restore default tab icons and undo getIcon patches
        this.app.workspace.iterateAllLeaves(function(leaf) {
            // Restore monkey-patched getIcon so the sidebar / nav history
            // revert to the Obsidian default "lucide-file" immediately.
            if (leaf.view && leaf.view._pp_origGetIcon) {
                leaf.view.getIcon      = leaf.view._pp_origGetIcon;
                delete leaf.view._pp_origGetIcon;
            }

            if (!leaf.tabHeaderEl) return;
            var iconContainer =
                leaf.tabHeaderEl.querySelector(".workspace-tab-header-inner-icon");
            if (iconContainer) {
                iconContainer.style.display = "";
                var _origId = "lucide-file";
                try { if (leaf.view && leaf.view.getIcon) _origId = leaf.view.getIcon() || _origId; } catch (e) {}
                setIcon(iconContainer, _origId);
            }
            leaf.tabHeaderEl.removeAttribute("data-pp-icon");
            var tabIcon = leaf.tabHeaderEl.querySelector(".pp-tab-icon");
            if (tabIcon) tabIcon.remove();

            // Restore .view-header-icon
            var containerEl = leaf.containerEl || (leaf.view && leaf.view.containerEl);
            if (containerEl) {
                var headerIcon = containerEl.querySelector(
                    ".workspace-leaf-content .view-header .view-header-icon");
                if (headerIcon) {
                    var customEl   = headerIcon.querySelector(".pp-header-icon");
                    if (customEl) customEl.remove();
                    var defaultSvg = headerIcon.querySelector("svg");
                    if (defaultSvg) defaultSvg.style.display = "";
                }
            }
        });

        document.querySelectorAll(".metadata-property[data-pp-has-listener]")
            .forEach(function(el) { el.removeAttribute("data-pp-has-listener"); });

        this.renderingContainers = new WeakSet();

        if (this.fileExplorerObserver) {
            this.fileExplorerObserver.disconnect();
            this.fileExplorerObserver = null;
        }

        if (this._tabPassTimers) this._tabPassTimers.forEach(clearTimeout);
        if (this._tabHeaderObserver) {
            this._tabHeaderObserver.disconnect();
            this._tabHeaderObserver = null;
        }

        this.app.workspace.iterateAllLeaves(function(l) {
            var d = l.tabHeaderEl && l.tabHeaderEl.ownerDocument;
            var st = d && d.getElementById("pp-mirror-style");
            if (st) st.remove();
        });
        var mirrorStyle = document.getElementById("pp-mirror-style");
        if (mirrorStyle) mirrorStyle.remove();
        document.querySelectorAll("[data-pp-mirrored]").forEach(function(el) {
            el.removeAttribute("data-pp-mirrored");
        });
        document.querySelectorAll(".pp-tab-icon[data-pp-mirror]")
            .forEach(function(el) { el.remove(); });

        // Disconnect every native-icon mirror observer
        if (this._mirrors) {
            this._mirrors.forEach(function(entry) { entry.obs.disconnect(); });
            this._mirrors.clear();
        }

        // Disconnect the top-level workspace icon observer
        if (this._workspaceIconObserver) {
            this._workspaceIconObserver.disconnect();
            this._workspaceIconObserver = null;
        }
        // Disconnect any per-element view-header-icon guards
        if (this._viewHeaderObservers) {
            this.app.workspace.getLeavesOfType("markdown").forEach(function(leaf) {
                var obs = self._viewHeaderObservers && self._viewHeaderObservers.get(leaf);
                if (obs) { obs.disconnect(); }
            });
            this._viewHeaderObservers = null;
        }


        // Restore the original MarkdownView.prototype.setState
        if (this._origMarkdownViewSetState) {
            MarkdownView.prototype.setState = this._origMarkdownViewSetState;
            this._origMarkdownViewSetState = null;
        }

        // Undo the global fetch/XHR/img-video-src patches from
        // _installGlobalBannerCacheInterceptor so nothing leaks past unload.
        this._uninstallGlobalBannerCacheInterceptor();
        this._uninstallBannerDomObserver();
        this._teardownCoverCache();

        // Never save before the cache was read: that would empty buffer.json.
        if (this._cacheLoaded) {
            this.saveBufferData().catch(function(err) {
                console.error("Error saving buffer on unload:", err);
            });
        }
    }

    // ── Registration helpers ──────────────────────────────────

    _registerFileOpenHandler() {
        var self = this;
        this.registerEvent(
            this.app.workspace.on("file-open", function(file) {
                setTimeout(async function() {
                    self.cleanupDuplicates(file);

                    // Set initial view mode for plain "preview" / "edit" values
                    // (non-force: only applied once on open, user can still switch).
                    if (file instanceof TFile) {
                        var fc = self.app.metadataCache.getFileCache(file);
                        var fm = fc ? fc.frontmatter : null;
                        var uiVal = fm ? fm[self.settings.uiProperty] : undefined;

                        if (uiVal === "preview" || uiVal === "edit") {
                            var activeLeaf = self.app.workspace.activeLeaf;
                            if (activeLeaf && activeLeaf.view instanceof MarkdownView &&
                                activeLeaf.view.file &&
                                activeLeaf.view.file.path === file.path) {

                                var targetMode = uiVal === "preview" ? "preview" : "source";
                                var state = activeLeaf.getViewState();
                                var cur   = state.state || {};
                                if (cur.mode !== targetMode) {
                                    var newState = Object.assign({}, state, {
                                        state: Object.assign({}, cur, { mode: targetMode })
                                    });
                                    activeLeaf.setViewState(newState).catch(function(err) {
                                        console.error("StyleshVault: error setting initial view mode:", err);
                                    });
                                }
                            }
                        }

                        if (fm && await self.isFileFromTemplate(file)) {
                            await self.processSpecialBanner(file, fm);
                        }
                    }

                    self.debouncedUpdate();
                    self._scheduleTabIconPasses();
                    self.addShowFullPropertiesButtons();
                    self.updateHiddenPropertiesCSS();
                }, 50);
            })
        );
    }

    _registerCommands() {
        var self = this;

        function withActiveFile(fn) {
            return function(checking) {
                var file = self.app.workspace.getActiveFile();
                if (!(file instanceof TFile)) return false;
                if (!checking) fn(file);
                return true;
            };
        }

        this.addCommand({
            id: "debug-icon-report",
            icon: "bug",
            name: "Copy icon debug report (video/media tabs)",
            callback: function() { self._copyIconDebugReport(); }
        });

        this.addCommand({
            id: "select-icon",
            icon: "smile-plus",
            name: "Select Icon",
            checkCallback: withActiveFile(function(file) {
                new IconSuggestModal(self.app, self, file).open();
            })
        });

        this.addCommand({
            id: "select-banner",
            icon: "image-plus",
            name: "Select Banner",
            checkCallback: withActiveFile(function(file) {
                new BannerSuggestModal(self.app, self, file).open();
            })
        });

        this.addCommand({
            id: "force-refresh-icons",
            icon: "refresh-cw",
            name: "Clear the Cache & Refresh icons",
            callback: async function() {
                self._clearRenderCaches();
                await self.clearImageCache();
                self.updateAllViews();
                new Notice("Icons refreshed and cache cleared");
            }
        });

        this.addCommand({
            id: "clean-unused-banner-cache",
            icon: "trash-2",
            name: "Clean Unused Banner Cache",
            callback: async function() {
                new Notice("Scanning vault for banner usage\u2026");
                try {
                    var result = await self.cleanUnusedBannerCache();
                    if (result.removed === 0) {
                        new Notice("Banner cache is clean \u2014 no unused entries found.");
                    } else {
                        new Notice(
                            "Removed " + result.removed +
                            " unused banner cache entr" +
                            (result.removed === 1 ? "y" : "ies") +
                            " (" + result.kept + " kept)."
                        );
                    }
                } catch (err) {
                    console.error("cleanUnusedBannerCache error:", err);
                    new Notice("Error while cleaning banner cache. See console.");
                }
            }
        });

        this.addCommand({
            id: "index-banner-images",
            icon: "database",
            name: "Index All Banner Images to Cache",
            callback: async function() {
                if (!self.settings.enableCache) {
                    new Notice("Image cache is disabled. Enable it in settings first.");
                    return;
                }

                new Notice("Scanning vault for uncached banner images\u2026");

                try {
                    var bannerProp = self.settings.bannerProperty;
                    var allFiles   = self.app.vault.getMarkdownFiles();
                    var toFetch    = []; // { url, sourcePath }

                    // ── 1. Collect external banner URLs not yet freshly cached ──
                    for (var i = 0; i < allFiles.length; i++) {
                        var file = allFiles[i];
                        var fc   = self.app.metadataCache.getFileCache(file);
                        var fm   = fc ? fc.frontmatter : null;
                        if (!fm) continue;

                        var bannerValue = fm[bannerProp];
                        if (!bannerValue || typeof bannerValue !== "string") continue;

                        // Normalise: strip wiki-link wrappers if present
                        var cleaned = formatImageLink(bannerValue);

                        // Only external URLs are stored in imageCache
                        if (!isExternalUrl(cleaned)) continue;

                        // Skip if already freshly cached
                        if (self._isCacheEntryFresh(cleaned)) continue;

                        // Deduplicate — the same URL may appear in many notes
                        var alreadyQueued = false;
                        for (var j = 0; j < toFetch.length; j++) {
                            if (toFetch[j].url === cleaned) { alreadyQueued = true; break; }
                        }
                        if (!alreadyQueued) {
                            toFetch.push({ url: cleaned, sourcePath: file.path });
                        }
                    }

                    if (toFetch.length === 0) {
                        new Notice("All banner images are already cached \u2014 nothing to index.");
                        return;
                    }

                    new Notice(
                        "Indexing " + toFetch.length + " uncached banner image" +
                        (toFetch.length === 1 ? "" : "s") + "\u2026"
                    );

                    // ── 2. Fetch and cache each URL sequentially ───────────────
                    var succeeded = 0;
                    var failed    = 0;

                    for (var k = 0; k < toFetch.length; k++) {
                        var entry = toFetch[k];
                        try {
                            await self.fetchAndCacheImage(entry.url, entry.sourcePath);
                            // Verify the entry landed in the cache
                            if (self._isCacheEntryFresh(entry.url)) {
                                succeeded++;
                            } else {
                                failed++;
                            }
                        } catch (err) {
                            console.error("StyleshVault: failed to index banner:", entry.url, err);
                            failed++;
                        }
                    }

                    var msg = "Indexed " + succeeded +
                              " banner image" + (succeeded === 1 ? "" : "s");
                    if (failed > 0) {
                        msg += " (" + failed + " failed \u2014 see console)";
                    }
                    new Notice(msg + ".");

                } catch (err) {
                    console.error("StyleshVault: index-banner-images error:", err);
                    new Notice("Error while indexing banner images. See console.");
                }
            }
        });

        this.addCommand({
            id: "show-all-hidden-properties",
            icon: "eye",
            name: "Show All Hidden Properties Temporarily",
            checkCallback: withActiveFile(function(file) {
                self.showTemporaryProperties(file, self.settings.hiddenProperties);
            })
        });

        this.addCommand({
            id: "show-temporary-properties",
            icon: "clock",
            name: "Show Temporary Properties",
            checkCallback: withActiveFile(function(file) {
                self.showTemporaryProperties(
                    file, self.settings.temporaryHiddenProperties);
            })
        });

        this.addCommand({
            id: "set-icon-color-preference",
            icon: "palette",
            name: "Set Icon Color Preference",
            checkCallback: function(checking) {
                var file = self.app.workspace.getActiveFile();
                if (!(file instanceof TFile)) return false;
                var fc = self.app.metadataCache.getFileCache(file);
                var fm = fc ? fc.frontmatter : null;
                var iconValue = fm ? fm[self.settings.iconProperty] : null;
                if (iconValue && isExternalUrl(iconValue)) {
                    if (!checking)
                        new IconColorPreferenceModal(self.app, self, iconValue).open();
                    return true;
                }
                if (!checking)
                    new Notice("No external icon URL found in the current file");
                return false;
            }
        });

        this.addCommand({
            id: "clear-icon-color-preferences",
            icon: "eraser",
            name: "Clear All Icon Color Preferences",
            callback: async function() {
                self.settings.iconColorPreferences = {};
                await self.saveSettings();
                new Notice("All icon color preferences cleared");
                self.forceRefreshAllIcons();
            }
        });

    }

    _registerContextMenus() {
        var self = this;

        this.registerEvent(
            this.app.workspace.on("file-menu", function(menu, file) {
                if (!(file instanceof TFile) && !(file instanceof TFolder)) return;
                menu.addItem(function(item) {
                    item.setTitle("Change Icon").setIcon("image-plus")
                        .onClick(function() {
                            new IconSuggestModal(self.app, self, file).open();
                        });
                });
                if (file instanceof TFile && file.extension !== "md" &&
                    self.settings.fileIcons[file.path]) {
                    menu.addItem(function(item) {
                        item.setTitle("Remove Icon").setIcon("trash")
                            .onClick(async function() {
                                delete self.settings.fileIcons[file.path];
                                await self.saveSettings();
                                self.forceRefreshAllIcons();
                            });
                    });
                }
            })
        );

        this.registerDomEvent(document, "contextmenu", function(evt) {
            var view = self.app.workspace.getActiveViewOfType(MarkdownView);
            if (!view || !view.file) return;

            if (evt.target.closest(".banner-image")) {
                evt.preventDefault();
                var menu = new Menu();
                menu.addItem(function(i) {
                    i.setTitle("Change Banner").setIcon("image").onClick(function() {
                        new BannerSuggestModal(self.app, self, view.file).open();
                    });
                });
                menu.addItem(function(i) {
                    i.setTitle("Change Banner Position").setIcon("move-vertical")
                        .onClick(function() {
                            new BannerPositionModal(self.app, self, view.file).open();
                        });
                });
                menu.addItem(function(i) {
                    i.setTitle("Remove Banner").setIcon("trash").onClick(function() {
                        self.app.fileManager.processFrontMatter(
                            view.file, function(fm) {
                                delete fm[self.settings.bannerProperty];
                            });
                    });
                });
                menu.showAtPosition({ x: evt.clientX, y: evt.clientY });
            }

            if (evt.target.closest(".icon-image") ||
                evt.target.closest(".pp-title-icon")) {
                evt.preventDefault();
                var iconMenu = new Menu();
                iconMenu.addItem(function(i) {
                    i.setTitle("Change Icon").setIcon("image-plus").onClick(function() {
                        new IconSuggestModal(self.app, self, view.file).open();
                    });
                });
                iconMenu.addItem(function(i) {
                    i.setTitle("Remove Icon").setIcon("trash").onClick(function() {
                        self.app.fileManager.processFrontMatter(
                            view.file, function(fm) {
                                delete fm[self.settings.iconProperty];
                            });
                    });
                });
                iconMenu.showAtPosition({ x: evt.clientX, y: evt.clientY });
            }
        });
    }

    _registerDomListeners() {
        var self = this;

        this.registerEvent(
            this.app.workspace.on("active-leaf-change",
                debounce(function() { self.setupPropertyContextMenus(); }, 100))
        );

        this.app.workspace.onLayoutReady(function() {
            self.setupPropertyContextMenus();
            self.addShowFullPropertiesButtons();
            self._observeFileExplorer();

            // workspace.containerEl exists once layout is ready; observing
            // it here (once) covers every current and future leaf/pane.
            self._installBannerDomObserver();

            // Stamp icons on every tab that was already open when the vault
            // loaded, including background tabs whose leaf.view.file is null.
            // updateAllViews() internally calls the fixed updateTabIcons() which
            // now reads the file path from leaf state for unactivated tabs.
            self.updateAllViews();

            // Tabs are created/populated gradually on startup (many tabs,
            // deferred leaves). Re-run a few times and watch for new tab
            // headers so every tab gets its icon without clicking through.
            [400, 1200, 3000].forEach(function(ms) {
                setTimeout(function() { self.updateAllViews(); }, ms);
            });
            self._installTabHeaderObserver();

            // Obsidian renders some file-explorer items lazily, a tick or two
            // after layout-ready. Re-run the explorer pass after a short delay
            // so those items receive their icons without needing a manual action.
            setTimeout(function() {
                if (self.settings.showFileExplorerIcons) self.updateFileExplorer();
            }, 500);
        });

        this.registerEvent(
            this.app.workspace.on("layout-change", function() {
                self._observeFileExplorer();
            })
        );
    }

    _copyIconDebugReport() {
        var self = this, out = [];
        var cut = function(el) { return el ? el.outerHTML.slice(0, 1200) : "(none)"; };
        out.push("mirrorNativeIcons=" + this.settings.mirrorNativeIcons +
                 " enableIcon=" + this.settings.enableIcon +
                 " showFileExplorerIcons=" + this.settings.showFileExplorerIcons +
                 " FileView=" + typeof FileView + " WorkspaceLeaf=" + typeof WorkspaceLeaf);
        var reg = this.app.viewRegistry;
        var media = /\.(mp4|webm|mov|mkv|ogv|m4v)$/i, seen = 0, paths = [];
        this.app.workspace.iterateAllLeaves(function(leaf) {
            var p = self._leafFilePath(leaf);
            if (!(p && media.test(p)) && seen >= 3) return;
            if (!(p && media.test(p))) { seen++; }
            if (p) paths.push(p);
            var v = leaf.view, rep = {};
            try {
                rep.path = p;
                rep.deferred = !!leaf.isDeferred;
                rep.viewType = v && v.getViewType ? v.getViewType() : "?";
                rep.ctor = v && v.constructor ? v.constructor.name : "?";
                rep.isFileView = typeof FileView === "function" && v instanceof FileView;
                rep.isFileLeaf = self._isFileLeaf(leaf);
                rep.sidebar = self._isSidebarLeaf(leaf);
                rep.customIcon = p ? self._getIconValueForPath(p) : null;
                try { rep.getIcon = v.getIcon(); } catch (e) { rep.getIcon = "ERR " + e.message; }
                rep.mirrored = leaf.tabHeaderEl ? leaf.tabHeaderEl.hasAttribute("data-pp-mirrored") : null;
                rep.styleInDoc = leaf.tabHeaderEl ?
                    !!leaf.tabHeaderEl.ownerDocument.getElementById("pp-mirror-style") : null;
            } catch (e) { rep.error = String(e); }
            out.push("--- LEAF " + JSON.stringify(rep));
            out.push("TAB HEADER: " + cut(leaf.tabHeaderEl &&
                leaf.tabHeaderEl.querySelector(".workspace-tab-header-inner")));
            out.push("VIEW HEADER ICON: " + cut(self._leafHeaderIconEl(leaf)));
        });
        paths.filter(function(p) { return media.test(p); }).forEach(function(p) {
            var ext = p.split(".").pop().toLowerCase();
            var type = null;
            try { type = reg.getTypeByExtension ? reg.getTypeByExtension(ext) : (reg.typeByExtension || {})[ext]; } catch (e) {}
            var svg = null;
            try { svg = self._typeIconSvg(ext, self.app.vault.getAbstractFileByPath(p)); } catch (e) {}
            var item = document.querySelector('.tree-item-self[data-path="' + p.replace(/"/g, '\\"') + '"]');
            out.push("--- EXPLORER " + p + " registryType=" + type);
            out.push("TYPE ICON: " + cut(svg));
            out.push("EXPLORER ITEM ICON: " + cut(item && item.querySelector(".pp-file-icon")));
        });
        var text = out.join("\n");
        console.log(text);
        var done = function() { new Notice("Icon debug report copied. Paste it in the chat."); };
        try { navigator.clipboard.writeText(text).then(done, done); } catch (e) { done(); }
    }

    /**
     * Run a few direct tab-icon passes shortly after a workspace change.
     * Startup already works this way; relying only on the 300 ms debounce can
     * leave a freshly opened tab without its icon when events keep arriving
     * or Obsidian finishes rendering the tab header later.
     */
    _scheduleTabIconPasses() {
        var self = this;
        if (this._tabPassTimers) this._tabPassTimers.forEach(clearTimeout);
        this._tabPassTimers = [60, 400, 1200].map(function(ms) {
            return setTimeout(function() {
                try { self.updateTabIcons(); } catch (e) { console.error(e); }
            }, ms);
        });
    }

    _installTabHeaderObserver() {
        if (this._tabHeaderObserver) return;
        var self = this;
        this._tabHeaderObserver = new MutationObserver(function(muts) {
            for (var i = 0; i < muts.length; i++) {
                var added = muts[i].addedNodes;
                for (var j = 0; j < added.length; j++) {
                    var n = added[j];
                    if (n.nodeType !== 1) continue;
                    if (n.classList.contains("workspace-tab-header") ||
                        n.querySelector(".workspace-tab-header")) {
                        self.debouncedUpdate();
                        return;
                    }
                }
            }
        });
        this._tabHeaderObserver.observe(this.app.workspace.containerEl,
            { childList: true, subtree: true });
    }

    _observeFileExplorer() {
        if (!this.settings.showFileExplorerIcons) return;
        var self = this;

        if (!this.fileExplorerObserver) {
            this.fileExplorerObserver = new MutationObserver(function(mutations) {
                var needsUpdate = false;
                for (var m = 0; m < mutations.length; m++) {
                    var mut = mutations[m];

                    // Case 1: new tree-item nodes were injected (folder expand
                    // that renders children for the first time, or a new file).
                    if (mut.type === "childList") {
                        var added = mut.addedNodes;
                        for (var n = 0; n < added.length; n++) {
                            var node = added[n];
                            if (node.nodeType !== 1) continue;
                            if (node.classList && (
                                node.classList.contains("tree-item") ||
                                node.querySelector(".tree-item-self[data-path]")
                            )) {
                                needsUpdate = true;
                                break;
                            }
                        }
                    }

                    // Case 2: a folder's is-collapsed class was toggled (expand/
                    // collapse). Child nodes may already be in the DOM but were
                    // hidden; they need icons stamped now that they are visible.
                    if (!needsUpdate && mut.type === "attributes") {
                        var target = mut.target;
                        if (target.classList &&
                            (target.classList.contains("tree-item") ||
                             target.classList.contains("tree-item-self"))) {
                            needsUpdate = true;
                        }
                    }

                    if (needsUpdate) break;
                }
                if (needsUpdate) self.updateFileExplorer();
            });
        }

        this.app.workspace.getLeavesOfType("file-explorer").forEach(function(leaf) {
            var container = leaf.view.containerEl;
            if (!container.hasAttribute("data-pp-observed")) {
                container.setAttribute("data-pp-observed", "true");
                self.fileExplorerObserver.observe(container, {
                    childList:  true,
                    subtree:    true,
                    // Watch for is-collapsed class toggles so expanding a folder
                    // that was already in the DOM triggers an icon refresh.
                    attributes: true,
                    attributeFilter: ["class"]
                });
            }
        });
    }

    registerAllEvents() {
        var self = this;

        // layout-change: general view update
        this.registerEvent(this.app.workspace.on("layout-change", function() {
            self.debouncedUpdate();
            self._scheduleTabIconPasses();
        }));

        // active-leaf-change: view update + property buttons
        this.registerEvent(this.app.workspace.on("active-leaf-change",
            function() {
                self.debouncedUpdate();
                self._scheduleTabIconPasses();
                setTimeout(function() { self.addShowFullPropertiesButtons(); }, 100);
            }
        ));

        // metadataCache changed: cleanup + view update
        this.registerEvent(this.app.metadataCache.on("changed", function(file) {
            setTimeout(function() {
                self.cleanupDuplicates(file);
                self.debouncedUpdate();
            }, 50);
        }));

        // file-open: handled entirely by _registerFileOpenHandler (no duplicate here)

        // Registered after layout-ready: during startup Obsidian fires
        // "create" once for every file in the vault.
        this.app.workspace.onLayoutReady(function() {
            self.registerEvent(self.app.vault.on("create", function(file) {
                if (!(file instanceof TFile)) return;
                setTimeout(function() {
                    var af = self.app.workspace.getActiveFile();
                    if (af && af.path === file.path) self.updateHiddenPropertiesCSS();
                }, 100);
            }));
        });

        // ── Folder-icon migration on rename / move ────────────────────────
        // When a folder (or any item) is renamed or moved, Obsidian fires the
        // vault "rename" event with (file, oldPath).  We use this to keep
        // folderIcons in sync so custom icons survive renames and moves.
        this.registerEvent(this.app.vault.on("rename", function(file, oldPath) {
            if (file instanceof TFile) {
                if (self.settings.fileIcons[oldPath] !== undefined) {
                    self.settings.fileIcons[file.path] = self.settings.fileIcons[oldPath];
                    delete self.settings.fileIcons[oldPath];
                    self.saveSettings().then(function() { self.debouncedUpdate(); });
                }
                return;
            }
            if (!(file instanceof TFolder)) return;
            self._migrateFolderIconOnRename(oldPath, file);
            // Files inside a renamed folder: move their fileIcons keys too.
            var prefix = oldPath + "/", moved = false;
            Object.keys(self.settings.fileIcons).forEach(function(k) {
                if (k.indexOf(prefix) === 0) {
                    self.settings.fileIcons[file.path + "/" + k.slice(prefix.length)] =
                        self.settings.fileIcons[k];
                    delete self.settings.fileIcons[k];
                    moved = true;
                }
            });
            if (moved) self.saveSettings().then(function() { self.debouncedUpdate(); });
        }));

        this.registerEvent(this.app.vault.on("delete", function(file) {
            if (file instanceof TFile && self.settings.fileIcons[file.path] !== undefined) {
                delete self.settings.fileIcons[file.path];
                self.saveSettings();
            }
        }));
    }

    // ── Icon colour management ────────────────────────────────

    async setIconColorPreference(iconUrl, color) {
        if (!this.settings.iconColorPreferences)
            this.settings.iconColorPreferences = {};
        this.settings.iconColorPreferences[iconUrl] = color;
        await this.saveSettings();
        new Notice("Icon color preference set to " + color);
        this.forceRefreshAllIcons();
    }

    async getIconColorPreference(iconUrl) {
        var prefs = this.settings.iconColorPreferences;
        if (!prefs || prefs[iconUrl] === undefined) return null;
        return prefs[iconUrl];
    }

    updateIconColorInversion() {
        var selectors = [
            ".icon-image img.icon-color-adjustable",
            ".pp-title-icon img.icon-color-adjustable",
            ".pp-file-icon img.icon-color-adjustable",
            ".pp-tab-icon img.icon-color-adjustable",
            ".workspace-tab-header-inner-icon img.icon-color-adjustable"
        ].join(", ");

        document.querySelectorAll(selectors).forEach(function(img) {
            applyColorFilter(img, img.getAttribute("data-color-pref"));
        });
    }

    /**
     * Clear render state so every icon-wrapper re-renders on the next
     * processView call.  Removes data-icon from existing wrappers rather than
     * deleting the DOM nodes, so the next render is an in-place update.
     */
    _clearRenderCaches() {
        this.renderingContainers = new WeakSet();
        document.querySelectorAll(".icon-wrapper[data-icon]").forEach(function(w) {
            w.removeAttribute("data-icon");
        });
    }

    forceRefreshAllIcons() {
        this._typeIconCache = new Map();
        document.querySelectorAll(".pp-file-icon[data-icon^='native:']")
            .forEach(function(el) { el.remove(); });
        this._clearRenderCaches();
        this.updateAllViews();
        this.updateTabIcons();
        if (this.settings.showFileExplorerIcons) this.updateFileExplorer();
    }

    // ── Hidden properties ─────────────────────────────────────

    async showTemporaryProperties(file, propsArray) {
        if (!file || !file.path) return;
        if (propsArray.length === 0) {
            new Notice("No properties selected to show.");
            return;
        }

        var self       = this;
        var filePath   = file.path;
        var timeoutKey = "tempProps-" + filePath;

        var previous = this.temporaryVisibleProps.get(filePath);
        if (previous && previous.timeout) clearTimeout(previous.timeout);
        if (this.activeTimeouts.has(timeoutKey))
            clearTimeout(this.activeTimeouts.get(timeoutKey));

        this.temporaryVisibleProps.set(filePath,
            { props: new Set(propsArray), timeout: null });
        this.updateHiddenPropertiesCSS();
        new Notice("Showing " + propsArray.length + " properties for " +
            this.settings.temporaryViewTimeout + " seconds");

        var timeout = setTimeout(function() {
            self.hideTemporaryProperties(filePath);
        }, this.settings.temporaryViewTimeout * 1000);

        this.temporaryVisibleProps.get(filePath).timeout = timeout;
        this.activeTimeouts.set(timeoutKey, timeout);
    }

    hideTemporaryProperties(filePath) {
        var data = this.temporaryVisibleProps.get(filePath);
        if (data) {
            if (data.timeout) clearTimeout(data.timeout);
            this.temporaryVisibleProps.delete(filePath);
            this.updateHiddenPropertiesCSS();
            new Notice("Temporary properties have been hidden");
        }
        var timeoutKey = "tempProps-" + filePath;
        if (this.activeTimeouts.has(timeoutKey)) {
            clearTimeout(this.activeTimeouts.get(timeoutKey));
            this.activeTimeouts.delete(timeoutKey);
        }
    }

    updateHiddenPropertiesCSS() {
    var styleEl = document.getElementById("pp-hidden-props") ||
        document.head.createEl("style", { id: "pp-hidden-props" });

    var activeFile      = this.app.workspace.getActiveFile();
    var currentFilePath = activeFile ? activeFile.path : null;
    var entry = currentFilePath
        ? this.temporaryVisibleProps.get(currentFilePath) : null;
    var tempProps = entry ? entry.props : new Set();

    // 1. جلب المتغير من الإعدادات هنا ليكون متاحاً داخل الـ map
    var hidePropsOnEditorOnly = this.settings.hidePropsOnEditorOnly; 

    var self  = this;
    var rules = this.settings.hiddenProperties.map(function(prop) {
        var isVisible = tempProps.has(prop);
        if (self.settings.ShowHiddenPropsWhileEditing) {
          var isVisible = self.editingProperties.has(prop) || tempProps.has(prop);
        }
        
        // 2. استخدام المتغير بشكل طبيعي الآن
        if (hidePropsOnEditorOnly) {
            return isVisible
                ? ":is(.markdown-preview-view, .markdown-source-view) .metadata-property[data-property-key=\"" + prop +
                  "\"] { opacity: 1 !important; display: block !important; }"
                : ":is(.markdown-preview-view, .markdown-source-view) .metadata-property[data-property-key=\"" + prop +
                  "\"] { display: none !important; }";
        } else { 
            // استخدام else مباشرة هنا أفضل وأضمن من else if
            return isVisible
                ? ".metadata-property[data-property-key=\"" + prop +
                  "\"] { opacity: 1 !important; display: block !important; }"
                : ".metadata-property[data-property-key=\"" + prop +
                  "\"] { display: none !important; }";
        }
    });

    styleEl.innerText = rules.join("\n");
}

    addShowFullPropertiesButtons() {
        var file = this.app.workspace.getActiveFile();
        if (!file) return;
        var self = this;

        document.querySelectorAll(".metadata-container").forEach(function(container) {
            if (container.querySelector(".show-full-properties-btn")) return;
            var header = container.querySelector(".metadata-container-heading");
            if (!header) return;

            var btn = document.createElement("button");
            btn.classList.add("show-full-properties-btn");
            btn.textContent = "Show All Hidden";
            btn.title = "Show all hidden properties temporarily";
            btn.addEventListener("click", async function(e) {
                e.stopPropagation();
                e.preventDefault();
                await self.showTemporaryProperties(
                    file, self.settings.hiddenProperties);
            });
            header.appendChild(btn);
        });
    }

    // ── Property context menus ────────────────────────────────

    handlePropertyContextMenu(evt, propertyEl) {
        evt.preventDefault();
        evt.stopPropagation();

        var self         = this;
        var propertyKey  = propertyEl.getAttribute("data-property-key");
        if (!propertyKey) return;

        var isHidden     = this.settings.hiddenProperties.includes(propertyKey);
        var isInTempView = this.settings.temporaryHiddenProperties.includes(propertyKey);
        var menu         = new Menu();

        menu.addItem(function(item) {
            item.setTitle(isHidden
                    ? "Unhide property \"" + propertyKey + "\""
                    : "Hide property \"" + propertyKey + "\"")
                .setIcon(isHidden ? "eye" : "eye-off")
                .onClick(async function() {
                    if (isHidden) {
                        self.settings.hiddenProperties.remove(propertyKey);
                        self.settings.temporaryHiddenProperties.remove(propertyKey);
                        new Notice("Property \"" + propertyKey +
                            "\" is now permanently visible");
                    } else {
                        self.settings.hiddenProperties.push(propertyKey);
                        new Notice("Property \"" + propertyKey + "\" is now hidden");
                        self.editingProperties.add(propertyKey);
                        self.updateHiddenPropertiesCSS();
                        setTimeout(function() {
                            self.editingProperties.delete(propertyKey);
                            self.updateHiddenPropertiesCSS();
                        }, 3000);
                    }
                    await self.saveSettings();
                    self.updateHiddenPropertiesCSS();
                });
        });

        if (isHidden) {
            menu.addItem(function(item) {
                item.setTitle(isInTempView
                        ? "Remove from temporary view"
                        : "Add to temporary view")
                    .setIcon("square-dashed-mouse-pointer")
                    .onClick(async function() {
                        if (isInTempView) {
                            self.settings.temporaryHiddenProperties.remove(propertyKey);
                            new Notice("\"" + propertyKey +
                                "\" removed from temporary view");
                        } else {
                            self.settings.temporaryHiddenProperties.push(propertyKey);
                            new Notice("\"" + propertyKey +
                                "\" added to temporary view");
                        }
                        await self.saveSettings();
                    });
            });
        }

        menu.addSeparator();
        menu.showAtPosition({ x: evt.clientX, y: evt.clientY });
    }

    setupPropertyContextMenus() {
        var self = this;
        document.querySelectorAll(
            ".metadata-property:not([data-pp-has-listener])"
        ).forEach(function(el) {
            el.setAttribute("data-pp-has-listener", "true");
            el.addEventListener("contextmenu", function(evt) {
                self.handlePropertyContextMenu(evt, el);
            });
        });
    }

    setupPropertyEditListeners() {
        var self = this;

        this.registerDomEvent(document, "focusin", function(evt) {
            var propertyEl = evt.target.closest(".metadata-property");
            if (!propertyEl) return;
            var key = propertyEl.getAttribute("data-property-key");
            if (key && self.settings.hiddenProperties.includes(key)) {
                self.editingProperties.add(key);
                if (self.propertyEditTimeout)
                    clearTimeout(self.propertyEditTimeout);
                self.updateHiddenPropertiesCSS();
            }
        });

        this.registerDomEvent(document, "focusout", function(evt) {
            var propertyEl = evt.target.closest(".metadata-property");
            if (!propertyEl) return;
            var key = propertyEl.getAttribute("data-property-key");
            if (key && self.editingProperties.has(key)) {
                self.propertyEditTimeout = setTimeout(function() {
                    self.editingProperties.delete(key);
                    self.updateHiddenPropertiesCSS();
                }, PROPERTY_EDIT_GRACE_MS);
            }
        });
    }

    // ── Duplicate element cleanup ─────────────────────────────

    cleanupDuplicates(file) {
        var filePath = file ? file.path : null;
        if (!filePath) return;

        var self = this;
        var cleanedContainers = new Set();
        var containers = [];

        this.app.workspace.getLeavesOfType("markdown").forEach(function(leaf) {
            if (!leaf.view || !leaf.view.file || leaf.view.file.path !== filePath)
                return;
            var contentEl = leaf.view.contentEl;
            var scroller  = contentEl.querySelector(
                ".markdown-source-view > .cm-editor > .cm-scroller");
            var preview   = contentEl.querySelector(
                ".markdown-reading-view > .markdown-preview-view");
            if (scroller) containers.push(scroller);
            if (preview)  containers.push(preview);
        });

        containers.forEach(function(container) {
            if (cleanedContainers.has(container)) return;
            cleanedContainers.add(container);
            self._deduplicateByAttr(container, ":scope > .icon-wrapper", "data-icon");
            self._deduplicateByAttr(container, ":scope > .banner-image", "data-src");
        });
    }

    _deduplicateByAttr(scope, selector, attr) {
        var els = scope.querySelectorAll(selector);
        if (els.length <= 1) return;
        var firstVal = els[0].getAttribute(attr);
        for (var i = 1; i < els.length; i++) {
            if (els[i].getAttribute(attr) === firstVal) els[i].remove();
        }
    }

    // ── Special banner (random / serial) ─────────────────────

    async isFileFromTemplate(file) {
        if (!file) return false;
        var path = file.path;
        var inTemplatesFolder =
            path.includes("004 Meta/004 Temple") ||
            path.includes("/Templates/")         ||
            path.includes("\\Templates\\");
        if (inTemplatesFolder) return false;

        var fc          = this.app.metadataCache.getFileCache(file);
        var fm          = fc ? fc.frontmatter : null;
        var bannerValue = fm ? fm[this.settings.bannerProperty] : null;
        if (typeof bannerValue !== "string") return false;
        return bannerValue.includes("random") || bannerValue.includes("serial");
    }

    async processSpecialBanner(file, fm) {
        var bannerValue = fm ? fm[this.settings.bannerProperty] : null;
        if (typeof bannerValue !== "string") return false;

        var randomMatch = bannerValue.match(/^random\s*\[(.*?)\]$/s);
        if (randomMatch) {
            var rImages = this.parseImageArray(randomMatch[1]);
            if (rImages.length > 0) {
                var rSelected = rImages[Math.floor(Math.random() * rImages.length)];
                await this.updateBannerWithValue(file, rSelected);
                return true;
            }
        }

        var serialMatch = bannerValue.match(/^serial\s*\[(.*?)\]$/s);
        if (serialMatch) {
            var sImages = this.parseImageArray(serialMatch[1]);
            if (sImages.length > 0) {
                var sSelected = sImages[this.getNextSerialIndex(file, sImages)];
                await this.updateBannerWithValue(file, sSelected);
                return true;
            }
        }

        return false;
    }

    parseImageArray(str) {
        try {
            var matches = str.match(/"([^"]*)"/g);
            if (matches) return matches.map(function(m) { return m.slice(1, -1); });
            return str.split(",").map(function(s) {
                return s.trim().replace(/^["']|["']$/g, "");
            });
        } catch (e) {
            console.error("Error parsing image array:", e);
            return [];
        }
    }

    async updateBannerWithValue(file, value) {
        var self = this;
        await this.app.fileManager.processFrontMatter(file, function(fm) {
            fm[self.settings.bannerProperty] = value;
        });
        this.debouncedUpdate();
    }

    getNextSerialIndex(file, images) {
        var filePath = file.path;
        var current  = this.serialIndexes.get(filePath) || 0;
        var next     = (current + 1) % images.length;
        this.serialIndexes.set(filePath, next);
        if (!this.settings.serialCounters) this.settings.serialCounters = {};
        this.settings.serialCounters[filePath] = next;
        this.saveSettings();
        return current;
    }

    // ── Banner rendering ──────────────────────────────────────

    async renderBanner(contentEl, containers, fm, sourcePath) {
        var bannerUrl = fm ? fm[this.settings.bannerProperty] : null;

        if (!this.settings.enableBanner || !bannerUrl) {
            for (var ci = 0; ci < containers.length; ci++) {
                containers[ci].querySelectorAll(":scope > .banner-image")
                    .forEach(function(el) { el.remove(); });
            }
            contentEl.classList.remove("has-banner");
            return;
        }

        var self      = this;
        var bannerSrc = formatImageLink(bannerUrl);
        var bannerPos = fm[this.settings.bannerPositionProperty] || 50;
        var isVideo   = isVideoSrc(bannerSrc);

        // Track this URL as a banner so the global interceptor redirects it
        // for every component, even before it's actually been fetched.
        if (isExternalUrl(bannerSrc) && !this.cachedBannerUrls.has(bannerSrc)) {
            this.cachedBannerUrls.add(bannerSrc);
            this._scheduleCoverRules();
        }

        for (var i = 0; i < containers.length; i++) {
            var container = containers[i];
            var bannerEl  = container.querySelector(":scope > .banner-image");
            if (!bannerEl) {
                bannerEl = document.createElement("div");
                bannerEl.classList.add("banner-image");
                container.prepend(bannerEl);
            }

            var srcChanged = bannerEl.getAttribute("data-src") !== bannerSrc;
            var posChanged = bannerEl.getAttribute("data-pos") !== String(bannerPos);
            if (!srcChanged && !posChanged) continue;

            bannerEl.setAttribute("data-src", bannerSrc);
            bannerEl.setAttribute("data-pos", String(bannerPos));
            bannerEl.empty();

            // Videos: keep the banner fully transparent (but still laid out,
            // so nothing jumps) until the first real frame is ready. This
            // hides the browser's grey "loading" placeholder with the play
            // triangle. Images keep their previous behaviour.
            bannerEl.style.opacity = isVideo ? "0" : "";

            try {
                // Cache-first: if this banner is already cached, use that
                // copy directly instead of requesting it from the internet.
                var resolvedSrc = await self.resolveLink(bannerSrc, sourcePath, true);
                var mediaEl = isVideo
                    ? self._createVideoEl(resolvedSrc, bannerPos)
                    : self._createImageEl(resolvedSrc, bannerPos);

                // Capture bannerEl in closure for the error/load callbacks
                (function(bEl) {
                    mediaEl.onerror = function() {
                        console.warn("Failed to load banner: " + bannerSrc);
                        bEl.style.display = "none";
                    };
                    if (isVideo) {
                        var revealed = false;
                        var reveal = function() {
                            if (revealed) return;
                            revealed = true;
                            bEl.style.display = "";
                            bEl.style.opacity = "";
                        };
                        // Best signal: a frame has actually been presented.
                        if (typeof mediaEl.requestVideoFrameCallback === "function") {
                            mediaEl.requestVideoFrameCallback(reveal);
                        }
                        // Fallbacks (autoplay blocked, older engines): first
                        // frame decoded -> reveal after it has had a chance
                        // to paint.
                        mediaEl.addEventListener("playing", reveal, { once: true });
                        mediaEl.addEventListener("loadeddata", function() {
                            requestAnimationFrame(function() {
                                requestAnimationFrame(reveal);
                            });
                        }, { once: true });
                    } else {
                        mediaEl.onload = function() {
                            bEl.style.display = "";
                        };
                    }
                })(bannerEl);

                bannerEl.appendChild(mediaEl);
            } catch (error) {
                console.error("Error rendering banner:", error);
                bannerEl.remove();
            }
        }

        contentEl.classList.add("has-banner");
    }

    _createVideoEl(src, posPercent) {
        var v = document.createElement("video");
        v.src         = src;
        v.autoplay    = true;
        v.loop        = true;
        v.muted       = true;
        v.playsInline = true;
        v.preload     = "auto";   // start buffering immediately
        v.setAttribute("muted", "");
        v.style.objectPosition = "center " + posPercent + "%";
        return v;
    }

    _createImageEl(src, posPercent) {
        var img = document.createElement("img");
        img.src = src;
        img.style.objectPosition = "center " + posPercent + "%";
        return img;
    }

    // ── Icon rendering ────────────────────────────────────────
    //
    // DESIGN — floating icon-wrapper approach:
    //
    //   A .icon-wrapper div is prepended to each container
    //   (.cm-scroller and .markdown-preview-view). CSS positions it
    //   absolutely at the top of the note, above the content.
    //
    //   Skip guard: data-icon attribute on the wrapper.
    //     data-icon === iconValue  →  already up-to-date, skip.
    //     data-icon !== iconValue  →  re-render in place.
    //     wrapper absent          →  create then render.
    //
    //   Because Obsidian keeps both editor and preview DOM alive
    //   simultaneously (toggling CSS visibility only), both wrappers
    //   survive mode switches. No re-render happens on a switch.

    async renderIcon(contentEl, containers, fm, sourcePath) {
        var iconValue = fm ? (fm[this.settings.iconProperty] || null) : null;

        if (!this.settings.enableIcon || !iconValue) {
            for (var ci = 0; ci < containers.length; ci++) {
                containers[ci].querySelectorAll(":scope > .icon-wrapper")
                    .forEach(function(el) { el.remove(); });
            }
            return;
        }

        await this.renderStandardIcon(containers, iconValue, sourcePath);
    }

    async renderStandardIcon(containers, iconValue, sourcePath) {
        for (var i = 0; i < containers.length; i++) {
            var container = containers[i];

            // Skip if a concurrent render is already in progress for this container
            if (this.renderingContainers.has(container)) continue;

            var iconWrapper = container.querySelector(":scope > .icon-wrapper");

            if (!iconWrapper) {
                iconWrapper = document.createElement("div");
                iconWrapper.classList.add("icon-wrapper");
                var banner = container.querySelector(":scope > .banner-image");
                if (banner) banner.after(iconWrapper);
                else        container.prepend(iconWrapper);
            }

            // data-icon is the authoritative skip guard
            if (iconWrapper.getAttribute("data-icon") === iconValue) continue;

            iconWrapper.setAttribute("data-icon", iconValue);
            this.renderingContainers.add(container);
            try {
                await this._renderIconContent(iconWrapper, iconValue, sourcePath, true);
            } catch (err) {
                console.error("renderStandardIcon error:", err);
            } finally {
                this.renderingContainers.delete(container);
            }
        }
    }

    /**
     * Populate `container` with the visual for `iconValue`.
     * Handles Lucide IDs, emojis, external SVGs, and raster images.
     *
     * @param {HTMLElement} container   element to fill
     * @param {string}      iconValue   raw frontmatter value
     * @param {string}      sourcePath  used to resolve local wiki-links
     * @param {boolean}     isFloating  true → wraps content in .icon-image div
     */
    async _renderIconContent(container, iconValue, sourcePath, isFloating) {
        if (isFloating === undefined) isFloating = false;
        container.empty();

        var contentContainer = isFloating
            ? container.createDiv({ cls: "icon-image" })
            : container;

        // 1. Lucide built-in icon
        var lucideIcon = getIcon(iconValue);
        if (lucideIcon) {
            lucideIcon.classList.add("pp-svg-icon");
            var svg = lucideIcon.querySelector("svg");
            if (svg) {
                svg.setAttribute("stroke", "currentColor");
                svg.setAttribute("fill", "none");
                svg.style.removeProperty("stroke");
                svg.style.removeProperty("color");
            }
            contentContainer.appendChild(lucideIcon);
            return;
        }

        // 2. Emoji
        if (isEmoji(iconValue)) {
            contentContainer.createDiv({ cls: "pp-text-icon", text: iconValue });
            return;
        }

        var formattedSrc = formatImageLink(iconValue);
        if (!formattedSrc) {
            console.warn("Empty icon source:", iconValue);
            return;
        }

        var isExternal = isExternalUrl(iconValue);

        // 3. External SVG — inject inline for currentColor support
        if (isExternal && isExternalSvgUrl(formattedSrc)) {
            try {
                var svgText = await withTimeout(
                    this.fetchExternalSvgText(formattedSrc),
                    ICON_TIMEOUT_MS, "SVG load timeout"
                );
                if (svgText && this.injectInlineSvg(contentContainer, svgText)) {
                    return;
                }
            } catch (err) {
                //console.warn("SVG inline injection failed, falling back to img:", err);
            }
        }

        // 4. Raster / non-SVG image
        var colorPreference = isExternal
            ? await this.getIconColorPreference(iconValue)
            : null;

        var img = document.createElement("img");
        img.alt = "Icon";

        if (isExternal && colorPreference) {
            img.classList.add("icon-color-adjustable");
            img.setAttribute("data-color-pref", colorPreference);
        }

        var self = this;

        function appendFallback(target) {
            var fallback = getIcon("lucide-file");
            if (fallback) {
                fallback.classList.add("pp-svg-icon");
                target.appendChild(fallback);
            }
        }

        try {
            var imgSrc;
            if (formattedSrc.indexOf("data:") === 0) {
                imgSrc = formattedSrc;
            } else if (formattedSrc.indexOf("http") === 0) {
                imgSrc = await withTimeout(
                    self.resolveLink(formattedSrc, sourcePath),
                    ICON_TIMEOUT_MS, "Image load timeout"
                );
            } else {
                imgSrc = await self.resolveLink(formattedSrc, sourcePath);
            }

            img.src = imgSrc;

            img.onerror = function() {
                console.warn("Failed to load icon: " + formattedSrc);
                img.remove();
                appendFallback(contentContainer);
            };

            img.onload = function() {
                contentContainer.appendChild(img);
                if (isExternal && colorPreference) {
                    applyColorFilter(img, colorPreference);
                }
            };

        } catch (error) {
            console.error("Error resolving icon:", error);
            appendFallback(contentContainer);
        }
    }

    /**
     * Update an already-mounted icon container in-place.
     * Detects from the container's class whether isFloating applies.
     */
    async updateIconContent(container, iconValue, sourcePath) {
        container.setAttribute("data-icon", iconValue);
        var isFloating = container.classList.contains("icon-wrapper");
        await this._renderIconContent(container, iconValue, sourcePath, isFloating);
    }

    async appendIconContent(container, iconValue, sourcePath, isFloating) {
        if (!container || !iconValue) return;
        if (isFloating === undefined) isFloating = false;
        try {
            await this._renderIconContent(container, iconValue, sourcePath, isFloating);
        } catch (err) {
            console.error("appendIconContent error:", err);
        }
    }

    // ── View orchestration ────────────────────────────────────

    async processView(view) {
        var file = view.file;
        if (!file) return;

        try {
            this.cleanupDuplicates(file);

            var fc         = this.app.metadataCache.getFileCache(file);
            var fm         = fc ? fc.frontmatter : null;
            var contentEl  = view.contentEl;
            var scroller   = contentEl.querySelector(
                ".markdown-source-view > .cm-editor > .cm-scroller");
            var preview    = contentEl.querySelector(
                ".markdown-reading-view > .markdown-preview-view");
            var containers = [scroller, preview].filter(Boolean);

            // Remove any icon/banner that leaked out of embedded notes
            contentEl.querySelectorAll(
                ".markdown-embed .banner-image, .markdown-embed .icon-wrapper"
            ).forEach(function(el) { el.remove(); });

            // Banner: safe to call every time — skips internally if unchanged
            await this.renderBanner(contentEl, containers, fm, file.path);

            // Icon: skips each container whose data-icon already matches
            await this.renderIcon(contentEl, containers, fm, file.path);

            this.updateInlineTitleClasses();

        } catch (err) {
            console.error("processView error:", err);
        }
    }

    updateAllViews() {
        var self = this;
        this.app.workspace.getLeavesOfType("markdown").forEach(function(leaf) {
            if (leaf.view instanceof MarkdownView) self.processView(leaf.view);
        });
        this.updateTabIcons();
        if (this.settings.showFileExplorerIcons) this.updateFileExplorer();
        this.updateIconColorInversion();
        this.updateInlineTitleClasses();
    }

    // ── Tab icons ─────────────────────────────────────────────

    /**
     * Patch leaf.view.getIcon() so Obsidian's own UI (right-sidebar file icon,
     * navigate-back/forward history list) returns the user's custom icon
     * instead of the default "lucide-file".
     *
     * Obsidian calls leaf.view.getIcon() — not tabHeaderEl DOM queries — when
     * it builds the sidebar leaf icon and the navigation history entries.
     * DOM-only patching cannot reach those surfaces; this is the correct fix.
     *
     * Strategy per icon type:
     *   • Lucide ID  → return it directly; setIcon() already knows it.
     *   • Emoji      → register a custom SVG icon via addIcon() that wraps the
     *                  emoji in a <text> element, then return that ID.
     *   • Image URL / wiki-link → register a custom SVG icon via addIcon()
     *                  that embeds the resolved URL in an <image> element,
     *                  then return that ID.
     *
     * Registered IDs are cached in this._ppIconRegistry (Map: iconValue → id)
     * so we never call addIcon() twice for the same value.
     *
     * The original getIcon is saved as _pp_origGetIcon so we can restore it
     * cleanly on plugin unload.
     *
     * @param {WorkspaceLeaf} leaf
     * @param {string|null}   iconValue  custom icon value, or null to restore default
     * @param {string}        [sourcePath] vault path used to resolve wiki-link icons
     */
    _patchLeafGetIcon(leaf, iconValue, sourcePath) {
        if (!leaf || !leaf.view) return;
        var view = leaf.view;
        var self = this;

        // Save the original method once
        var hadOrig = !!view._pp_origGetIcon;
        if (!hadOrig) {
            view._pp_origGetIcon = view.getIcon.bind(view);
        }

        // Invalidate any async icon load still in flight for an older file
        var token = view._pp_patchToken = (view._pp_patchToken || 0) + 1;

        if (!iconValue) {
            var wasPatched = hadOrig && view.getIcon !== view._pp_origGetIcon;
            view.getIcon = view._pp_origGetIcon;
            // Obsidian already drew the previous (custom) icon into the native
            // header. Re-render it with the original getIcon so nothing stale
            // is left behind (or copied by the mirror).
            if (wasPatched && typeof leaf.updateHeader === "function") {
                try { leaf.updateHeader(); } catch (e) {}
            }
            return;
        }

        // ── 1. Lucide built-in ────────────────────────────────────────────
        if (getIcon(iconValue)) {
            view.getIcon = function() { return iconValue; };
            return;
        }

        // ── 2. Emoji ──────────────────────────────────────────────────────
        if (isEmoji(iconValue)) {
            if (!this._ppIconRegistry) this._ppIconRegistry = new Map();
            var existingEmoji = this._ppIconRegistry.get(iconValue);
            if (existingEmoji) {
                view.getIcon = function() { return existingEmoji; };
                return;
            }
            var emojiId = "pp-custom-" + Math.random().toString(36).slice(2, 9);
            addIcon(emojiId,
                '<text x="50" y="80" text-anchor="middle" ' +
                'font-size="80" font-family="inherit">' + iconValue + '</text>');
            this._ppIconRegistry.set(iconValue, emojiId);
            view.getIcon = function() { return emojiId; };
            return;
        }

        // ── 3. Image (external URL or local vault file) ───────────────────
        // addIcon() accepts only the INNER content of an SVG whose implicit
        // viewBox is "0 0 100 100".  The strategy differs by file type:
        //
        //  SVG  → extract the inner XML from the raw SVG text and pass it
        //         directly to addIcon().  We CANNOT use <image href="…svg">
        //         because browsers block SVG-referencing-SVG for security.
        //
        //  PNG/raster → resolve to a data: URL (base64) or vault resource
        //         path and embed via <image href="…">.  Raster data-URLs
        //         work fine inside addIcon's SVG wrapper.

        if (!this._ppIconRegistry) this._ppIconRegistry = new Map();
        var cached = this._ppIconRegistry.get(iconValue);
        if (cached) {
            view.getIcon = function() { return cached; };
            return;
        }

        var formattedSrc = formatImageLink(iconValue);
        var sp = sourcePath ||
            (leaf.view && leaf.view.file ? leaf.view.file.path : "");
        var isExternal = isExternalUrl(formattedSrc);
        var isSvg      = isExternalSvgUrl(formattedSrc) ||
                         formattedSrc.toLowerCase().endsWith(".svg");
        var iconId = "pp-custom-" + Math.random().toString(36).slice(2, 9);

        // Helper: apply a registered id to the view
        function applyId(id) {
            self._ppIconRegistry.set(iconValue, id);
            if (view._pp_patchToken !== token) return;   // file changed meanwhile
            view.getIcon = function() { return id; };
        }

        // Helper: extract usable inner SVG content from raw SVG text.
        // addIcon() wraps content in <svg viewBox="0 0 100 100"> so we only
        // need to scale it.  We strip the outer <svg> tag and return the inner
        // XML, replacing width/height with 100% so it fills the viewBox.
        function svgTextToInnerContent(svgText) {
            if (!svgText) return null;
            // Extract everything between the first <svg …> and </svg>
            var match = svgText.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
            if (!match) return null;
            var inner = match[1].trim();
            if (!inner) return null;
            // Wrap in a <g> that scales the original artwork to 0 0 100 100.
            // We read the original viewBox if present so we can preserve aspect.
            var vbMatch = svgText.match(/viewBox=["']([^"']+)["']/i);
            if (vbMatch) {
                // Use a nested <svg> to honour the original viewBox while
                // letting addIcon's outer viewBox stay at 0 0 100 100.
                return '<svg viewBox="' + vbMatch[1] +
                       '" width="100" height="100" xmlns="http://www.w3.org/2000/svg">' +
                       inner + '</svg>';
            }
            return '<g transform="scale(1)">' + inner + '</g>';
        }

        if (isSvg) {
            // --- SVG path ---
            var svgPromise = isExternal
                ? self.fetchExternalSvgText(formattedSrc)
                : (function() {
                    // Local vault SVG: find the TFile and read it
                    var tfile = self.app.metadataCache.getFirstLinkpathDest(
                        formattedSrc, sp);
                    if (!tfile) return Promise.resolve(null);
                    return self.app.vault.read(tfile);
                })();

            svgPromise.then(function(svgText) {
                var inner = svgTextToInnerContent(svgText);
                if (!inner) {
                    console.warn("StyleshVault: could not extract SVG content for leaf icon:", formattedSrc);
                    return;
                }
                addIcon(iconId, inner);
                applyId(iconId);
            }).catch(function(err) {
                console.warn("StyleshVault: SVG load failed for leaf icon:", err);
            });

        } else {
            // --- Raster (PNG, WEBP, JPG, …) path ---
            // resolveLink returns either a base64 data: URL (external, cached)
            // or a vault resource path (local file).  Both work as <image href>.
            self.resolveLink(formattedSrc, sp).then(function(resolvedSrc) {
                if (!resolvedSrc) return;
                addIcon(iconId,
                    '<image href="' + resolvedSrc + '" ' +
                    'x="0" y="0" width="100" height="100" ' +
                    'preserveAspectRatio="xMidYMid meet" />');
                applyId(iconId);
            }).catch(function(err) {
                console.warn("StyleshVault: raster icon load failed for leaf icon:", err);
            });
        }
    }

    updateTabIcons() {
        if (!this.settings.enableIcon && !this.settings.showFileExplorerIcons) return;
        var self = this;
        this._pruneMirrors();

        // Every leaf type: markdown, pdf, image, audio, video, bases,
        // excalidraw, canvas, ... Anything whose view state points at a file.
        this.app.workspace.iterateAllLeaves(function(leaf) {
            if (!leaf.tabHeaderEl) return;

            // Deferred (not yet loaded) leaves: only force-load them when
            // they actually have a custom icon to show.
            if (leaf.isDeferred) {
                var p = self._isFileLeaf(leaf) ? self._leafFilePath(leaf) : null;
                if (p && self._getIconValueForPath(p)) {
                    leaf.loadIfDeferred().then(function() {
                        self._applyTabIcon(leaf);
                    }).catch(function(err) {
                        console.error("StyleshVault: error loading deferred leaf for icon patch:", err);
                    });
                    return;
                }
                // No custom icon: no need to load the tab. Its tab header
                // already holds the native icon, so mirror it right now.
                // (Once the tab loads, the observer follows any change.)
                if (self.settings.mirrorNativeIcons && !self._isSidebarLeaf(leaf)) {
                    self._mirrorLeafIcons(leaf);
                }
                return;
            }

            self._applyTabIcon(leaf);
        });
    }

    /** True when the leaf lives in the left or right sidebar dock. */
    _isSidebarLeaf(leaf) {
        try {
            var root = leaf.getRoot();
            var ws   = this.app.workspace;
            return root === ws.leftSplit || root === ws.rightSplit;
        } catch (e) { return false; }
    }

    /**
     * True only for leaves that ARE a file. Decided by behaviour, not by a
     * list of view types, so notes, pdf, images, audio, video, canvas, bases,
     * excalidraw and any add-on view that extends FileView (or exposes a
     * TFile as view.file) are all recognised automatically.
     * Sidebar panels (Backlinks, Outline, Properties, ...) follow the active
     * note but are not that file's tab, so they are excluded.
     */
    _isFileLeaf(leaf) {
        try {
            var sidebar = this._isSidebarLeaf(leaf);
            var view = leaf.view;
            // Deferred (not yet loaded) leaf: only its serialised state exists.
            if (leaf.isDeferred || !view || typeof view.getViewType !== "function") {
                var st = leaf.getViewState();
                if (!(st && st.state && typeof st.state.file === "string")) return false;
                return !sidebar || this._viewTypeOpensFile(st.type, st.state.file);
            }
            // Follower panels (Backlinks, Outline, Properties, ...) declare
            // navigation = false.
            if (view.navigation === false) return false;
            var isFile = (typeof FileView === "function" && view instanceof FileView) ||
                         view.file instanceof TFile;
            if (!isFile) return false;
            if (!sidebar) return true;
            // In a sidebar, a leaf is a file only if its view is the one that
            // opens that file's type (a note shown there), not a panel that
            // merely follows the active note.
            return this._viewTypeOpensFile(view.getViewType(), this._leafFilePath(leaf));
        } catch (e) { return false; }
    }

    /** True if `type` is the view Obsidian registered for the path's extension. */
    _viewTypeOpensFile(type, path) {
        try {
            if (!type || !path) return false;
            var ext = String(path).split(".").pop().toLowerCase();
            var reg = this.app.viewRegistry;
            var t = reg && (reg.getTypeByExtension
                ? reg.getTypeByExtension(ext)
                : (reg.typeByExtension || {})[ext]);
            return t ? t === type : true;
        } catch (e) { return true; }
    }

    /** Vault path of the file a leaf shows, or null (works for any view type). */
    _leafFilePath(leaf) {
        try {
            var file = leaf.view ? leaf.view.file : null;
            if (file && file.path) return file.path;
            var st = leaf.getViewState();
            var f = st && st.state ? st.state.file : null;
            return typeof f === "string" ? f : null;
        } catch (e) { return null; }
    }

    /**
     * Icon value for a vault path.
     *  - Markdown files: the frontmatter icon property.
     *  - Everything else (pdf, mp4, mp3, jpeg, .base ...): settings.fileIcons,
     *    because these files have no frontmatter to write to.
     * A fileIcons entry also acts as a fallback for markdown-extension files
     * shown by other plugins' views.
     */
    _getIconValueForPath(path) {
        var tfile = this.app.vault.getAbstractFileByPath(path);
        if (!(tfile instanceof TFile)) return null;
        if (tfile.extension === "md") {
            var fc = this.app.metadataCache.getFileCache(tfile);
            var fm = fc ? fc.frontmatter : null;
            var v  = fm ? fm[this.settings.iconProperty] : null;
            if (v) return v;
        }
        return (this.settings.fileIcons && this.settings.fileIcons[path]) || null;
    }

    /**
     * Resolve and apply the custom icon (getIcon patch + tab/header DOM) for
     * a single, already-loaded (non-deferred) leaf. Split out of
     * updateTabIcons() so the deferred-leaf branch above can call it again
     * once loadIfDeferred() resolves, after Obsidian's own swap/render.
     */
    _applyTabIcon(leaf) {
        var self = this;
        var tabEl = leaf.tabHeaderEl;
        if (!tabEl) return;

        // Panels that only follow a file: undo any earlier replacement
        // (restores the original getIcon + tab/header DOM) and stop.
        if (!self._isFileLeaf(leaf)) {
            var pPath = self._leafFilePath(leaf);
            self._patchLeafGetIcon(leaf, null, pPath);
            // Any other tab outside the sidebars (video/audio/graph/add-on
            // views that are not recognised as files) is still mirrored.
            if (self.settings.mirrorNativeIcons && !self._isSidebarLeaf(leaf)) {
                self._mirrorLeafIcons(leaf);
                return;
            }
            self._unmirrorLeaf(leaf);
            self._updateViewHeaderIcon(leaf, null, pPath);
            if (tabEl.closest(".mod-stacked")) {
                self._updateStackedTabIcon(tabEl, null, pPath, leaf);
            } else {
                self._updateFlatTabIcon(tabEl, null, pPath);
            }
            return;
        }

        // leaf.view.file can still be null for a leaf whose view just swapped
        // in but hasn't finished loading the file yet. Fall back to the path
        // stored in the serialised view state, which is always present.
        var filePath = self._leafFilePath(leaf);
        if (!filePath) return;

        var iconValue = self._getIconValueForPath(filePath);

        // ── API-level patch: fixes right sidebar & nav-history icons ──
        self._patchLeafGetIcon(leaf, iconValue, filePath);

        // When there is no custom icon and mirroring is on, the mirror owns the
        // DOM: skip the "restore default" helpers so nothing flickers.
        var willMirror = !iconValue && self.settings.mirrorNativeIcons &&
                         !self._isSidebarLeaf(leaf);

        // ── DOM patch: .view-header-icon (the icon in the bar above the note) ──
        if (!willMirror) self._updateViewHeaderIcon(leaf, iconValue, filePath);

        if (tabEl.closest(".mod-stacked")) {
            self._updateStackedTabIcon(tabEl, iconValue, filePath, leaf);
        } else if (!willMirror) {
            self._updateFlatTabIcon(tabEl, iconValue, filePath);
        }

        // ── No custom icon: take the NATIVE icon's appearance and draw it
        // ourselves. Nothing is hardcoded per file type: whatever Obsidian
        // (or any add-on) renders for this leaf right now is what we copy,
        // and we keep following it when it changes.
        if (willMirror) {
            self._mirrorLeafIcons(leaf);
        } else if (!iconValue) {
            self._unmirrorLeaf(leaf);
        } else {
            self._unmirrorLeaf(leaf, true);
        }
    }

    // ── Native icon mirroring ─────────────────────────────────
    //
    // The original icon element is hidden; a plugin-owned element
    // (.pp-tab-icon / .pp-header-icon, data-pp-mirror="1") shows a live copy
    // of it. A MutationObserver on the original re-copies it whenever
    // Obsidian or an add-on swaps it (Bases view switch, Canvas/Excalidraw
    // state, file type change, rename to another extension, ...).

    _mirrorRegistry() {
        if (!this._mirrors) this._mirrors = new Map();   // srcEl -> { obs, dst }
        return this._mirrors;
    }

    /** Signature of a native icon, ignoring the inline style we set ourselves. */
    _nativeIconSignature(nodes) {
        return nodes.map(function(n) {
            if (n.nodeType !== 1) return n.textContent || "";
            var c = n.cloneNode(true);
            c.removeAttribute("style");
            return c.outerHTML;
        }).join("");
    }

    /**
     * Mirror one native icon.
     * @param {Element}  hostEl    element that owns the native icon
     * @param {Function} getNodes  returns the native icon nodes right now
     * @param {Element}  dstEl     plugin-owned element that displays the copy
     * @param {Function} hideNative hides the native nodes
     * @param {Function} fallback  returns an icon id when the DOM has no icon yet
     */
    _mirrorInto(hostEl, getNodes, dstEl, hideNative, fallback, watchEl) {
        var self = this;
        var registry = this._mirrorRegistry();

        function sync() {
            var nodes = getNodes();
            if (!nodes.length) {
                // The native tab shows no icon (e.g. an empty "New tab"):
                // show none either.
                if (dstEl.getAttribute("data-pp-sig") !== "") {
                    dstEl.setAttribute("data-pp-sig", "");
                    dstEl.empty();
                    self._scheduleExplorerRefresh();
                }
                dstEl.style.display = "none";
                return;
            }
            dstEl.style.display = "";
            hideNative(nodes);
            var sig = self._nativeIconSignature(nodes);
            if (dstEl.getAttribute("data-pp-sig") === sig) return;
            var firstSync = !dstEl.hasAttribute("data-pp-sig");
            dstEl.setAttribute("data-pp-sig", sig);
            if (!firstSync) self._scheduleExplorerRefresh();
            dstEl.empty();
            nodes.forEach(function(n) {
                var clone = n.cloneNode(true);
                if (clone.nodeType === 1) {
                    clone.style.display = "";
                    if (clone.tagName && clone.tagName.toLowerCase() === "svg")
                        clone.classList.add("pp-svg-icon");
                }
                dstEl.appendChild(clone);
            });
        }

        var prev = registry.get(hostEl);
        if (prev && prev.dst === dstEl) { sync(); return; }
        if (prev) prev.obs.disconnect();

        var obs = new MutationObserver(function(muts) {
            for (var i = 0; i < muts.length; i++) {
                var m = muts[i];
                if (m.type === "attributes" && m.attributeName === "data-pp-mirrored") continue;
                if (!dstEl.contains(m.target)) { sync(); return; }
            }
        });
        obs.observe(hostEl, { childList: true, subtree: true, attributes: true });
        // The tab's own type/state (e.g. data-type="empty") can change which
        // CSS hides the native icon.
        if (watchEl) obs.observe(watchEl, {
            attributes: true, attributeFilter: ["data-type", "class"] });
        registry.set(hostEl, { obs: obs, dst: dstEl });
        sync();
    }

    /**
     * Hide originals with a stylesheet rule keyed on an attribute, not with
     * inline styles on a specific element. Obsidian (or an add-on's view) may
     * re-create the native icon element at any time; a rule still applies to
     * the new element, so the original can never reappear next to our copy.
     */
    _ensureMirrorStyle(doc) {
        doc = doc || document;
        if (doc.getElementById("pp-mirror-style")) return;
        var st = doc.createElement("style");
        st.id = "pp-mirror-style";
        st.textContent =
            ".workspace-tab-header[data-pp-mirrored] .workspace-tab-header-inner-icon" +
            "{display:none !important;}" +
            ".view-header-icon[data-pp-mirrored] > :not(.pp-header-icon)" +
            "{display:none !important;}";
        doc.head.appendChild(st);
    }

    _leafHeaderIconEl(leaf) {
        var containerEl = leaf.containerEl || (leaf.view && leaf.view.containerEl);
        var leafEl = containerEl && containerEl.closest(".workspace-leaf");
        return leafEl ? leafEl.querySelector(
            ".workspace-leaf-content .view-header .view-header-icon") : null;
    }

    /**
     * True when at least one native icon element is really displayed.
     * Obsidian/themes can keep an icon in the DOM but hide it with CSS (an
     * empty "New tab" is the classic case); copying such an icon would make
     * it appear. The plugin's own hiding rule is lifted for the check.
     */
    _nativeIconShown(markEl, els) {
        if (!els.length) return false;
        // The older custom-icon code hides the native icon with an inline
        // display:none and never undoes it. While mirrored, the stylesheet
        // rule does the hiding, so a leftover inline value must not make the
        // icon look "naturally hidden".
        els.forEach(function(el) {
            if (el.nodeType === 1 && el.style && el.style.display === "none") el.style.display = "";
        });
        var had = markEl.hasAttribute("data-pp-mirrored");
        if (had) markEl.removeAttribute("data-pp-mirrored");
        var shown = false;
        try {
            var win = markEl.ownerDocument.defaultView || window;
            shown = els.some(function(el) {
                if (el.nodeType !== 1) return false;
                var cs = win.getComputedStyle(el);
                return cs.display !== "none" && cs.visibility !== "hidden" &&
                       parseFloat(cs.opacity) !== 0;
            });
        } catch (e) { shown = true; }
        if (had) markEl.setAttribute("data-pp-mirrored", "1");
        return shown;
    }

    // Stacked tabs: Obsidian orders the native icon with CSS (close button
    // first, then icon, then title). Our replacement element must sit in the
    // native icon's slot, not just before the title, or the icon/X swap.
    _placeInNativeSlot(inner, el) {
        var native = inner.querySelector(".workspace-tab-header-inner-icon");
        if (!native || !el) return;
        if (native.nextSibling !== el && native.parentNode === inner) {
            inner.insertBefore(el, native.nextSibling);
        }
        try {
            var win = inner.ownerDocument.defaultView || window;
            var ord = win.getComputedStyle(native).order;
            if (ord !== undefined && ord !== "") el.style.order = ord;
        } catch (e) {}
    }

    // Flat tabs: icon goes right before the title with no CSS order override
    // (left over from stacked mode, it would push the icon behind the X).
    _placeInFlatSlot(inner, el) {
        if (!el) return;
        el.style.order = "";
        var titleEl = inner.querySelector(".workspace-tab-header-inner-title");
        if (titleEl && el.nextSibling !== titleEl) inner.insertBefore(el, titleEl);
    }

    _mirrorLeafIcons(leaf) {
        var self  = this;
        var tabEl = leaf.tabHeaderEl;
        if (!tabEl) return;
        this._ensureMirrorStyle(tabEl.ownerDocument);

        // Icon id as a last resort, when the DOM has no icon to copy yet.
        var origId = function() {
            var v = leaf.view;
            if (!v) return null;
            var fn = v._pp_origGetIcon || v.getIcon;
            var id = typeof fn === "function" ? fn.call(v) : null;
            return id || v.icon || null;
        };

        // Tab header icon (flat and stacked tabs). The host is the whole
        // header-inner so a re-created icon element is still noticed.
        var inner = tabEl.querySelector(".workspace-tab-header-inner");
        if (inner && inner.querySelector(".workspace-tab-header-inner-icon")) {
            var mirror = inner.querySelector(".pp-tab-icon");
            if (!mirror) {
                mirror = document.createElement("div");
                mirror.classList.add("pp-tab-icon");
                var titleEl = inner.querySelector(".workspace-tab-header-inner-title");
                if (titleEl) inner.insertBefore(mirror, titleEl);
                else inner.appendChild(mirror);
            }
            if (tabEl.closest(".mod-stacked")) self._placeInNativeSlot(inner, mirror);
            else self._placeInFlatSlot(inner, mirror);
            if (mirror.hasAttribute("data-icon")) {
                mirror.removeAttribute("data-icon");
                mirror.removeAttribute("data-pp-sig");
            }
            mirror.setAttribute("data-pp-mirror", "1");
            tabEl.setAttribute("data-pp-mirrored", "1");
            this._mirrorInto(
                inner,
                function() {
                    var nativeEl = inner.querySelector(".workspace-tab-header-inner-icon");
                    if (!nativeEl || !self._nativeIconShown(tabEl, [nativeEl])) return [];
                    return Array.prototype.slice.call(nativeEl.childNodes);
                },
                mirror,
                function() {},
                origId,
                tabEl
            );
        }

        // View-header icon (bar above the content)
        var headerIcon = this._leafHeaderIconEl(leaf);
        if (headerIcon) {
            var hMirror = headerIcon.querySelector(".pp-header-icon");
            if (!hMirror) {
                hMirror = document.createElement("div");
                hMirror.classList.add("pp-header-icon");
                headerIcon.appendChild(hMirror);
            }
            if (hMirror.hasAttribute("data-icon")) {
                hMirror.removeAttribute("data-icon");
                hMirror.removeAttribute("data-pp-sig");
            }
            hMirror.setAttribute("data-pp-mirror", "1");
            headerIcon.setAttribute("data-pp-mirrored", "1");
            this._mirrorInto(
                headerIcon,
                function() {
                    var kids = Array.prototype.filter.call(headerIcon.children, function(c) {
                        return !c.classList.contains("pp-header-icon");
                    });
                    return self._nativeIconShown(headerIcon, kids) ? kids : [];
                },
                hMirror,
                function() {},
                origId
            );
        }
    }

    /**
     * Stop mirroring a leaf: disconnect observers, remove mirror elements
     * and show the native icon again. With keepElements=true only the
     * observers and the mirror marker go (a custom icon takes the element over).
     */
    _unmirrorLeaf(leaf, keepElements) {
        var registry = this._mirrorRegistry();
        var tabEl = leaf.tabHeaderEl;
        var inner = tabEl && tabEl.querySelector(".workspace-tab-header-inner");
        var headerIcon = this._leafHeaderIconEl(leaf);

        [inner, headerIcon].forEach(function(host) {
            var entry = host && registry.get(host);
            if (entry) { entry.obs.disconnect(); registry.delete(host); }
        });

        [tabEl, headerIcon].forEach(function(host) {
            if (!host) return;
            host.removeAttribute("data-pp-mirrored");
            host.querySelectorAll("[data-pp-mirror]").forEach(function(el) {
                if (keepElements) {
                    el.removeAttribute("data-pp-mirror");
                    el.removeAttribute("data-pp-sig");
                    // The mirror hides an empty tab's element inline; a custom
                    // icon taking it over must be visible again.
                    el.style.display = "";
                } else {
                    el.remove();
                }
            });
        });
    }

    /** Disconnect observers whose native icon left the DOM (closed tabs). */
    _pruneMirrors() {
        if (!this._mirrors) return;
        var registry = this._mirrors;
        registry.forEach(function(entry, host) {
            if (!host.isConnected) { entry.obs.disconnect(); registry.delete(host); }
        });
    }

    /**
     * Update the .view-header-icon element — the icon Obsidian renders in the
     * bar directly above the note content (and in the right-sidebar leaf header
     * on desktop / the title bar on mobile).
     *
     * Structure (confirmed from console log):
     *   .workspace-leaf
     *     .workspace-leaf-content
     *       .view-header
     *         .view-header-title-container
     *           .view-header-icon   ← target
     *           .view-header-title
     *
     * Strategy: same as _updateFlatTabIcon.
     *   - iconValue present → hide Obsidian's default SVG inside .view-header-icon,
     *     inject a .pp-header-icon child with our content.
     *   - iconValue absent  → remove .pp-header-icon, restore default display.
     */
    _updateViewHeaderIcon(leaf, iconValue, filePath) {
        var containerEl = leaf.containerEl || (leaf.view && leaf.view.containerEl);
        if (!containerEl) return;

        var leafEl      = containerEl.closest(".workspace-leaf");
        if (!leafEl) return;

        var headerIcon  = leafEl.querySelector(
            ".workspace-leaf-content .view-header .view-header-icon");
        if (!headerIcon) return;

        var defaultSvg  = headerIcon.querySelector("svg");
        var customEl    = headerIcon.querySelector(".pp-header-icon");

        if (iconValue) {
            // Hide Obsidian's default SVG
            if (defaultSvg) defaultSvg.style.display = "none";

            if (!customEl) {
                customEl = document.createElement("div");
                customEl.classList.add("pp-header-icon");
                headerIcon.appendChild(customEl);
            }

            if (customEl.getAttribute("data-icon") !== iconValue) {
                customEl.setAttribute("data-icon", iconValue);
                this.appendIconContent(customEl, iconValue, filePath);
            }
        } else {
            if (customEl)   customEl.remove();
            if (defaultSvg) defaultSvg.style.display = "";
        }
    }

    _updateStackedTabIcon(tabEl, iconValue, filePath, leaf) {
        var iconContainer =
            tabEl.querySelector(".workspace-tab-header-inner-icon");
        if (!iconContainer) return;

        // Remove leftovers from flat mode / mirror mode so only one icon shows
        // (custom icon draws inside the native container in stacked tabs).
        tabEl.querySelectorAll(".pp-tab-icon").forEach(function(el) {
            if (iconValue || !el.hasAttribute("data-pp-mirror")) el.remove();
        });
        if (iconContainer.style.display === "none" &&
            !tabEl.hasAttribute("data-pp-mirrored")) {
            iconContainer.style.display = "";
        }

        if (iconValue) {
            if (tabEl.getAttribute("data-pp-icon") !== iconValue) {
                tabEl.setAttribute("data-pp-icon", iconValue);
                this.appendIconContent(iconContainer, iconValue, filePath);
            }
        } else if (tabEl.hasAttribute("data-pp-icon")) {
            tabEl.removeAttribute("data-pp-icon");
            var _id = "lucide-file";
            try { if (leaf && leaf.view && leaf.view.getIcon) _id = leaf.view.getIcon() || _id; } catch (e) {}
            setIcon(iconContainer, _id);
        }
    }

    _updateFlatTabIcon(tabEl, iconValue, filePath) {
        var container = tabEl.querySelector(".workspace-tab-header-inner");
        if (!container) return;

        var defaultIcon  = container.querySelector(".workspace-tab-header-inner-icon");
        var customIconEl = container.querySelector(".pp-tab-icon");

        // Coming back from stacked mode: the native container still holds the
        // custom icon drawn there. Reset it to the native icon.
        if (tabEl.hasAttribute("data-pp-icon") && defaultIcon) {
            tabEl.removeAttribute("data-pp-icon");
            var _fid = "lucide-file";
            try {
                var _lf = this.app.workspace.getLeavesOfType("markdown")
                    .concat(this.app.workspace.getLeavesOfType("image"))
                    .find(function(l) { return l.tabHeaderEl === tabEl; });
                if (_lf && _lf.view) {
                    var _fn = _lf.view._pp_origGetIcon || _lf.view.getIcon;
                    if (typeof _fn === "function") _fid = _fn.call(_lf.view) || _fid;
                }
            } catch (e) {}
            setIcon(defaultIcon, _fid);
        }
        if (customIconEl) this._placeInFlatSlot(container, customIconEl);

        if (iconValue) {
            if (defaultIcon) defaultIcon.style.display = "none";

            if (!customIconEl) {
                customIconEl = document.createElement("div");
                customIconEl.classList.add("pp-tab-icon");
                var titleEl = container.querySelector(
                    ".workspace-tab-header-inner-title");
                if (titleEl) container.insertBefore(customIconEl, titleEl);
                else         container.appendChild(customIconEl);
            }

            if (customIconEl.getAttribute("data-icon") !== iconValue) {
                customIconEl.setAttribute("data-icon", iconValue);
                this.appendIconContent(customIconEl, iconValue, filePath);
            }
        } else {
            if (customIconEl) customIconEl.remove();
            if (defaultIcon)  defaultIcon.style.display = "";
        }
    }

    // ── File explorer icons ───────────────────────────────────

    updateFileExplorer() {
        if (!this.settings.showFileExplorerIcons) return;
        var self = this;
        var openIcons = this.settings.mirrorNativeIcons
            ? this._collectOpenFileIcons() : null;
        this._resetTypeIconCacheIfRegistryChanged();

        this.app.workspace.getLeavesOfType("file-explorer").forEach(function(leaf) {
            leaf.view.containerEl.querySelectorAll(
                ".tree-item-self[data-path]"
            ).forEach(function(item) {
                var path      = item.getAttribute("data-path");
                var file      = self.app.vault.getAbstractFileByPath(path);
                var iconValue = null;
                var isFolder  = false;
                var nativeSvg = null;

                if (file instanceof TFile) {
                    iconValue = self._getIconValueForPath(file.path);
                    if (!iconValue && openIcons) {
                        nativeSvg = self._nativeFileIcon(file, openIcons);
                    }
                } else if (file instanceof TFolder) {
                    iconValue = self.settings.folderIcons[file.path] || "lucide-folder";
                    isFolder  = true;
                }

                self.renderFileExplorerIcon(item, iconValue, path, isFolder, nativeSvg);
            });
        });
    }

    renderFileExplorerIcon(itemEl, iconValue, sourcePath, isFolder, nativeSvg) {
        var iconEl = itemEl.querySelector(".pp-file-icon");

        if (!iconValue && !isFolder && !nativeSvg) {
            if (iconEl) iconEl.remove();
            return;
        }
        if (isFolder && !iconValue) iconValue = "lucide-folder";

        if (!iconEl) {
            iconEl = document.createElement("div");
            iconEl.classList.add("pp-file-icon");
            if (isFolder) iconEl.classList.add("pp-folder-icon");
            var inner = itemEl.querySelector(".tree-item-inner");
            if (inner) itemEl.insertBefore(iconEl, inner);
            else       itemEl.appendChild(iconEl);
        }

        // No custom icon: show the icon Obsidian itself uses for this file
        if (!iconValue && nativeSvg) {
            var key = "native:" + this._nativeIconSignature([nativeSvg]);
            if (iconEl.getAttribute("data-icon") !== key) {
                iconEl.setAttribute("data-icon", key);
                iconEl.empty();
                var clone = nativeSvg.cloneNode(true);
                clone.style.display = "";
                clone.classList.add("pp-svg-icon");
                iconEl.appendChild(clone);
            }
            return;
        }

        if (iconEl.getAttribute("data-icon") !== iconValue) {
            iconEl.setAttribute("data-icon", iconValue || "");
            this.appendIconContent(iconEl, iconValue, sourcePath);
        }
    }

    // ── Native file icons for the explorer ────────────────────
    //
    // Obsidian draws no icons in the file explorer, so the "original" icon of
    // a file is the one its tab would show. It is learned by behaviour:
    //   1. file open in a tab -> copy that tab's live native icon (this keeps
    //      dynamic icons such as Bases/Canvas in sync);
    //   2. otherwise ask the view Obsidian itself registered for the file's
    //      extension what icon it uses (cached per extension, nothing hardcoded).

    _scheduleExplorerRefresh() {
        if (!this._explorerRefresh) {
            var self = this;
            this._explorerRefresh = debounce(function() {
                if (self.settings.showFileExplorerIcons) self.updateFileExplorer();
            }, 200, true);
        }
        this._explorerRefresh();
    }

    /** Map: vault path -> native <svg> of its open tab. */
    _collectOpenFileIcons() {
        var self = this, map = new Map();
        this.app.workspace.iterateAllLeaves(function(leaf) {
            var tabEl = leaf.tabHeaderEl;
            if (!tabEl || !self._isFileLeaf(leaf)) return;
            var p = self._leafFilePath(leaf);
            if (!p || map.has(p)) return;
            var svg = null;
            var v = leaf.view;
            if (!leaf.isDeferred && v && typeof v.getIcon === "function") {
                try {
                    var id = (v._pp_origGetIcon || v.getIcon).call(v);
                    if (id) {
                        var holder = document.createElement("div");
                        setIcon(holder, id);
                        svg = holder.querySelector("svg");
                    }
                } catch (e) { svg = null; }
            }
            if (!svg && !tabEl.hasAttribute("data-pp-icon")) {
                var host = tabEl.querySelector(".workspace-tab-header-inner-icon");
                svg = host && host.querySelector("svg");
            }
            if (svg) {
                map.set(p, svg);
                var m = /\.([^.\/]+)$/.exec(p);
                if (m && !map.has("ext:" + m[1].toLowerCase()))
                    map.set("ext:" + m[1].toLowerCase(), svg);
            }
        });
        return map;
    }

    _nativeFileIcon(file, openIcons) {
        var live = openIcons.get(file.path);
        if (live) return live;
        var ext = (file.extension || "").toLowerCase();
        var byType = this._typeIconSvg(ext, file);
        if (byType) return byType;
        // Registry lookup failed: borrow the icon of any open file with the
        // same extension (what the same kind of tab shows).
        return openIcons.get("ext:" + ext) || null;
    }

    _resetTypeIconCacheIfRegistryChanged() {
        var reg = this.app.viewRegistry;
        if (!reg) return;
        var sig = Object.keys(reg.typeByExtension || {}).length + ":" +
                  Object.keys(reg.viewByType || {}).length;
        if (this._typeIconSig !== sig) {
            this._typeIconSig = sig;
            this._typeIconCache = new Map();
        }
    }

    /** Icon of the view Obsidian registered for an extension (cached). */
    _typeIconSvg(ext, file) {
        if (!ext) return null;
        if (!this._typeIconCache) this._typeIconCache = new Map();
        if (this._typeIconCache.has(ext)) return this._typeIconCache.get(ext);

        var svg = null, view = null;
        try {
            var reg  = this.app.viewRegistry;
            var type = reg.getTypeByExtension
                ? reg.getTypeByExtension(ext)
                : (reg.typeByExtension || {})[ext];
            var creator = type && reg.viewByType ? reg.viewByType[type] : null;
            if (creator) {
                var detached = typeof WorkspaceLeaf === "function"
                    ? new WorkspaceLeaf(this.app) : null;
                view = creator(detached);
                // Views whose icon depends on the file get the file first.
                if (file && view && "file" in view) { try { view.file = file; } catch (e) {} }
                var id = view && typeof view.getIcon === "function" ? view.getIcon() : null;
                if (id) {
                    var holder = document.createElement("div");
                    setIcon(holder, id);
                    svg = holder.querySelector("svg");
                }
            }
        } catch (e) {
            svg = null;
        }
        try { if (view && view.unload) view.unload(); } catch (e) {}
        this._typeIconCache.set(ext, svg);
        return svg;
    }

    // ── CSS helpers ───────────────────────────────────────────

    updateScrollbarStyle() {
        document.body.classList.toggle("hider-scroll", this.settings.hideScrollbars);
    }

    updateCssVariables() {
        var s    = this.settings;
        var vars = {
            "--banner-height":         s.bannerHeight + "px",
            "--banner-margin":         s.bannerMargin + "px",
            "--banner-fading":         s.bannerFading
                ? "linear-gradient(to bottom, black 25%, transparent)"
                : "none",
            "--pp-icon-size":          s.iconSize + "px",
            "--pp-title-icon-size":    s.iconSize + "px",
            "--pp-icon-top-margin":    s.iconTopMargin + "px",
            "--pp-icon-top-margin-wb": s.iconTopMarginWithoutBanner + "px",
            "--pp-icon-gap":           s.iconGap + "px",
            "--pp-banner-icon-gap":    s.bannerIconGap + "px",
            "--pp-icon-left-margin":   s.iconLeftMargin + "px"
        };
        var keys = Object.keys(vars);
        for (var i = 0; i < keys.length; i++) {
            document.body.style.setProperty(keys[i], vars[keys[i]]);
        }
    }

    // ── Inline-title class management ────────────────────────

    _hasRtlText(str) {
        if (!str) return false;
        return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF\uFB1D-\uFB4F]/.test(str);
    }

    updateInlineTitleClasses() {
        var self = this;
        this.app.workspace.getLeavesOfType("markdown").forEach(function(leaf) {
            if (!(leaf.view instanceof MarkdownView)) return;

            // Use the file's basename as the authoritative title source.
            // el.textContent is unreliable during note switches: Obsidian reuses
            // the same .inline-title DOM element and updates its text after the
            // leaf's file reference has already changed, so textContent may still
            // hold the previous note's title when this function runs — causing the
            // RTL class to "stick" on the next (LTR) note.
            var file      = leaf.view.file;
            var titleText = file ? file.basename : null;

            var contentEl = leaf.view.contentEl;
            contentEl.querySelectorAll(".inline-title").forEach(function(el) {
                el.classList.toggle("icon-in-title", !!self.settings.iconInTitle);
                el.classList.toggle("inline-title-is-rtl", self._hasRtlText(titleText));
            });
        });
    }

    // ── Settings persistence ──────────────────────────────────

    async loadSettings() {
        var data = await this.loadData();
        this.settings = Object.assign({}, DEFAULT_SETTINGS, data);

        this._hasLegacyCache = !!(data && (data.imageCache || data.cacheTimestamps));
        delete this.settings.imageCache;
        delete this.settings.cacheTimestamps;

        if (!this.settings.temporaryHiddenProperties)
            this.settings.temporaryHiddenProperties = [];
        if (!this.settings.temporaryViewTimeout)
            this.settings.temporaryViewTimeout = 60;
        if (!this.settings.iconColorPreferences)
            this.settings.iconColorPreferences = {};
        if (!this.settings.folderIconsIndex)
            this.settings.folderIconsIndex = {};
        if (!this.settings.fileIcons)
            this.settings.fileIcons = {};

        this.serialIndexes = this.settings.serialCounters
            ? new Map(Object.entries(this.settings.serialCounters))
            : new Map();
        if (!this.settings.serialCounters) this.settings.serialCounters = {};
    }

    async saveSettings() {
        this.settings.serialCounters = Object.fromEntries(this.serialIndexes);

        var mainSettings = Object.assign({}, this.settings);
        delete mainSettings.imageCache;
        delete mainSettings.cacheTimestamps;

        // Only write data.json (settings). The image cache (buffer.json) is
        // written separately by saveBufferData() / saveCache() when images are
        // actually fetched or the cache is explicitly cleared — not on every
        // settings change.
        await this.saveData(mainSettings);

        this.updateCssVariables();
        this.updateHiddenPropertiesCSS();
        // Only trigger a view update when a setting that affects rendering changes.
        // Callers that need a re-render invoke debouncedUpdate() themselves;
        // doing it unconditionally here caused redundant full re-renders on every
        // settings save (e.g. during serial-counter updates at startup).
        // this.debouncedUpdate() is intentionally omitted here.
    }

    // ── Image cache ───────────────────────────────────────────

    async initCache() {
        // imageCache, cacheTimestamps and pendingFetches are pre-created in
        // onload so rendering can begin immediately.  Here we only read
        // buffer.json and merge its contents into the already-live maps.
        // Any fetches that started before this completes will still dedup
        // correctly via pendingFetches.
        await this.loadBufferData();
    }

    async loadBufferData() {
        try {
            var raw    = await this.app.vault.adapter.read(this.bufferFilePath);
            var parsed = JSON.parse(raw);
            this.imageCache      = parsed.imageCache      || {};
            this.cacheTimestamps = parsed.cacheTimestamps || {};
        } catch (_err) {
            this.imageCache      = {};
            this.cacheTimestamps = {};
            await this.saveBufferData();
        }
    }

    async saveBufferData() {
        try {
            await this.app.vault.adapter.write(
                this.bufferFilePath,
                JSON.stringify({
                    imageCache:      this.imageCache,
                    cacheTimestamps: this.cacheTimestamps,
                    lastUpdated:     Date.now()
                }, null, 2)
            );
        } catch (error) {
            console.error("Error saving buffer data:", error);
        }
    }

    async saveCache() {
        // Only persist the image cache (buffer.json). Settings (data.json) are
        // written exclusively by saveSettings() and must not be written here —
        // doing so caused a redundant data.json write on every image network
        // fetch (fetchAndCacheImage / fetchExternalSvgText).
        // Never write before the read finished: that would drop saved entries.
        if (this.cacheReady) await this.cacheReady;
        await this.saveBufferData();
    }

    async clearImageCache() {
        this.imageCache      = {};
        this.cacheTimestamps = {};
        this.pendingFetches.clear();
        this._ppIconRegistry = new Map(); // force re-registration with fresh URLs
        this._clearRenderCaches();
        // Single write: saveCache() now writes only buffer.json.
        await this.saveCache();
        this.debouncedUpdate();
    }

    /**
     * Walk every markdown file and collect the set of external banner URLs
     * currently referenced in frontmatter. Shared by cleanUnusedBannerCache
     * and by the global interceptor's cachedBannerUrls bookkeeping.
     *
     * @returns {Set<string>}
     */
    _collectBannerUrlsFromVault() {
        var bannerProp = this.settings.bannerProperty;
        var urls       = new Set();
        var allFiles   = this.app.vault.getMarkdownFiles();

        for (var i = 0; i < allFiles.length; i++) {
            var fc = this.app.metadataCache.getFileCache(allFiles[i]);
            var fm = fc ? fc.frontmatter : null;
            if (!fm) continue;

            var bannerValue = fm[bannerProp];
            if (!bannerValue || typeof bannerValue !== "string") continue;

            // Normalise: strip wiki-link wrappers if present
            var cleaned = formatImageLink(bannerValue);

            // Only external URLs are stored in imageCache
            if (isExternalUrl(cleaned)) urls.add(cleaned);
        }

        return urls;
    }

    /**
     * Merge any banner URLs newly visible in the vault into
     * cachedBannerUrls, without dropping URLs added live (e.g. from
     * renderBanner) that metadataCache hasn't indexed yet.
     */
    _refreshCachedBannerUrls() {
        var self = this;
        this._collectBannerUrlsFromVault().forEach(function(url) {
            self.cachedBannerUrls.add(url);
        });
    }

    /**
     * Collect every banner URL that is actively referenced by at least one
     * note in the vault, then remove any cache entry whose key is not in
     * that set.  Only external-URL keys (http/https) are considered; local
     * wiki-link banners are never cached, so they are ignored.
     *
     * @returns {{ removed: number, kept: number }}
     */
    async cleanUnusedBannerCache() {
        var self       = this;
        var bannerUrls = this._collectBannerUrlsFromVault();
        var usedUrls   = new Set();

        bannerUrls.forEach(function(url) {
            // Mark both the plain URL key and the svg-text variant as in-use
            usedUrls.add(url);
            usedUrls.add("svg-text:" + url);
        });

        // ── Purge cache entries that are no longer referenced ───────────
        var removed = 0;
        var kept    = 0;

        Object.keys(this.imageCache).forEach(function(key) {
            // Only clean keys that look like URLs (banner cache entries).
            // Icon cache entries that are not banner URLs are left untouched.
            var isHttpKey = key.indexOf("http://") === 0 ||
                            key.indexOf("https://") === 0 ||
                            key.indexOf("svg-text:http") === 0;
            if (!isHttpKey) { kept++; return; }

            if (usedUrls.has(key)) {
                kept++;
            } else {
                delete self.imageCache[key];
                delete self.cacheTimestamps[key];
                self.cachedBannerUrls.delete(key);
                removed++;
            }
        });

        if (removed > 0) {
            // Single write: saveCache() writes buffer.json only.
            await this.saveCache();
        }

        return { removed: removed, kept: kept };
    }

    _isCacheEntryFresh(cacheKey) {
        if (!this.imageCache[cacheKey] || !this.cacheTimestamps[cacheKey]) return false;
        var expiryMs = this.settings.cacheExpiryDays * 24 * 60 * 60 * 1000;
        return (Date.now() - this.cacheTimestamps[cacheKey]) < expiryMs;
    }

    async fetchAndCacheImage(url, _sourcePath, preferCache) {
        if (!url || url.indexOf("http") !== 0) return url;
        var cacheKey = url;

        // Make sure the on-disk cache has actually finished loading before
        // treating a miss in the in-memory map as "nothing is cached".
        // Without this, an image resolved right at vault open can race
        // ahead of loadBufferData() and wrongly fall through to a network
        // fetch. Once cacheReady has resolved once, this is a no-op await.
        if (this.cacheReady) await this.cacheReady;

        // preferCache: use any existing cached copy as-is — even if it's
        // past cacheExpiryDays — instead of re-fetching/re-validating
        // against the network. Used by banner rendering so an already-
        // cached banner is shown directly rather than the online version
        // being enforced over it.
        if (preferCache && this.imageCache[cacheKey]) return this.imageCache[cacheKey];

        if (this._isCacheEntryFresh(cacheKey)) return this.imageCache[cacheKey];
        if (this.pendingFetches.has(cacheKey))
            return await this.pendingFetches.get(cacheKey);

        var self = this;
        var fetchPromise = (async function() {
            try {
                var response = await requestUrl({ url: url, method: "GET" });
                if (response.status >= 200 && response.status < 300) {
                    var contentType =
                        (response.headers["content-type"] || "image/png")
                        .split(";")[0].trim();
                    if (url.toLowerCase().endsWith(".svg") ||
                        contentType.includes("svg")) {
                        contentType = "image/svg+xml";
                    }
                    var dataUrl = "data:" + contentType + ";base64," +
                        arrayBufferToBase64(response.arrayBuffer);
                    self.imageCache[cacheKey]      = dataUrl;
                    self.cacheTimestamps[cacheKey] = Date.now();
                    await self.saveCache();
                    self._scheduleCoverRules();
                    return dataUrl;
                }
                console.warn("Failed to fetch image: " + response.status + " " + url);
                return self.imageCache[cacheKey] || url;
            } catch (error) {
                console.error("Error fetching image:", error);
                return self.imageCache[cacheKey] || url;
            } finally {
                self.pendingFetches.delete(cacheKey);
            }
        })();

        this.pendingFetches.set(cacheKey, fetchPromise);
        return await fetchPromise;
    }

    async fetchExternalSvgText(url) {
        var cacheKey = "svg-text:" + url;

        // Wait for buffer.json, so a cached icon is not downloaded again.
        if (this.cacheReady) await this.cacheReady;

        if (this._isCacheEntryFresh(cacheKey)) return this.imageCache[cacheKey];
        if (this.pendingFetches.has(cacheKey))
            return await this.pendingFetches.get(cacheKey);

        var self = this;
        var fetchPromise = (async function() {
            try {
                var response = await requestUrl({ url: url, method: "GET" });
                if (response.status < 200 || response.status >= 300) {
                    console.warn("SVG fetch failed (" + response.status + "): " + url);
                    return null;
                }

                var svgText = response.text;
                svgText = svgText.replace(
                    /\b(fill|stroke)="(?!none)[^"]*"/gi, "$1=\"currentColor\"");
                svgText = svgText.replace(
                    /\b(fill|stroke)\s*:\s*(?!none)[^;}"]+/gi, "$1:currentColor");
                svgText = svgText.replace(
                    /stop-color="(?!none)[^"]*"/gi, "stop-color=\"currentColor\"");
                svgText = svgText.replace(
                    /(<svg\b[^>]*?)\s+width="[^"]*"/i, "$1");
                svgText = svgText.replace(
                    /(<svg\b[^>]*?)\s+height="[^"]*"/i, "$1");

                self.imageCache[cacheKey]      = svgText;
                self.cacheTimestamps[cacheKey] = Date.now();
                await self.saveCache();
                return svgText;
            } catch (err) {
                console.error("Error fetching external SVG text:", err);
                return null;
            } finally {
                self.pendingFetches.delete(cacheKey);
            }
        })();

        this.pendingFetches.set(cacheKey, fetchPromise);
        return await fetchPromise;
    }

    injectInlineSvg(container, svgText) {
        try {
            var doc   = new DOMParser().parseFromString(svgText, "image/svg+xml");
            var svgEl = doc.querySelector("svg");
            if (!svgEl) return false;

            svgEl.setAttribute("width",  "100%");
            svgEl.setAttribute("height", "100%");
            svgEl.style.display = "block";
            svgEl.classList.add("pp-external-svg");

            // Replace hardcoded fill/stroke colours on every element so the
            // icon inherits currentColor from the surrounding theme, matching
            // Lucide icon behaviour.  We skip "none" and "transparent" so
            // intentional transparent fills are preserved.
            var SKIP = { "none": true, "transparent": true };
            var all  = [svgEl].concat(Array.from(svgEl.querySelectorAll("*")));
            all.forEach(function(el) {
                ["fill", "stroke"].forEach(function(attr) {
                    var val = el.getAttribute(attr);
                    if (val && !SKIP[val.toLowerCase()]) {
                        el.setAttribute(attr, "currentColor");
                    }
                    // Also clear any inline style overrides for fill/stroke
                    if (el.style) {
                        var sv = el.style[attr];
                        if (sv && !SKIP[sv.toLowerCase()]) {
                            el.style[attr] = "currentColor";
                        }
                    }
                });
            });

            container.appendChild(document.adoptNode(svgEl));
            return true;
        } catch (err) {
            console.error("Error injecting inline SVG:", err);
            return false;
        }
    }

    /**
     * Returns a sorted array of the direct children names (files + sub-folders)
     * of a TFolder.  Used as a stable fingerprint so we can re-locate the
     * folder after it has been moved or renamed.
     */
    _getFolderChildNames(folder) {
        if (!folder || !folder.children) return [];
        return folder.children
            .map(function(child) { return child.name; })
            .sort();
    }

    /**
     * Persist the children-name index for a folder that has an icon assigned.
     * Call this whenever folderIcons[path] is written.
     */
    _indexFolderIcon(folder) {
        if (!folder) return;
        this.settings.folderIconsIndex[folder.path] = this._getFolderChildNames(folder);
    }

    /**
     * When a folder is renamed/moved, migrate its icon entry (keyed by old path)
     * to the new path.  Also update the index entry.
     * If the old path had no icon of its own, scan every indexed folder whose
     * children fingerprint matches a currently existing folder that has no icon
     * yet, and assign it — this handles the case where the containing parent
     * was moved and the iconned subfolder arrived at a new path.
     */
    async _migrateFolderIconOnRename(oldPath, newFile) {
        var self     = this;
        var settings = this.settings;

        // ── Case 1: the renamed item IS a folder that had an icon ──────────
        if (settings.folderIcons[oldPath] !== undefined) {
            var icon      = settings.folderIcons[oldPath];
            var oldIndex  = settings.folderIconsIndex[oldPath] || [];

            // Move icon to new path
            settings.folderIcons[newFile.path]      = icon;
            settings.folderIconsIndex[newFile.path] = oldIndex;

            // Clean up old entries
            delete settings.folderIcons[oldPath];
            delete settings.folderIconsIndex[oldPath];

            await this.saveSettings();
            this.updateFileExplorer();
            return;
        }

        // ── Case 2: a parent was renamed/moved; scan all indexed folders ───
        // For every folder that has a saved index entry, check whether any
        // current vault folder (without an icon) has matching children.
        var indexedPaths = Object.keys(settings.folderIconsIndex);
        if (indexedPaths.length === 0) return;

        // Build a map of current vault folders that have NO icon yet
        var allFolders = this.app.vault.getAllLoadedFiles().filter(function(f) {
            return f instanceof TFolder && !settings.folderIcons[f.path];
        });

        var changed = false;

        indexedPaths.forEach(function(indexedPath) {
            // If the indexed path still exists and has an icon, skip it
            if (settings.folderIcons[indexedPath] !== undefined) return;

            var savedChildren = settings.folderIconsIndex[indexedPath];
            if (!savedChildren || savedChildren.length === 0) return;

            // Find a current folder whose children match the saved fingerprint
            var match = null;
            for (var i = 0; i < allFolders.length; i++) {
                var candidate      = allFolders[i];
                var candidateNames = self._getFolderChildNames(candidate);

                // Must have the same number of children and same names
                if (candidateNames.length !== savedChildren.length) continue;
                var allMatch = true;
                for (var j = 0; j < savedChildren.length; j++) {
                    if (candidateNames[j] !== savedChildren[j]) { allMatch = false; break; }
                }
                if (allMatch) { match = candidate; break; }
            }

            if (!match) return;

            // Retrieve the icon from the (now stale) indexed path entry.
            // Since folderIcons[indexedPath] was already deleted when the
            // folder was moved, we need to find the icon value that was saved
            // in folderIconsIndex as a companion — but we only stored children
            // there, not the icon itself. The icon lives in folderIcons keyed
            // by the path at assignment time.  However after Case 1 runs for
            // a direct rename the key is already migrated, so we will not find
            // it here.  This branch therefore only fires when the PARENT was
            // renamed and Obsidian reports it as a rename of the parent folder
            // — in that situation the child folders are NOT individually
            // reported as renamed, so their folderIcons entries still exist
            // under their old paths (e.g. "OldParent/Folder") and we need to
            // copy them to the new paths (e.g. "NewParent/Folder").
            var iconValue = settings.folderIcons[indexedPath];
            if (iconValue === undefined) return; // icon was already migrated

            settings.folderIcons[match.path]      = iconValue;
            settings.folderIconsIndex[match.path] = self._getFolderChildNames(match);

            delete settings.folderIcons[indexedPath];
            delete settings.folderIconsIndex[indexedPath];

            changed = true;
        });

        if (changed) {
            await this.saveSettings();
            this.updateFileExplorer();
        }
    }

    async resolveLink(link, sourcePath, preferCache) {
        if (!link) return "";
        if (isExternalUrl(link)) {
            return this.settings.enableCache
                ? await this.fetchAndCacheImage(link, sourcePath, preferCache)
                : link;
        }
        var file = this.app.metadataCache.getFirstLinkpathDest(link, sourcePath);
        return file ? this.app.vault.getResourcePath(file) : link;
    }

    // ── Global banner cache interception ──────────────────────
    //
    // resolveLink/fetchAndCacheImage make THIS plugin serve a cached banner
    // instead of hitting the network. But a banner property is just a URL
    // string — any other plugin, or Obsidian core, can point its own
    // <img>/<video> element or a fetch/XHR call at that exact same URL
    // without knowing our cache exists at all. This patches the handful of
    // browser entry points a URL has to pass through to actually reach the
    // network, so whoever asks for a URL we already have cached gets the
    // cached bytes back — no network request goes out, no matter which
    // component asked.
    //
    // Scoped deliberately to limit the blast radius on the rest of the app:
    //   - Only URLs that are exact keys in BOTH cachedBannerUrls and
    //     imageCache are ever redirected. Every other request — including
    //     this plugin's own icon cache entries — passes through untouched.
    //   - Covers window.fetch, XMLHttpRequest, and <img>/<video> "src",
    //     via both the .src property and .setAttribute("src", …).
    //   - Does NOT cover Obsidian's requestUrl() (used by this plugin, and
    //     possibly others, specifically because it bypasses the browser's
    //     network stack — which is also why it can't be intercepted here),
    //     a banner set via CSS background-image, or a popped-out note
    //     window (a separate document from the one patched here).
    //   - Every patch is reverted in onunload() so nothing survives the
    //     plugin being disabled or reloaded.
    // Shared by _installGlobalBannerCacheInterceptor and
    // _installBannerDomObserver: the single source of truth for "is this
    // URL a banner we already have cached, and if so, what do we serve
    // instead of the network".
    _cachedBannerDataUrl(url) {
        if (!this.settings.enableCache) return null;
        if (typeof url !== "string") return null;
        if (!this.cachedBannerUrls.has(url)) return null;
        var cached = this.imageCache[url];
        return (cached && cached.indexOf("data:") === 0) ? cached : null;
    }

    _installGlobalBannerCacheInterceptor() {
        var self = this;

        // ---- fetch() ----
        if (typeof window.fetch === "function") {
            this._origFetch = window.fetch.bind(window);
            var origFetch = this._origFetch;
            window.fetch = function(input, init) {
                var url = (typeof input === "string")
                    ? input
                    : (input && input.url) || null;
                var cached = self._cachedBannerDataUrl(url);
                return cached ? origFetch(cached) : origFetch(input, init);
            };
        }

        // ---- XMLHttpRequest ----
        if (typeof XMLHttpRequest !== "undefined") {
            this._origXhrOpen = XMLHttpRequest.prototype.open;
            var origOpen = this._origXhrOpen;
            XMLHttpRequest.prototype.open = function(method, url) {
                var args   = Array.prototype.slice.call(arguments);
                var cached = self._cachedBannerDataUrl(url);
                if (cached) args[1] = cached;
                return origOpen.apply(this, args);
            };
        }

        // ---- <img>.src / <video>.src, via both the property setter and
        //      setAttribute("src", …) ----
        this._patchedSrcElements = [];
        [
            (typeof HTMLImageElement !== "undefined") ? HTMLImageElement : null,
            (typeof HTMLVideoElement !== "undefined") ? HTMLVideoElement : null
        ].forEach(function(ctor) {
            if (!ctor) return;
            var proto = ctor.prototype;

            // "src" lives on HTMLImageElement.prototype directly, but is
            // inherited from HTMLMediaElement.prototype for <video> — walk
            // up the chain to find wherever it's actually defined.
            var p = proto, origSrcDesc = null;
            while (p && !origSrcDesc) {
                origSrcDesc = Object.getOwnPropertyDescriptor(p, "src");
                p = Object.getPrototypeOf(p);
            }
            if (!origSrcDesc) return;

            var hadOwnSrc          = proto.hasOwnProperty("src");
            var hadOwnSetAttribute = proto.hasOwnProperty("setAttribute");
            var origSetAttr        = proto.setAttribute;

            Object.defineProperty(proto, "src", {
                configurable: true,
                enumerable:   origSrcDesc.enumerable,
                get: function() { return origSrcDesc.get.call(this); },
                set: function(value) {
                    origSrcDesc.set.call(this, self._cachedBannerDataUrl(value) || value);
                }
            });

            proto.setAttribute = function(name, value) {
                if (name === "src") {
                    return origSetAttr.call(this, name, self._cachedBannerDataUrl(value) || value);
                }
                return origSetAttr.apply(this, arguments);
            };

            self._patchedSrcElements.push({
                proto:               proto,
                origSrcDesc:         origSrcDesc,
                hadOwnSrc:           hadOwnSrc,
                origSetAttr:         origSetAttr,
                hadOwnSetAttribute:  hadOwnSetAttribute
            });
        });
    }

    _uninstallGlobalBannerCacheInterceptor() {
        if (this._origFetch) {
            window.fetch = this._origFetch;
            this._origFetch = null;
        }
        if (this._origXhrOpen) {
            XMLHttpRequest.prototype.open = this._origXhrOpen;
            this._origXhrOpen = null;
        }
        if (this._patchedSrcElements) {
            this._patchedSrcElements.forEach(function(entry) {
                if (entry.hadOwnSrc) {
                    Object.defineProperty(entry.proto, "src", entry.origSrcDesc);
                } else {
                    delete entry.proto.src;
                }
                if (entry.hadOwnSetAttribute) {
                    entry.proto.setAttribute = entry.origSetAttr;
                } else {
                    delete entry.proto.setAttribute;
                }
            });
            this._patchedSrcElements = null;
        }
    }

    // ── DOM backstop for the property patches above ─────────────
    //
    // The .src / setAttribute patches only fire for SCRIPTED assignment.
    // When Obsidian rebuilds a note's preview from a cached render (e.g.
    // leaving a note and coming back), the resulting <img>/<video> tags can
    // be produced by parsing an HTML string (innerHTML) instead — which
    // never calls the JS setters we patched, so that image would silently
    // fall back to the original URL. A MutationObserver watches the actual
    // DOM instead of the code path that built it, so it catches an image
    // regardless of how it was inserted, and corrects it in place.
    _installBannerDomObserver() {
        var self = this;

        function fixIfCached(el) {
            if (!el || !el.getAttribute) return;
            var raw = el.getAttribute("src");
            if (!raw) return;
            var cached = self._cachedBannerDataUrl(raw);
            if (cached && el.getAttribute("src") !== cached) {
                el.setAttribute("src", cached);
            }
        }

        function scanSubtree(node) {
            if (!node || node.nodeType !== 1) return;
            if (node.tagName === "IMG" || node.tagName === "VIDEO") fixIfCached(node);
            if (node.querySelectorAll) {
                node.querySelectorAll("img[src], video[src]").forEach(fixIfCached);
            }
        }

        this._bannerDomObserver = new MutationObserver(function(mutations) {
            for (var i = 0; i < mutations.length; i++) {
                var m = mutations[i];
                if (m.type === "childList") {
                    m.addedNodes.forEach(scanSubtree);
                } else if (m.type === "attributes") {
                    fixIfCached(m.target);
                }
            }
        });

        this._bannerDomObserver.observe(this.app.workspace.containerEl, {
            childList:       true,
            subtree:         true,
            attributes:      true,
            attributeFilter: ["src"]
        });
    }

    _uninstallBannerDomObserver() {
        if (this._bannerDomObserver) {
            this._bannerDomObserver.disconnect();
            this._bannerDomObserver = null;
        }
    }

    // ── Bases card covers, served from the cache via a stylesheet ─────
    //
    // Bases draws each card's cover as an inline `background-image` on a
    // `.bases-cards-cover` element, and keeps rewriting that inline style
    // itself as cards are created and recycled during scrolling. An
    // earlier version of this plugin tried to catch those writes and
    // replace the URL inside them (patching setAttribute / style setters,
    // and watching the DOM). That put this plugin's code inside Bases'
    // own rendering, and it made scrolling slow, left cards blank, and
    // made covers vanish on scroll-back.
    //
    // This does it without touching Bases at all. Bases keeps writing its
    // own raw URL into the inline style, exactly as it would without this
    // plugin; a stylesheet rule keyed on that URL overrides it with the
    // cached copy. The override is applied by the browser's style engine,
    // not by script, so none of this plugin's code runs inside Bases'
    // rendering, and there is nothing to flicker or race. (A declaration
    // that loses the cascade shouldn't have its image fetched, so in
    // "always" mode the raw URL should not be requested — worth confirming
    // in DevTools' Network tab.)
    //
    // When it's active is a setting (GlobalCache):
    //   "offline" (default) — only while the browser reports it's offline.
    //       Online, none of this exists and Bases behaves exactly as it
    //       would without this plugin.
    //   "always" — also online, so a cached cover is used instead of the
    //       network.
    //   "off"    — never.
    //
    // Limits: card view only (`.bases-cards-cover`), the main window only
    // (a popped-out window is a separate document), and it depends on the
    // cover markup community CSS posts describe rather than anything
    // Obsidian documents. If Bases changes that markup, this quietly does
    // nothing — it never falls back to interfering.

    _coverCacheActive() {
        if (!this.settings.enableCache) return false;
        var mode = this.settings.GlobalCache;
        if (mode === "always") return true;
        if (mode === "offline") {
            return typeof navigator !== "undefined" && navigator.onLine === false;
        }
        return false;
    }

    _refreshCoverCache() {
        if (this._coverCacheActive()) {
            if (!this._coverStyleEl) {
                var el = document.createElement("style");
                el.id = "stylesh-vault-cover-cache";
                document.head.appendChild(el);
                this._coverStyleEl  = el;
                this._coverRuled    = new Set();
                this._coverBlobUrls = new Map();
            }
            this._scheduleCoverRules();
        } else {
            this._teardownCoverCache();
        }
    }

    _teardownCoverCache() {
        if (this._coverTimer) {
            clearTimeout(this._coverTimer);
            this._coverTimer = null;
        }
        if (this._coverStyleEl) {
            this._coverStyleEl.remove();
            this._coverStyleEl = null;
        }
        if (this._coverBlobUrls) {
            this._coverBlobUrls.forEach(function(blobUrl) {
                URL.revokeObjectURL(blobUrl);
            });
        }
        this._coverBlobUrls = null;
        this._coverRuled    = null;
    }

    // Cheap and safe to call from anywhere: does nothing unless active,
    // and coalesces bursts of calls into one run.
    _scheduleCoverRules() {
        if (!this._coverStyleEl) return;
        if (this._coverRunning) { this._coverDirty = true; return; }
        if (this._coverTimer) return;
        var self = this;
        this._coverTimer = setTimeout(function() {
            self._coverTimer = null;
            self._runCoverRuleBuilder();
        }, 250);
    }

    // URLs that should get a rule, most useful first: covers currently on
    // screen (so what you're looking at is fixed first), then every
    // banner URL in the vault. Only images that are actually cached.
    _pendingCoverUrls() {
        var self = this;
        var seen = new Set();
        var out  = [];

        function consider(url) {
            if (!url || seen.has(url)) return;
            seen.add(url);
            if (self._coverRuled && self._coverRuled.has(url)) return;
            var data = self.imageCache[url];
            if (!data || data.indexOf("data:image/") !== 0) return;
            out.push(url);
        }

        var visible = document.querySelectorAll('.bases-cards-cover[style*="url("]');
        for (var i = 0; i < visible.length; i++) {
            var m = /url\(\s*(['"]?)([^'")]+)\1\s*\)/i.exec(visible[i].getAttribute("style") || "");
            if (m) consider(m[2]);
        }
        this.cachedBannerUrls.forEach(consider);
        return out;
    }

    async _runCoverRuleBuilder() {
        if (this._coverRunning) { this._coverDirty = true; return; }
        this._coverRunning = true;
        try {
            do {
                this._coverDirty = false;
                if (this.cacheReady) await this.cacheReady;
                if (!this._coverStyleEl) return;

                var queue = this._pendingCoverUrls();
                for (var i = 0; i < queue.length; i++) {
                    if (!this._coverStyleEl) return;
                    var url = queue[i];
                    if (this._coverRuled.has(url)) continue;
                    var dataUrl = this.imageCache[url];
                    if (!dataUrl || dataUrl.indexOf("data:image/") !== 0) continue;

                    var blobUrl;
                    try {
                        blobUrl = await this._dataUrlToBlobUrl(dataUrl);
                    } catch (e) {
                        // Can't convert — fall back to the data: URL itself.
                        // It lives once in the stylesheet rule, not on every
                        // card, so this is affordable.
                        blobUrl = null;
                    }
                    if (!this._coverStyleEl) {
                        if (blobUrl) URL.revokeObjectURL(blobUrl);
                        return;
                    }
                    if (blobUrl) this._coverBlobUrls.set(url, blobUrl);
                    this._insertCoverRule(url, blobUrl || dataUrl);
                    this._coverRuled.add(url);
                }
            } while (this._coverDirty);
        } finally {
            this._coverRunning = false;
        }
    }

    // One override rule per cached URL. The selector matches a cover whose
    // inline style contains that URL followed by its closing delimiter
    // (" or ' or ) ) — the delimiter matters, otherwise a rule for
    // ".../a.jpg" would also hijack ".../a.jpg?w=100".
    _insertCoverRule(url, imageUrl) {
        var sheet = this._coverStyleEl && this._coverStyleEl.sheet;
        if (!sheet) return;

        var variants = [url];
        try {
            var encoded = encodeURI(url);
            if (encoded !== url) variants.push(encoded);
        } catch (e) { /* malformed URL — original form only */ }

        var selectors = [];
        variants.forEach(function(v) {
            var esc = v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\a ");
            selectors.push('.bases-cards-cover[style*="' + esc + '\\""]');
            selectors.push('.bases-cards-cover[style*="' + esc + ')"]');
            selectors.push(".bases-cards-cover[style*=\"" + esc + "'\"]");
        });

        var safeImg = imageUrl.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        try {
            sheet.insertRule(
                selectors.join(",") +
                ' { background-image: url("' + safeImg + '") !important; }',
                sheet.cssRules.length
            );
        } catch (e) {
            console.warn("StyleshVault: couldn't add a cover rule for", url, e);
        }
    }

    // Base64 -> Blob, in slices with a yield between each, so converting a
    // large image is many short steps instead of one long one.
    async _dataUrlToBlobUrl(dataUrl) {
        var comma = dataUrl.indexOf(",");
        if (comma < 0) throw new Error("not a data URL");
        var meta  = dataUrl.substring(5, comma);
        var isB64 = /;base64$/i.test(meta);
        var mime  = meta.replace(/;base64$/i, "") || "application/octet-stream";
        var parts = [];

        if (isB64) {
            var STEP = 262144; // base64 characters per slice; a multiple of 4
            for (var pos = comma + 1; pos < dataUrl.length; pos += STEP) {
                var bin   = atob(dataUrl.substring(pos, pos + STEP));
                var bytes = new Uint8Array(bin.length);
                for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                parts.push(bytes);
                await new Promise(function(resolve) { setTimeout(resolve, 0); });
            }
        } else {
            parts.push(new TextEncoder().encode(decodeURIComponent(dataUrl.substring(comma + 1))));
        }
        return URL.createObjectURL(new Blob(parts, { type: mime }));
    }
};

// ─────────────────────────────────────────────────────────────
//  Modal: Icon picker
// ─────────────────────────────────────────────────────────────

class IconSuggestModal extends SuggestModal {
    constructor(app, plugin, targetItem) {
        super(app);
        this.plugin     = plugin;
        this.targetItem = targetItem;
        this.iconIds    = getIconIds();
    }

    getSuggestions(query) {
        var suggestions = this.iconIds.filter(function(id) {
            return id.toLowerCase().includes(query.toLowerCase());
        });
        if (query && !suggestions.includes(query) && query.length > 0) {
            suggestions.unshift("Custom: " + query);
        }
        return suggestions;
    }

    renderSuggestion(item, el) {
        el.classList.add("pp-icon-suggestion");
        if (item.startsWith("Custom: ")) {
            el.createSpan({ text: "Custom icon", cls: "pp-icon-custom" });
            el.createSpan({
                text: "\"" + item.substring(8) + "\"",
                cls: "pp-icon-name"
            });
            return;
        }
        var iconSvg = getIcon(item);
        if (iconSvg) el.appendChild(iconSvg);
        el.createSpan({ text: item, cls: "pp-icon-name" });
    }

    onChooseSuggestion(item) {
        var iconValue = item.startsWith("Custom: ") ? item.substring(8) : item;
        var plugin    = this.plugin;

        if (this.targetItem instanceof TFile && this.targetItem.extension !== "md") {
            // pdf / mp4 / mp3 / jpeg / .base ... have no frontmatter,
            // so the icon is stored in the plugin's own settings.
            plugin.settings.fileIcons[this.targetItem.path] = iconValue;
            plugin.saveSettings().then(function() {
                plugin.forceRefreshAllIcons();
            });

        } else if (this.targetItem instanceof TFile) {
            this.app.fileManager.processFrontMatter(this.targetItem, function(fm) {
                fm[plugin.settings.iconProperty] = iconValue;
            });
            // metadata:changed fires → debouncedUpdate → renderStandardIcon.
            // renderStandardIcon sees data-icon !== new value and re-renders.
            // No manual cache clearing needed.

        } else if (this.targetItem instanceof TFolder) {
            plugin.settings.folderIcons[this.targetItem.path] = iconValue;
            // Index the folder's children so the icon can be re-located if
            // the folder is later renamed or moved.
            plugin._indexFolderIcon(this.targetItem);
            plugin.saveSettings();
        }
    }
}

// ─────────────────────────────────────────────────────────────
//  Modal: Banner picker
// ─────────────────────────────────────────────────────────────

class BannerSuggestModal extends SuggestModal {
    constructor(app, plugin, targetFile) {
        super(app);
        this.plugin     = plugin;
        this.targetFile = targetFile;
    }

    getSuggestions(query) {
        var fileSuggestions = this.app.vault.getFiles().filter(function(f) {
            return IMAGE_EXTENSIONS.includes(f.extension) &&
                f.path.toLowerCase().includes(query.toLowerCase());
        });
        var suggestions = fileSuggestions.slice();
        if (query && this._isImageLink(query)) {
            suggestions.unshift("Custom: " + query);
        }
        return suggestions;
    }

    _isImageLink(value) {
        return value.startsWith("http") ||
            value.startsWith("![[")    ||
            value.includes(".");
    }

    renderSuggestion(item, el) {
        el.empty();
        el.addClass("pp-banner-suggestion");
        var textContainer = el.createDiv({ cls: "pp-banner-text" });

        if (typeof item === "string" && item.startsWith("Custom: ")) {
            var customValue = item.substring(8);
            textContainer.createDiv({ text: "Custom image URL" });
            textContainer.createDiv({ text: customValue, cls: "pp-suggestion-sub" });
            if (customValue.startsWith("http")) {
                this._loadImagePreview(
                    el.createDiv({ cls: "pp-banner-preview-container" }), customValue);
            }
        } else {
            textContainer.createDiv({ text: item.name });
            textContainer.createDiv({ text: item.path, cls: "pp-suggestion-sub" });
        }
    }

    _loadImagePreview(container, src) {
        var img = container.createEl("img", { cls: "pp-banner-preview" });
        img.setAttribute("loading", "lazy");
        img.src = src;
        img.onerror = function() {
            container.empty();
            container.style.display = "none";
        };
    }

    onChooseSuggestion(item) {
        var bannerValue;
        if (typeof item === "string" && item.startsWith("Custom: ")) {
            var customValue = item.substring(8);
            if (customValue.startsWith("http")) {
                bannerValue = customValue;
            } else if (customValue.includes(".") && !customValue.startsWith("[[")) {
                bannerValue = "[[" + customValue + "]]";
            } else {
                bannerValue = customValue;
            }
        } else {
            bannerValue = "[[" + item.path + "]]";
        }

        var plugin = this.plugin;
        this.app.fileManager.processFrontMatter(this.targetFile, function(fm) {
            fm[plugin.settings.bannerProperty] = bannerValue;
        });
    }
}

// ─────────────────────────────────────────────────────────────
//  Modal: Banner position
// ─────────────────────────────────────────────────────────────

class BannerPositionModal extends Modal {
    constructor(app, plugin, targetFile) {
        super(app);
        this.plugin     = plugin;
        this.targetFile = targetFile;
    }

    onOpen() {
        var self       = this;
        var contentEl  = this.contentEl;
        var fc         = this.app.metadataCache.getFileCache(this.targetFile);
        var fm         = (fc && fc.frontmatter) ? fc.frontmatter : {};
        var currentPos = fm[this.plugin.settings.bannerPositionProperty] || 50;

        contentEl.empty();

        var sliderContainer = contentEl.createDiv({ cls: "banner-position-slider" });
        var slider = sliderContainer.createEl("input", {
            type: "range",
            attr: { min: "0", max: "100", value: String(currentPos) }
        });
        var valueDisplay = sliderContainer.createEl("span", {
            text: currentPos + "%", cls: "position-value"
        });

        slider.addEventListener("input", function(e) {
            valueDisplay.textContent = e.target.value + "%";
        });
        slider.addEventListener("change", async function(e) {
            await self._saveBannerPosition(parseInt(e.target.value));
        });

        var presets    = contentEl.createDiv({ cls: "position-presets" });
        var presetData = [["Top", 0], ["Center", 50], ["Bottom", 100]];
        for (var pi = 0; pi < presetData.length; pi++) {
            (function(label, value) {
                presets.createEl("button", { text: label })
                    .addEventListener("click", async function() {
                        await self._saveBannerPosition(value);
                    });
            })(presetData[pi][0], presetData[pi][1]);
        }
    }

    async _saveBannerPosition(value) {
        var self = this;
        await this.app.fileManager.processFrontMatter(
            this.targetFile, function(fm) {
                fm[self.plugin.settings.bannerPositionProperty] = value;
            });
        this.plugin.debouncedUpdate();
        this.close();
    }

    onClose() {
        this.contentEl.empty();
    }
}

// ─────────────────────────────────────────────────────────────
//  Modal: Icon colour preference
// ─────────────────────────────────────────────────────────────

class IconColorPreferenceModal extends Modal {
    constructor(app, plugin, iconUrl) {
        super(app);
        this.plugin  = plugin;
        this.iconUrl = iconUrl;
    }

    onOpen() {
        var self      = this;
        var contentEl = this.contentEl;
        contentEl.empty();

        contentEl.createEl("h2", { text: "Icon Color Preference" });

        var truncated = this.iconUrl.length > 60
            ? this.iconUrl.substring(0, 60) + "..."
            : this.iconUrl;
        contentEl.createEl("p",
            { text: "For icon: " + truncated, cls: "icon-preference-url" });
        contentEl.createEl("p", {
            text: "Select the icon's base color to ensure it displays correctly " +
                  "in both light and dark themes.",
            cls: "icon-preference-desc"
        });

        var buttonContainer = contentEl.createDiv({ cls: "icon-preference-buttons" });

        this._addButton(buttonContainer, "White Icon (Light Color)", "mod-cta",
            async function() {
                await self.plugin.setIconColorPreference(self.iconUrl, "white");
                self.close();
            });
        this._addButton(buttonContainer, "Black Icon (Dark Color)", "mod-cta",
            async function() {
                await self.plugin.setIconColorPreference(self.iconUrl, "black");
                self.close();
            });
        this._addButton(buttonContainer, "Clear Preference", "mod-warning",
            async function() {
                if (self.plugin.settings.iconColorPreferences) {
                    delete self.plugin.settings.iconColorPreferences[self.iconUrl];
                    await self.plugin.saveSettings();
                    new Notice("Icon color preference cleared");
                    self.plugin.forceRefreshAllIcons();
                }
                self.close();
            });
        this._addButton(buttonContainer, "Cancel", null,
            function() { self.close(); });

        contentEl.createEl("p", {
            text: "Tip: Choose 'White' if the icon is white/light on a transparent " +
                  "background. Choose 'Black' if the icon is black/dark. The plugin " +
                  "will automatically adjust the color for the opposite theme.",
            cls:   "icon-preference-tip",
            style: "margin-top:20px;font-size:12px;color:var(--text-muted);"
        });
    }

    _addButton(container, text, cls, onClick) {
        var btn = container.createEl("button",
            { text: text, cls: cls || undefined });
        btn.addEventListener("click", onClick);
        return btn;
    }

    onClose() {
        this.contentEl.empty();
    }
}

// ─────────────────────────────────────────────────────────────
//  Settings tab
// ─────────────────────────────────────────────────────────────

class StyleshVaultSettingTab extends PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display() {
        var containerEl = this.containerEl;
        containerEl.empty();

        containerEl.createEl("h2", { text: "Icons" });
        this._toggle("Enable Icons", null, "enableIcon");
        this._toggle("Icon next Title", null, "iconInTitle",
        function() { this.plugin.updateCssVariables(); this.plugin.updateAllViews(); }.bind(this));
        this._toggle("File Explorer icons", null, "showFileExplorerIcons");
        this._toggle("Mirror native icons",
            "Draw default tab and explorer icons with the plugin. Sidebars excluded.",
            "mirrorNativeIcons",
            function() { this.plugin.forceRefreshAllIcons(); }.bind(this));
        this._text("Icon Size", null, "iconSize", Number);

        containerEl.createEl("h2", { text: "Banners" });
        this._toggle("Enable Banners", null, "enableBanner");
        this._text("Banner Height", null, "bannerHeight", Number);


        containerEl.createEl("h2", { text: "Image Cache" });
        this._toggle("Enable Image Cache",
            "Cache remote images locally for offline access", "enableCache",
            function() { this.plugin._refreshCoverCache(); }.bind(this));
        this._text("Cache Expiry Days",
            "How many days to keep cached images", "cacheExpiryDays", Number);
        this._dropdown("Global Cache",
            "Use cached banner images for normal images sharing the same link.",
            "GlobalCache",
            { offline: "Only when Offline",
              always:  "Always",
              off:     "Off" },
            function() { this.plugin._refreshCoverCache(); }.bind(this));

        containerEl.createEl("h2", { text: "UI Mode" });
        this._text("UI Mode Property Key",
            "Frontmatter key to force 'edit' or 'preview' mode. " +
            "Use 'preview-force' or 'edit-force' to lock the mode.",
            "uiProperty");

        containerEl.createEl("h2", { text: "Scrollbar" });
        this._toggle("Hide Scrollbars", "Hide scrollbars in note views",
            "hideScrollbars",
            function() { this.plugin.updateScrollbarStyle(); }.bind(this));

        containerEl.createEl("h2", { text: "Hidden Properties" });
        this._toggle("Show properties while editing", "When enabled, the property label and value will remain visible while editing hidden properties.", "ShowHiddenPropsWhileEditing");
       
        this._toggle("Property hiding range", "When enabled, properties are hidden only in the editor view; otherwise, they are hidden globally.", "hidePropsOnEditorOnly");
        this._text("Temporary View Timeout",
            "How many seconds to show properties in temporary view",
            "temporaryViewTimeout",
            function(v) {
                var n = parseInt(v);
                return (!isNaN(n) && n > 0) ? n : null;
            });
        this._buildHiddenPropertiesList(containerEl);
    }

    _dropdown(name, desc, key, options, onAfter) {
        var self    = this;
        var setting = new Setting(this.containerEl).setName(name);
        if (desc) setting.setDesc(desc);
        setting.addDropdown(function(d) {
            Object.keys(options).forEach(function(k) { d.addOption(k, options[k]); });
            d.setValue(self.plugin.settings[key])
             .onChange(async function(v) {
                 self.plugin.settings[key] = v;
                 await self.plugin.saveSettings();
                 if (onAfter) onAfter(v);
             });
        });
    }

    _toggle(name, desc, key, onAfter) {
        var self    = this;
        var setting = new Setting(this.containerEl).setName(name);
        if (desc) setting.setDesc(desc);
        setting.addToggle(function(t) {
            t.setValue(self.plugin.settings[key])
             .onChange(async function(v) {
                 self.plugin.settings[key] = v;
                 await self.plugin.saveSettings();
                 // saveSettings no longer auto-fires debouncedUpdate; trigger it
                 // here so toggling any visual setting refreshes the views.
                 self.plugin.debouncedUpdate();
                 if (onAfter) onAfter(v);
             });
        });
    }

    _text(name, desc, key, coerce) {
        var self    = this;
        var setting = new Setting(this.containerEl).setName(name);
        if (desc) setting.setDesc(desc);
        setting.addText(function(t) {
            t.setValue(String(self.plugin.settings[key]))
             .onChange(async function(v) {
                 var value = coerce ? coerce(v) : v;
                 if (value === null) return;
                 self.plugin.settings[key] = value;
                 await self.plugin.saveSettings();
                 // Refresh views so numeric setting changes (icon size, etc.) apply.
                 self.plugin.debouncedUpdate();
             });
        });
    }

    _buildHiddenPropertiesList(containerEl) {
        var self = this;
        var hiddenPropsContainer =
            containerEl.createDiv({ cls: "hidden-props-container" });
        var dropdownHeader =
            hiddenPropsContainer.createDiv({ cls: "hidden-props-dropdown-header" });
        dropdownHeader.createEl("h3", { text: "Hidden Properties" });

        var countSpan = dropdownHeader.createEl("span", {
            cls:  "hidden-props-count",
            text: "(" + this.plugin.settings.hiddenProperties.length + ")"
        });
        var toggleIcon = dropdownHeader.createEl("span",
            { cls: "hidden-props-toggle", text: "▼" });

        var isExpanded = false;
        var hiddenList = hiddenPropsContainer.createDiv({ cls: "hidden-props-list" });
        hiddenList.style.display = "none";

        function refresh() {
            hiddenList.empty();
            var props = self.plugin.settings.hiddenProperties;
            if (props.length === 0) {
                hiddenList.createEl("div",
                    { text: "No hidden properties", cls: "hidden-props-empty" });
            } else {
                props.forEach(function(prop) {
                    self._renderHiddenPropItem(hiddenList, prop, refresh, countSpan);
                });
            }
            toggleIcon.textContent = isExpanded ? "▲" : "▼";
        }

        refresh();

        dropdownHeader.addEventListener("click", function() {
            isExpanded = !isExpanded;
            hiddenList.style.display = isExpanded ? "block" : "none";
            toggleIcon.textContent = isExpanded ? "▲" : "▼";
        });
    }

    _renderHiddenPropItem(listEl, prop, refresh, countSpan) {
        var self     = this;
        var propItem = listEl.createDiv({ cls: "hidden-prop-item" });
        propItem.createEl("span", { text: prop, cls: "hidden-prop-name" });

        var buttonContainer = propItem.createDiv({ cls: "hidden-prop-buttons" });

        var showInTempBtn = buttonContainer.createEl("button", {
            cls:  "hidden-prop-show-temp",
            attr: { title: "Show this property in temporary view" }
        });
        var tempIcon = getIcon("square-dashed-mouse-pointer");
        if (tempIcon) showInTempBtn.appendChild(tempIcon.cloneNode(true));
        else          showInTempBtn.textContent = "T";

        var isInTemp =
            this.plugin.settings.temporaryHiddenProperties.includes(prop);
        if (isInTemp) {
            showInTempBtn.classList.add("is-active");
            showInTempBtn.title = "Will show in temporary view";
        }

        showInTempBtn.addEventListener("click", async function(e) {
            e.stopPropagation();
            if (!self.plugin.settings.temporaryHiddenProperties.includes(prop)) {
                self.plugin.settings.temporaryHiddenProperties.push(prop);
                await self.plugin.saveSettings();
                new Notice("\"" + prop + "\" will appear in temporary view");
                showInTempBtn.classList.add("is-active");
                showInTempBtn.title = "Will show in temporary view";
            } else {
                self.plugin.settings.temporaryHiddenProperties.remove(prop);
                await self.plugin.saveSettings();
                new Notice("\"" + prop + "\" removed from temporary view");
                showInTempBtn.classList.remove("is-active");
                showInTempBtn.title = "Show this property in temporary view";
            }
        });

        var removeBtn = buttonContainer.createEl("button",
            { cls: "hidden-prop-remove" });
        removeBtn.innerHTML = "×";
        removeBtn.title = "Unhide property permanently";

        removeBtn.addEventListener("click", async function(e) {
            e.stopPropagation();
            self.plugin.settings.hiddenProperties.remove(prop);
            self.plugin.settings.temporaryHiddenProperties.remove(prop);
            await self.plugin.saveSettings();
            refresh();
            countSpan.textContent =
                "(" + self.plugin.settings.hiddenProperties.length + ")";
            new Notice("Property \"" + prop + "\" is now permanently visible");
        });
    }
}