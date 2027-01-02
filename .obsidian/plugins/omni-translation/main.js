const { Plugin, PluginSettingTab, Setting, MarkdownView, MarkdownRenderer, Component, Notice, Modal, Menu, ItemView, normalizePath, requestUrl } = require('obsidian');

const DEFAULT_SETTINGS = {
    doNotTranslate: [],
    manualTranslations: [],
    preloadDistance: 500,
    translationDelay: 100,
    targetLanguage: 'ar',
    sourceLanguage: 'auto',
    translationService: 'google',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    customApiUrl: '',
    customApiHeaders: '{}',
    customApiBodyTemplate: '{"text": "{{text}}", "target_lang": "{{targetLang}}"}',
    customApiResponsePath: 'translated_text',
    maxChunkSize: 1000,
    // Image translation settings
    imageTranslationEnabled: true,
    imageTranslationService: 'simple',      // 'simple' | 'gemini' | 'google-vision'
    googleVisionApiKey: '',               // for Google Cloud Vision + Translate
    dynamicBackground: 'inpaint', // 'inpaint' | 'solid' | 'static'
    // Translation modes
    translateAtOnce: false,
    translateEverything: false,
    translationUnit: 'sentence', // 'sentence' | 'line'
    instantApplyCache: false,
    interfaceTranslation: false,
    interfaceCommands: true,
    interfaceMenus: true,
    interfaceSidebar: true,
    interfacePluginSettings: true,
};

// ---------- "Translate everything" helpers ----------
// Letters of these scripts count as "already in the target language".
// Targets not listed here use the Latin script.
const TARGET_SCRIPT_RE = {
    ar: /\p{Script=Arabic}/u,
    ru: /\p{Script=Cyrillic}/u,
    ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
    ko: /[\p{Script=Hangul}\p{Script=Han}]/u,
    zh: /\p{Script=Han}/u,
};
const LATIN_RE = /\p{Script=Latin}/u;
// A "word": letters/digits/underscore, optionally joined by - or '
const WORD_TOKEN_RE = /[\p{L}\p{M}\p{N}_]+(?:['\u2019\-][\p{L}\p{M}\p{N}_]+)*/gu;
// URLs and e-mail addresses are never touched.
const PROTECTED_SPAN_RE = /(https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.-]+)/gi;
// Text inside these is code / math / explicitly "do not translate": left alone.
const FOREIGN_SKIP_SELECTOR = 'code, kbd, samp, pre, var, math, .math, mjx-container, .katex, [translate="no"], .notranslate';

// ---------- Helpers ----------
function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ---------- Plugin ----------
module.exports = class AutoTranslatePlugin extends Plugin {
    async onload() {
        await this.loadSettings();
        this.cache = await this.loadCache();
        this.cache.words = this.cache.words || {};         // 'lang|word' -> { t: translation, files: [owner notes] }
        this.cache.fullFiles = this.cache.fullFiles || {}; // note path -> signature of last whole-file pass
        this.wholeFileJobs = new Map();                    // note path -> running whole-file translation
        this.imgCache = await this.loadImgCache();

        this.pendingTranslations = new Map();
        this.currentView = null;
        this.currentFile = null;
        this.observer = null;
        this.mutationObserver = null;
        this.translationCache = new Map();
        this.originalContents = new Map();
        this.cacheMissed = new WeakSet();   // elements that had no complete cached translation (do not retry on every DOM change)
        this.currentMode = null;
        this.currentPreviewEl = null;
        this.visibleElements = new Set();
        this.nearbyElements = new Set();
        this.translationQueue = [];
        this.processing = false;
        // Images are translated on a separate queue/loop from text so a slow
        // image (OCR + translation + inpainting) never blocks text elements
        // further down the page from being translated and shown.
        this.imageQueue = [];
        this.imageProcessing = false;
        this.imageInFlight = new Set(); // images currently being translated (async gap guard)
        this.activeTimeouts = new Set();
        // Debounced jobs (cache save, reconcile) live in their own set: cleanup() must NOT cancel them.
        this.debounceTimers = new Set();
        this.translatedIndex = null;   // lazily built: already-translated sentences per target language

        this.targetSelectors = 'p, h1, h2, h3, h4, h5, h6, li, td, th, blockquote, pre';
        this.imageTranslationCache = new Map(); // img el → overlay data
        this.imageOverlays = new Map();         // img el → wrapper el

        this.saveCacheDebounced = this.debounce(async () => {
            await this.saveCache(this.cache);
        }, 2000);

        this.saveImgCacheDebounced = this.debounce(async () => {
            await this.saveImgCache(this.imgCache);
        }, 2000);

        // Notes whose cache entries need to be re-checked against the note's
        // current text (changed / removed sentences are pruned there).
        this.pendingReconcile = new Set();
        this.reconcileDebounced = this.debounce(async () => {
            const paths = [...this.pendingReconcile];
            this.pendingReconcile.clear();
            for (const path of paths) {
                const f = this.app.vault.getAbstractFileByPath(path);
                if (f && f.extension === 'md') await this.reconcileFileCache(f);
            }
        }, 1500);

        this.scrollHandler = this.debounce(() => {
            this.preloadNearbyElements();
        }, 150);

        this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.onActiveLeafChange()));
        this.registerEvent(this.app.workspace.on('layout-change', () => this.reinitializeLayout()));
        this.registerEvent(this.app.metadataCache.on('changed', (file) => {
            // Note text changed -> drop cache entries of sentences that no longer exist.
            this.scheduleReconcile(file.path);
            if (this.currentFile && file.path === this.currentFile.path) {
                this.reinitialize();
            }
        }));
        // Deleted note / folder -> drop everything that only that note used.
        this.registerEvent(this.app.vault.on('delete', (file) => {
            this.removePathFromCache(file.path);
        }));
        // Renamed / moved note -> keep ownership in sync.
        this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
            this.renamePathInCache(oldPath, file.path);
        }));

        this.addSettingTab(new AutoTranslateSettingTab(this.app, this));

        this.interfaceTranslator = new InterfaceTranslator(this);
        this.app.workspace.onLayoutReady(() => {
            if (this.settings.interfaceTranslation) this.interfaceTranslator.start();
        });

        this.addCommand({
            id: 'clear-image-translation-cache',
            icon: 'image-off',
            name: 'Clear image translation',
            callback: () => this.clearImageTranslationCache(),
        });

        // Opens a small modal so the user can pick the overlay background mode
        // from the command palette without having to open the settings tab.
        this.addCommand({
            id: 'switch-image-overlay-mode',
            icon: 'layers',
            name: 'Image overlay Switcher',
            callback: () => new OverlayModeSwitchModal(this.app, this).open(),
        });

        // Startup clean-up (registered here, after the debouncers exist): drop claims of notes that
        // are gone, give legacy word translations an owner, and remove every translation whose
        // source text no longer exists in its note.
        this.app.workspace.onLayoutReady(async () => {
            try {
                this.pruneMissingFiles();
                this.purgeInvalidEntries();
                await this.claimUnownedWords();
                await this.reconcileAllFiles();
            } catch (err) {
                console.error('Cache clean-up failed:', err);
            }
        });

        this.reinitialize();
    }

    async onunload() {
        this.unloaded = true;
        await this.interfaceTranslator?.stop();
        try { await this.reconcileDebounced.flush(); } catch (err) { console.error(err); }
        await this.saveCache(this.cache);
        await this.saveImgCache(this.imgCache);
        // restore first: cleanup() must not forget the original HTML before it is put back
        this.restoreAllOriginals();
        this.cleanup();
        this.clearAllTimeouts();
        for (const id of this.debounceTimers) clearTimeout(id);
        this.debounceTimers.clear();
    }

    async loadSettings() {
        const loadedData = await this.loadData();
        this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedData);
        // Migrate old boolean dynamicBackground to the new string enum.
        if (this.settings.dynamicBackground === true)  this.settings.dynamicBackground = 'inpaint';
        if (this.settings.dynamicBackground === false) this.settings.dynamicBackground = 'static';
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }

    // ---------- Separate cache file ----------
    getCacheFilePath() {
        return normalizePath(`${this.manifest.dir}/cache.json`);
    }

    /**
     * Cache format (compact):
     *   { files: [notePath, ...],
     *     entries: { "<original sentence>": { t, l, s?, h?, f? } } }
     *   files  table of note paths - each path is stored once, entries point to it by index
     *   t      translated text, with «OBS_TR_n» placeholders where manual-translation /
     *          do-not-translate terms sit (filled from the CURRENT settings on every use)
     *   l      target language this entry was produced with (kept per entry)
     *   s      signature of the rules applied to the sentence (omitted when there are none)
     *   h      html-mode; only written when false (omitted = true)
     *   f      indexes into `files` of the notes using this sentence (omitted for image text)
     * In memory every entry has s, h and `files` (array of paths) filled in.
     */
    async loadCache() {
        const empty = () => ({ entries: {}, words: {}, fullFiles: {} });
        try {
            const raw = await this.app.vault.adapter.read(this.getCacheFilePath());
            const parsed = JSON.parse(raw);
            if (parsed && parsed.entries && typeof parsed.entries === 'object') {
                const table = Array.isArray(parsed.files) ? parsed.files : [];
                const hdrL = parsed.l ?? null;                 // header written by the earlier draft
                const hdrH = parsed.h === false ? false : true;
                for (const e of Object.values(parsed.entries)) {
                    if (Array.isArray(e.f)) e.files = e.f.map(i => table[i]).filter(Boolean);
                    else e.files = Array.isArray(e.files) ? e.files : [];
                    delete e.f;
                    if (typeof e.s !== 'string') e.s = '';
                    if (e.l === undefined) e.l = hdrL;
                    e.h = e.h === false ? false : hdrH;
                }
                // words: legacy format was 'lang|word' -> string; now -> { t, files }
                const words = {};
                for (const [k, w] of Object.entries(parsed.words || {})) {
                    if (typeof w === 'string') words[k] = { t: w, files: [] };
                    else if (w && typeof w.t === 'string') {
                        words[k] = { t: w.t, files: Array.isArray(w.f) ? w.f.map(i => table[i]).filter(Boolean) : [] };
                    }
                }
                return { entries: parsed.entries, words, fullFiles: parsed.fullFiles || {} };
            }
        } catch { /* fall through */ }
        return empty();
    }

    async saveCache(data) {
        try {
            const table = [];
            const index = new Map();
            const toIdx = (p) => {
                if (!index.has(p)) { index.set(p, table.length); table.push(p); }
                return index.get(p);
            };
            const entries = {};
            for (const [key, e] of Object.entries(data.entries)) {
                const o = { t: e.t, l: e.l };
                if (e.s) o.s = e.s;
                if (e.h === false) o.h = false;
                if (e.files && e.files.length) o.f = e.files.map(toIdx);
                entries[key] = o;
            }
            const words = {};
            for (const [key, w] of Object.entries(data.words || {})) {
                const o = { t: w.t };
                if (w.files && w.files.length) o.f = w.files.map(toIdx);
                words[key] = o;
            }
            const out = { files: table, entries, words, fullFiles: data.fullFiles || {} };
            await this.app.vault.adapter.write(this.getCacheFilePath(), JSON.stringify(out));
        } catch (e) {
            console.error('Failed to save translation cache:', e);
        }
    }

    // ---------- Image cache file (img-cache.json) ----------
    getImgCacheFilePath() {
        return normalizePath(`${this.manifest.dir}/img-cache.json`);
    }

    async loadImgCache() {
        try {
            const raw = await this.app.vault.adapter.read(this.getImgCacheFilePath());
            return JSON.parse(raw);
        } catch {
            return {};
        }
    }

    async saveImgCache(data) {
        try {
            await this.app.vault.adapter.write(this.getImgCacheFilePath(), JSON.stringify(data, null, 2));
        } catch (e) {
            console.error('Failed to save image translation cache:', e);
        }
    }

    // ---------- Timeout management ----------
    setSafeTimeout(fn, ms) {
        const id = setTimeout(() => {
            this.activeTimeouts.delete(id);
            fn();
        }, ms);
        this.activeTimeouts.add(id);
        return id;
    }

    clearAllTimeouts() {
        for (const id of this.activeTimeouts) clearTimeout(id);
        this.activeTimeouts.clear();
    }

    /**
     * Debounce whose timer is NOT tracked in activeTimeouts. cleanup() (called by every
     * reinitialize) clears activeTimeouts; if debounced jobs lived there, an edit of the open
     * note would cancel its own pending reconcile / cache save. flush() runs a pending call now.
     */
    debounce(func, wait) {
        let timeoutId = null;
        let pendingArgs = null;
        const fire = () => {
            if (timeoutId === null) return undefined;
            this.debounceTimers.delete(timeoutId);
            timeoutId = null;
            const args = pendingArgs;
            pendingArgs = null;
            return Promise.resolve(func.apply(this, args)).catch(err => console.error(err));
        };
        const debounced = (...args) => {
            if (timeoutId !== null) {
                clearTimeout(timeoutId);
                this.debounceTimers.delete(timeoutId);
            }
            pendingArgs = args;
            timeoutId = setTimeout(fire, wait);
            this.debounceTimers.add(timeoutId);
        };
        debounced.flush = fire;
        return debounced;
    }

    // ---------- Cleanup & reset ----------
    cleanup() {
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        if (this.mutationObserver) {
            this.mutationObserver.disconnect();
            this.mutationObserver = null;
        }
        if (this.currentView?.contentEl) {
            this.currentView.contentEl.removeEventListener('scroll', this.scrollHandler);
        }
        this.translationCache.clear();
        // originalContents is deliberately kept: restoreAllOriginals() (always called right after
        // cleanup) needs it to put the untranslated HTML back and clears it itself.
        this.visibleElements.clear();
        this.nearbyElements.clear();
        this.translationQueue = [];
        this.processing = false;
        this.imageQueue = [];
        this.imageProcessing = false;
        this.imageInFlight = new Set();
        this.clearAllTimeouts();
        // Remove all image overlays
        for (const wrapper of this.imageOverlays.values()) {
            this.unwrapImageOverlay(wrapper);
        }
        this.imageOverlays.clear();
        this.imageTranslationCache.clear();
        this.currentView = null;
        this.currentFile = null;
        this.currentMode = null;
        this.currentPreviewEl = null;
        this.cacheMissed = new WeakSet();
    }

    restoreAllOriginals() {
        for (const [el, originalHTML] of this.originalContents) {
            if (el && el.isConnected) {
                el.innerHTML = originalHTML;
                el.removeAttribute('dir');
                delete el.dataset.translated;
            }
        }
        this.originalContents.clear();
    }

    /**
     * Clears BOTH the persistent disk cache (img-cache.json, keyed by image
     * src URL — the thing that makes an already-translated image skip
     * retranslation forever, even across Obsidian restarts and plugin
     * updates, since it's checked before any translation logic runs) and
     * the in-memory caches/overlays for the current note, then immediately
     * re-scans so images are retranslated right away instead of requiring
     * a manual note switch.
     */
    /**
     * Opens a modal letting the user choose between clearing all cached images
     * or selecting specific ones to remove.
     */
    async clearImageTranslationCache() {
        new ClearImgCacheModal(this.app, this).open();
    }

    /** Internal: wipe the entire image cache and retranslate everything. */
    async _clearAllImgCache() {
        this.imgCache = {};
        await this.saveImgCache(this.imgCache);
        for (const wrapper of this.imageOverlays.values()) {
            this.unwrapImageOverlay(wrapper);
        }
        this.imageOverlays.clear();
        this.imageTranslationCache.clear();
        await this.reinitialize();
        new Notice('All image translation cache cleared.');
    }

    /** Internal: remove a specific set of src-keyed entries from the image cache. */
    async _clearImgCacheKeys(keys) {
        for (const k of keys) delete this.imgCache[k];
        await this.saveImgCache(this.imgCache);
        for (const [imgEl, wrapper] of this.imageOverlays.entries()) {
            if (keys.has(this.getImgCacheKey(imgEl))) {
                this.unwrapImageOverlay(wrapper);
                this.imageOverlays.delete(imgEl);
                this.imageTranslationCache.delete(imgEl);
            }
        }
        await this.reinitialize();
        new Notice(`Removed ${keys.size} cached image${keys.size !== 1 ? 's' : ''}.`);
    }

    shouldTranslate(file) {
        if (!file) return false;
        const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
        if (!frontmatter) return false;
        const translateKey = Object.keys(frontmatter).find(key => key.toLowerCase() === 'translate');
        if (!translateKey) return false;
        const val = frontmatter[translateKey];
        return val === true || val === 'true';
    }

    /**
     * Returns true if imgEl is the banner rendered by the Obsidian Banner
     * plugin. The plugin wraps the banner <img> in a container that carries
     * the .banner-image class, so we check the ancestor rather than the
     * element itself. This also means the same image URL used inside the
     * note body is correctly allowed through for translation.
     */
    isBannerImage(imgEl) {
        // The Obsidian Banner plugin renders the banner <img> inside a wrapper
        // element that carries the .banner-image class. Checking the ancestor is
        // both necessary (the class is on the wrapper, not the <img> itself) and
        // sufficient — it identifies the banner by its DOM position rather than
        // by src URL, so the same image used again inside the note body is not
        // incorrectly excluded from translation.
        return !!imgEl.closest('.banner-image');
    }

    /**
     * Active pane changed. Clicking the sidebar / outline / any non-note pane also fires this:
     * in that case the note on screen must stay exactly as it is (it used to be reset and
     * re-translated from the cache, which looked like the translation disappearing).
     */
    onActiveLeafChange() {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view) return;
        const previewEl = view.contentEl?.querySelector('.markdown-reading-view, .markdown-preview-view') ?? null;
        const file = view.file ?? this.app.workspace.getActiveFile();
        const same = this.currentView === view
            && this.currentFile && file && this.currentFile.path === file.path
            && this.currentMode === view.getMode()
            && this.currentPreviewEl && this.currentPreviewEl === previewEl && previewEl.isConnected;
        if (same) return;
        return this.reinitialize();
    }

    async reinitialize() {
        this.cleanup();
        this.restoreAllOriginals();

        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile || !this.shouldTranslate(activeFile)) { this.currentFile = null; return; }
        this.currentFile = activeFile;

        // "Translate in one time": translate + cache the entire note in the background.
        // Whatever is on screen is still handled by the normal path right away; both share
        // the same sentence cache, so nothing is requested twice.
        if (this.settings.translateAtOnce) this.startWholeFileTranslation(activeFile);

        const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!activeView || activeView.getMode() !== 'preview') return;

        this.currentView = activeView;
        const previewEl = activeView.contentEl.querySelector('.markdown-reading-view, .markdown-preview-view');
        if (!previewEl) return;
        this.currentMode = activeView.getMode();
        this.currentPreviewEl = previewEl;

        previewEl.addEventListener('scroll', this.scrollHandler);
        this.registerEvent({ unload: () => previewEl.removeEventListener('scroll', this.scrollHandler) });

        this.observer = new IntersectionObserver(
            (entries) => this.handleIntersection(entries),
            { root: previewEl, threshold: 0.01, rootMargin: `${this.settings.preloadDistance}px` }
        );

        this.mutationObserver = new MutationObserver((mutations) => {
            for (const mut of mutations) {
                if (mut.type === 'childList') {
                    this.observeTargets(previewEl);
                    // Sections re-rendered by Obsidian (resize, sidebar...): put the cached translation back
                    // right away, in the same turn, so there is no untranslated flash.
                    this.applyCachedElements(previewEl, this.settings.instantApplyCache);
                    break;
                }
            }
        });
        this.mutationObserver.observe(previewEl, { childList: true, subtree: true });

        this.observeTargets(previewEl);
        this.applyCachedElements(previewEl, this.settings.instantApplyCache);
        this.setSafeTimeout(() => this.preloadNearbyElements(), 100);
    }

    /**
     * Lightweight re-initialization triggered by layout-change events (sidebar
     * open/close, panel resize, splitter drag, etc.).
     *
     * Unlike reinitialize(), this does NOT tear down image overlays.
     * Removing and re-applying overlays on every layout-change is what caused
     * translated image captions to disappear whenever the sidebar was touched:
     *   1. layout-change fires → reinitialize() → cleanup() removes all overlays
     *      and clears imageTranslationCache.
     *   2. observeTargets() re-queues the raw <img> elements.
     *   3. applyImageOverlay() is async, so there is a visible gap where the
     *      image has no overlay at all.
     *   4. For cached images the disk-cache (imgCache) is checked, but
     *      applyImageOverlay still has to do async canvas/pixel work, so the
     *      gap is noticeable.
     *
     * Instead, for layout changes within the same note and view we:
     *   - Do nothing if the active file/view hasn't changed.
     *   - Fall back to a full reinitialize() only when the note or view really
     *     did change (e.g. the user switched notes via the sidebar).
     */
    async reinitializeLayout() {
        const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
        // Focus is in a side panel (file explorer, outline...): the note keeps its translation untouched.
        if (!activeView) return;
        const activeFile = activeView.file ?? this.app.workspace.getActiveFile();

        // If the file, view or mode is genuinely different, do a full reset.
        const sameFile = activeFile && this.currentFile && activeFile.path === this.currentFile.path;
        const sameView = this.currentView && activeView === this.currentView;

        if (!sameFile || !sameView || this.currentMode !== activeView.getMode()) {
            return this.reinitialize();
        }

        // Same note, same view — the layout just reflowed (sidebar toggled, panel
        // resized, etc.). Image overlays are still in the DOM and correct; we only
        // need to re-observe text targets in case new ones appeared, and re-seed
        // the ResizeObserver-driven --ati-h variable so font sizes stay accurate.
        const previewEl = activeView.contentEl.querySelector('.markdown-reading-view, .markdown-preview-view');
        if (!previewEl) return;

        // Re-observe text targets (harmless if already observed — the
        // IntersectionObserver deduplicates internally).
        if (this.observer) {
            this.observeTargets(previewEl);
        }

        // Update --ati-h on every wrapper so overlay font sizes reflect the
        // new rendered dimensions after the layout reflow.
        for (const [imgEl, wrapper] of this.imageOverlays) {
            if (wrapper.isConnected) {
                const h = wrapper.offsetHeight || imgEl.offsetHeight || 0;
                if (h > 0) wrapper.style.setProperty('--ati-h', h + 'px');
            }
        }
    }

    observeTargets(container) {
        const elements = container.querySelectorAll(this.targetSelectors);
        for (const el of elements) {
            if (!this.originalContents.has(el)) {
                // Never record translated HTML as the "original": that is what made the plugin
                // translate target-language text into the target language again.
                if (el.dataset.translated === 'true') continue;
                if (el.parentElement?.closest('[data-translated="true"]')) continue; // nested <p> inside a translated <li>/<blockquote>/<td>
                this.originalContents.set(el, el.innerHTML);
            }
            this.observer.observe(el);
        }
        // Observe images for translation if enabled.
        // Skip: already-wrapped images, banner image (.banner-image class or
        // frontmatter match), and images nested inside a targetSelector element
        // (those are re-queued by applyTranslation after innerHTML).
        if (this.settings.imageTranslationEnabled) {
            const images = container.querySelectorAll('img');
            for (const img of images) {
                if (this.imageOverlays.has(img)) continue;   // already translated
                if (this.imageInFlight.has(img)) continue;   // currently being translated
                if (this.imageQueue.includes(img)) continue; // already queued
                if (this.isBannerImage(img)) continue;
                if (img.closest(this.targetSelectors)) continue;
                this.observer.observe(img);
            }
        }
    }

    // ---------- IntersectionObserver ----------
    handleIntersection(entries) {
        for (const entry of entries) {
            const el = entry.target;
            // Handle image elements separately
            if (el.tagName === 'IMG') {
                if (entry.isIntersecting && this.settings.imageTranslationEnabled) {
                    this.queueImageTranslation(el);
                }
                continue;
            }
            if (entry.isIntersecting) {
                this.visibleElements.add(el);
                this.nearbyElements.delete(el);
                this.queueTranslation(el);
            } else {
                this.visibleElements.delete(el);
                const rect = entry.boundingClientRect;
                if (Math.abs(rect.top) < this.settings.preloadDistance) {
                    this.nearbyElements.add(el);
                    this.queueTranslation(el);
                } else {
                    this.nearbyElements.delete(el);
                    if (!this.settings.instantApplyCache) this.restoreOriginal(el);
                }
            }
        }
    }

    preloadNearbyElements() {
        const previewEl = this.currentView?.contentEl?.querySelector('.markdown-reading-view, .markdown-preview-view');
        if (!previewEl) return;

        const containerRect = previewEl.getBoundingClientRect();
        const scrollTop = previewEl.scrollTop;
        const viewportHeight = previewEl.clientHeight;

        const allElements = previewEl.querySelectorAll(this.targetSelectors);
        for (const el of allElements) {
            if (this.visibleElements.has(el) || this.translationQueue.includes(el) || this.translationCache.has(el)) continue;

            const elRect = el.getBoundingClientRect();
            const elTop = elRect.top - containerRect.top + scrollTop;
            const elBottom = elRect.bottom - containerRect.top + scrollTop;

            const isAbove = elBottom < scrollTop && elBottom > scrollTop - this.settings.preloadDistance;
            const isBelow = elTop > scrollTop + viewportHeight && elTop < scrollTop + viewportHeight + this.settings.preloadDistance;

            if (isAbove || isBelow) {
                this.nearbyElements.add(el);
                this.queueTranslation(el);
            }
        }
    }

    // ---------- Translation queue ----------
    queueTranslation(el) {
        if (this.translationCache.has(el)) {
            if (this.visibleElements.has(el)) this.applyTranslation(el, this.translationCache.get(el));
            return;
        }
        if (this.translationQueue.includes(el)) return;

        this.translationQueue.push(el);
        if (!this.processing) this.processQueue();
    }

    async processQueue() {
        if (this.processing) return;
        this.processing = true;

        while (this.translationQueue.length > 0) {
            const el = this.translationQueue.shift();
            if (!this.visibleElements.has(el) && !this.nearbyElements.has(el)) continue;

            if (this.translationCache.has(el)) {
                if (this.visibleElements.has(el)) this.applyTranslation(el, this.translationCache.get(el));
                continue;
            }

            // Fast path: everything is in the cache -> apply at once, no delays.
            const quick = this.translateElementFromCache(el);
            if (quick !== null) {
                this.translationCache.set(el, quick);
                if (this.visibleElements.has(el) && el.isConnected) this.applyTranslation(el, quick);
                continue;
            }

            try {
                const translatedHTML = await this.translateElement(el);
                this.translationCache.set(el, translatedHTML);
                if (this.visibleElements.has(el) && el.isConnected) {
                    this.applyTranslation(el, translatedHTML);
                }
            } catch (err) {
                console.error('Translation failed:', err);
            }

            if (this.translationQueue.length > 0) {
                await sleep(this.settings.translationDelay);
            }
        }
        this.processing = false;
    }

    // ---------- Image Translation ----------

    /**
     * Returns a stable cache key for an image element.
     * img.src (the DOM property) can be a blob: URL that changes on every
     * re-render. img.getAttribute('src') returns the raw attribute value
     * (vault path / app:// URL) which is stable across reinitializations,
     * so it is used as the persistent imgCache key instead.
     */
    getImgCacheKey(imgEl) {
        return imgEl.getAttribute('src') || imgEl.src || '';
    }

    async queueImageTranslation(imgEl) {
        if (this.imageOverlays.has(imgEl)) return; // already processed
        if (this.imageInFlight.has(imgEl)) return;  // currently being translated (async gap guard)

        // Banner images are filtered out at observation time (observeTargets +
        // applyTranslation re-queue both call isBannerImage). This is a final
        // safety net in case an image slips through (e.g. loaded after observe).
        if (this.isBannerImage(imgEl)) return;

        // Check in-memory cache first
        if (this.imageTranslationCache.has(imgEl)) {
            await this.applyImageOverlay(imgEl, this.imageTranslationCache.get(imgEl));
            return;
        }

        // Check persistent img-cache.json by stable src key
        const cacheKey = this.getImgCacheKey(imgEl);
        if (cacheKey && this.imgCache[cacheKey]) {
            const cached = this.imgCache[cacheKey];
            this.imageTranslationCache.set(imgEl, cached);
            await this.applyImageOverlay(imgEl, cached);
            return;
        }

        // Defer until image is loaded
        if (!imgEl.complete || imgEl.naturalWidth === 0) {
            imgEl.addEventListener('load', () => this.queueImageTranslation(imgEl), { once: true });
            return;
        }

        // Images run on their own queue (see processImageQueue), independent
        // of the text queue, so a slow image never blocks text queued after it.
        if (this.imageQueue.includes(imgEl)) return;
        this.imageQueue.push(imgEl);
        if (!this.imageProcessing) this.processImageQueue();
    }

    /**
     * Separate processing loop for images, running independently of
     * processQueue() (text). Both loops are driven by the same async event
     * loop and neither awaits the other, so a slow image translation (OCR +
     * AI translation + inpainting) no longer holds up text elements further
     * down the page — text keeps being translated and displayed while an
     * image is still in flight, instead of queueing up behind it.
     */
    async processImageQueue() {
        if (this.imageProcessing) return;
        this.imageProcessing = true;

        while (this.imageQueue.length > 0) {
            const imgEl = this.imageQueue.shift();
            if (!imgEl.isConnected) continue;
            if (this.imageOverlays.has(imgEl)) continue;
            this.imageInFlight.add(imgEl);
            try {
                const regions = await this.translateImage(imgEl);
                this.imageTranslationCache.set(imgEl, regions);
                // Persist to img-cache.json keyed by stable src attribute
                const cacheKey = this.getImgCacheKey(imgEl);
                if (cacheKey) {
                    this.imgCache[cacheKey] = regions;
                    this.saveImgCacheDebounced();
                }
                await this.applyImageOverlay(imgEl, regions);
            } catch (err) {
                console.error('Image translation failed:', err);
            } finally {
                this.imageInFlight.delete(imgEl);
            }
            if (this.imageQueue.length > 0) await sleep(this.settings.translationDelay);
        }
        this.imageProcessing = false;
    }

    /**
     * Convert an <img> to a base64 data URL via an off-screen canvas.
     * Returns null if the image is cross-origin and tainted.
     */
    /**
     * Translate text in an image.
     * Returns an array of { original, translated, x, y, w, h } region objects
     * (coordinates as fractions 0-1 of image dimensions), or [] if no text found.
     */
    async translateImage(imgEl) {
        const service = this.settings.imageTranslationService;
        const langName = this.getLanguageName(this.settings.targetLanguage);

        if (service === 'simple') {
            return await this.translateImageSimple(imgEl);
        }

        // Strip the data-URI prefix to get raw base64 for Gemini / Vision APIs
        const dataUri = await this.imgToBase64DataUri(imgEl);
        const base64 = dataUri.split(',')[1];

        if (service === 'gemini') {
            return await this.translateImageWithGemini(base64, langName);
        } else if (service === 'google-vision') {
            return await this.translateImageWithGoogleVision(base64, langName);
        }
        throw new Error(`Unknown image translation service: ${service}`);
    }

    /**
     * Returns true if `text` contains no letters in any script — i.e. it's
     * made up entirely of symbols, arrows, math operators, digits, or
     * punctuation (e.g. "→", "±", "50%", "©"). OCR/Vision frequently detect
     * a lone symbol like this as its own text region; there is nothing to
     * translate, and sending it to a translation API risks it being mangled
     * into something else even though it should stay untouched.
     */
    isSymbolOnlyText(text) {
        const trimmed = (text || '').trim();
        if (!trimmed) return true;
        return !/\p{L}/u.test(trimmed);
    }

    /**
     * Translate a single OCR'd line/block of image text. Routes through the
     * same translateSegment() pipeline used for regular page text, so manual
     * translation rules and "do not translate" terms apply exactly the same
     * way inside images as they do everywhere else. Symbol-only text (arrows,
     * operators, standalone punctuation) is left untouched instead of being
     * sent to the translation API.
     */
    async translateImageText(text) {
        if (this.isSymbolOnlyText(text)) return text;
        try {
            return await this.translateSegment(text, { noOwner: true });
        } catch (err) {
            console.warn('Image text translation failed, keeping original:', err);
            return text;
        }
    }

    // ---------- simple provider: OCR.space (helloworld key) + Google Translate ----------

    /**
     * Convert img to base64 string (data URI prefix included).
     * Canvas first; fetch fallback for vault-local images.
     */
    async imgToBase64DataUri(imgEl) {
        try {
            const canvas = document.createElement('canvas');
            canvas.width  = imgEl.naturalWidth  || imgEl.width  || 300;
            canvas.height = imgEl.naturalHeight || imgEl.height || 300;
            canvas.getContext('2d').drawImage(imgEl, 0, 0);
            return canvas.toDataURL('image/png'); // includes "data:image/png;base64," prefix
        } catch (_) { /* cross-origin taint - fall through */ }
        const resp = await fetch(imgEl.src);
        if (!resp.ok) throw new Error(`Image fetch failed: ${resp.status}`);
        const blob = await resp.blob();
        return await new Promise((res, rej) => {
            const reader = new FileReader();
            reader.onload  = () => res(reader.result);
            reader.onerror = () => rej(new Error('FileReader failed'));
            reader.readAsDataURL(blob);
        });
    }

    /**
     * Full pipeline:
     *   OCR       - OCR.space  (https://api.ocr.space/parse/image)
     *               simple public "helloworld" key — no registration needed.
     *               500 req/day per IP. Returns line+word bounding boxes.
     *   Translate - Same service as normal text (Google Translate by default)
     *               Completely simple, no key, CORS-enabled,
     *               5,000 chars/day per IP.
     */
    async translateImageSimple(imgEl) {
        // Step 1: OCR via OCR.space with public demo key
        const dataUri = await this.imgToBase64DataUri(imgEl);

        const form = new FormData();
        form.append('base64Image', dataUri);
        form.append('isOverlayRequired', 'true');
        form.append('OCREngine', '2');      // Engine 2: best balance, auto-detects language
        form.append('detectOrientation', 'true');

        const ocrResp = await fetch('https://api.ocr.space/parse/image', {
            method: 'POST',
            headers: { apikey: 'helloworld' },
            body: form
        });
        if (!ocrResp.ok) throw new Error(`OCR.space error: ${ocrResp.status}`);
        const ocrData = await ocrResp.json();

        if (ocrData.IsErroredOnProcessing) {
            throw new Error(`OCR.space: ${ocrData.ErrorMessage || 'OCR failed'}`);
        }

        // OCR.space returns Lines[], each Line has Words[]
        // Words have: WordText, Left, Top, Width, Height (pixels)
        const page = ocrData.ParsedResults?.[0];
        if (!page || page.FileParseExitCode !== 1) return [];
        const lines = page.TextOverlay?.Lines;
        if (!lines || lines.length === 0) return [];

        const imgW = imgEl.naturalWidth  || imgEl.width  || 1;
        const imgH = imgEl.naturalHeight || imgEl.height || 1;

        // Step 2: build a geometry+text descriptor per OCR line — no
        // translation yet. OCR.space only gives us line-level data, so we
        // group adjacent lines into paragraphs ourselves before translating.
        const rawLines = [];
        for (const line of lines) {
            const words = line.Words || [];
            if (words.length === 0) continue;
            const lineText = words.map(w => w.WordText).join(' ').trim();
            if (!lineText) continue;

            const left   = Math.min(...words.map(w => w.Left));
            const top    = Math.min(...words.map(w => w.Top));
            const right  = Math.max(...words.map(w => w.Left + w.Width));
            const bottom = Math.max(...words.map(w => w.Top  + w.Height));

            // Estimate font size as a fraction of image height from the line bounding box.
            // Bold heuristic: if the average word height is > 60% of the average word width,
            // it is likely bold (taller-than-wide stroke ratio typical of bold type).
            const avgWordW = words.reduce((s, w) => s + w.Width, 0) / words.length;
            const avgWordH = words.reduce((s, w) => s + w.Height, 0) / words.length;

            rawLines.push({
                text: lineText,
                x: left           / imgW,
                y: top            / imgH,
                w: (right - left) / imgW,
                h: (bottom - top) / imgH,
                fontSize: (bottom - top) / imgH,
                bold: avgWordH > 0 && (avgWordH / avgWordW) > 0.6,
            });
        }

        // Step 3: group lines that make up one paragraph so the whole
        // paragraph can be translated together as a single coherent unit —
        // preserving sentence flow and context across line breaks — instead
        // of translating each line in isolation. A line that stands apart
        // (heading, caption, isolated label) stays its own single-line group.
        const groups = this.groupIntoParagraphs(rawLines);

        // Step 4: translate each group once and build its merged region
        const results = [];
        for (const group of groups) {
            const mergedText = group.map(l => l.text).join(' ').trim();
            if (!mergedText) continue;

            const translated = await this.translateImageText(mergedText);

            const x = Math.min(...group.map(l => l.x));
            const y = Math.min(...group.map(l => l.y));
            const right  = Math.max(...group.map(l => l.x + l.w));
            const bottom = Math.max(...group.map(l => l.y + l.h));

            results.push({
                original:   mergedText,
                translated: translated,
                x, y,
                w: right - x,
                h: bottom - y,
                fontSize: this.medianOf(group.map(l => l.fontSize)),
                bold:     group[0].bold,
                color:    null, // resolved later in applyImageOverlay via pixel simpling
            });
            await sleep(60);
        }
        return results;
    }

    async translateImageWithGemini(base64, langName) {
        if (!this.settings.geminiApiKey) throw new Error('Gemini API key not configured');

        const model = this.settings.geminiModel || 'gemini-2.5-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.settings.geminiApiKey}`;

        // NOTE: Gemini is used here purely for OCR + layout/style detection
        // (original text, position, color, weight, font size) — NOT for the
        // actual translation. Translation happens afterward via
        // translateImageText()/translateSegment(), the same pipeline every
        // other translation path uses. This guarantees manual translation
        // rules and "do not translate" terms are honored consistently,
        // instead of depending on an image-specific AI prompt to obey them.
        const prompt = `You are a professional OCR text extractor.
Examine this image and find ALL visible text (signs, labels, captions, UI text, handwriting, etc.), EXCEPT standalone symbols, arrows, or mathematical operators with no accompanying words (e.g. a lone "→", "±", "×") — skip those entirely, they are not text to extract.
If the image contains multiple distinct paragraphs of body text — even ones sitting close together in the same column with no large gap between them — treat each paragraph as its OWN separate region. Never merge two or more paragraphs into a single region's "original" text.
For each distinct text region, return a JSON object with these fields:
  - "original": the exact original text as it appears in the image, transcribed verbatim (do NOT translate it here)
  - "x": left edge of the text region as a fraction of image width (0.0 to 1.0). Be precise — measure the actual left edge of the text's ink, not an approximate or padded box.
  - "y": top edge of the text region as a fraction of image height (0.0 to 1.0). Be precise — measure the actual top edge of the text's ink.
  - "w": width of the text region as a fraction of image width (0.0 to 1.0), tightly matching the text's actual rightmost extent.
  - "h": height of the text region as a fraction of image height (0.0 to 1.0), tightly matching the text's actual bottom extent.
  - "color": the approximate hex color of the text (e.g. "#ffffff", "#000000", "#ff0000"). Simple the dominant text stroke color.
  - "bold": true if the text appears bold/heavy weight, false otherwise
  - "fontSize": estimated font size relative to image height as a fraction (0.0 to 1.0), e.g. 0.05 for text that is 5% of the image height

Return ONLY a JSON array of these objects. If no text is found, return [].
Example: [{"original":"Hello","x":0.1,"y":0.05,"w":0.4,"h":0.08,"color":"#ffffff","bold":true,"fontSize":0.06}]`;

        const body = {
            contents: [{
                parts: [
                    { inline_data: { mime_type: 'image/png', data: base64 } },
                    { text: prompt }
                ]
            }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 4096 }
        };

        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (!resp.ok) {
            const err = await resp.text();
            throw new Error(`Gemini image API error: ${resp.status} – ${err}`);
        }

        const data = await resp.json();
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const clean = raw.replace(/```json|```/g, '').trim();
        const rawRegions = JSON.parse(clean).filter(r => r && typeof r.original === 'string' && r.original.trim());

        // Group lines that make up one paragraph so the whole paragraph gets
        // translated together as a single coherent unit — preserving
        // sentence flow and context across line breaks — rather than each
        // line being translated in isolation. This also acts as a safety
        // net if Gemini's own OCR happened to split one paragraph into
        // several line-level regions despite the prompt's instruction above.
        const groups = this.groupIntoParagraphs(rawRegions);

        const regions = [];
        for (const group of groups) {
            const mergedText = group.map(r => r.original).join(' ').trim();
            if (!mergedText) continue;

            // Translate through the shared pipeline (applies manual rules /
            // DNT / symbol filtering) rather than trusting an inline
            // translation from the vision model.
            const translated = await this.translateImageText(mergedText);

            const x = Math.min(...group.map(r => r.x));
            const y = Math.min(...group.map(r => r.y));
            const right  = Math.max(...group.map(r => r.x + r.w));
            const bottom = Math.max(...group.map(r => r.y + r.h));
            const sizes = group.map(r => r.fontSize).filter(f => typeof f === 'number' && f > 0);

            regions.push({
                original: mergedText,
                translated,
                x, y,
                w: right - x,
                h: bottom - y,
                fontSize: sizes.length ? this.medianOf(sizes) : group[0].fontSize,
                bold:  group[0].bold,
                color: group[0].color,
            });
        }
        return regions;
    }

    async translateImageWithGoogleVision(base64, langName) {
        const visionKey = this.settings.googleVisionApiKey;
        if (!visionKey) throw new Error('Google Vision API key not configured');

        // Step 1: OCR with Google Vision
        const visionUrl = `https://vision.googleapis.com/v1/images:annotate?key=${visionKey}`;
        const visionBody = {
            requests: [{
                image: { content: base64 },
                features: [{ type: 'DOCUMENT_TEXT_DETECTION' }]
            }]
        };

        const visionResp = await fetch(visionUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(visionBody)
        });

        if (!visionResp.ok) {
            const err = await visionResp.text();
            throw new Error(`Google Vision error: ${visionResp.status} – ${err}`);
        }

        const visionData = await visionResp.json();
        const blocks = visionData.responses?.[0]?.fullTextAnnotation?.pages?.[0]?.blocks;
        if (!blocks || blocks.length === 0) return [];

        // Get image dimensions from the first page
        const page = visionData.responses?.[0]?.fullTextAnnotation?.pages?.[0];
        const imgW = page?.width || 1;
        const imgH = page?.height || 1;

        // Step 2: translate each PARAGRAPH's text — not each block. A Vision
        // "block" can span multiple distinct paragraphs (very common in dense
        // article body text with no big gap between them), which would merge
        // separate paragraphs into one oversized region with one flattened,
        // concatenated string. Vision exposes a bounding box per paragraph
        // too, so we use that as the actual region unit instead.
        const results = [];
        for (const block of blocks) {
            for (const paragraph of (block.paragraphs || [])) {
                const words = paragraph.words || [];
                const paraText = words
                    .map(w => w.symbols?.map(s => s.text).join('') ?? '')
                    .join(' ')
                    .trim();
                if (!paraText) continue;

                const vs = paragraph.boundingBox?.vertices || [];
                if (vs.length < 4) continue;

                const xs = vs.map(v => v.x || 0);
                const ys = vs.map(v => v.y || 0);
                const bx = Math.min(...xs), by = Math.min(...ys);
                const bw = Math.max(...xs) - bx;
                const bh = Math.max(...ys) - by;

                const translated = await this.translateImageText(paraText);

                // Derive font size from the average INDIVIDUAL WORD height,
                // not the paragraph box height — a paragraph can legitimately
                // span several original lines, and using the whole box's
                // height would wildly overestimate the actual glyph size.
                let avgH = 0, avgW = 0;
                if (words.length > 0) {
                    avgH = words.reduce((s, w) => {
                        const ys2 = (w.boundingBox?.vertices || []).map(v => v.y || 0);
                        return s + (Math.max(...ys2) - Math.min(...ys2));
                    }, 0) / words.length;
                    avgW = words.reduce((s, w) => {
                        const xs2 = (w.boundingBox?.vertices || []).map(v => v.x || 0);
                        return s + (Math.max(...xs2) - Math.min(...xs2));
                    }, 0) / words.length;
                }
                const fontSizeFrac = (avgH > 0 ? avgH : bh) / imgH;
                const boldEstimate = avgH > 0 && avgW > 0 && (avgH / avgW) > 0.6;

                results.push({
                    original: paraText,
                    translated,
                    x: bx / imgW,
                    y: by / imgH,
                    w: bw / imgW,
                    h: bh / imgH,
                    fontSize: fontSizeFrac,
                    bold: boldEstimate,
                    color: null, // resolved later in applyImageOverlay via pixel simpling
                });
                await sleep(80);
            }
        }
        return results;
    }

    /**
     * Simple the dominant text (foreground) color from a region of the image.
     * Strategy: fetch a small canvas of the region, compute the two most common
     * "poles" of color (darkest cluster vs lightest cluster via luminance split),
     * then return whichever cluster's average is more saturated/distinct vs. the
     * background (i.e. the smaller cluster if the region has clear foreground text).
     * Falls back to '#000000' on CORS failure.
     * Returns a CSS hex string like '#1a2b3c'.
     */
    async simpleTextColor(imgEl, region) {
        try {
            const resp = await fetch(imgEl.src);
            if (!resp.ok) throw new Error('fetch failed');
            const blob = await resp.blob();
            const bitmap = await createImageBitmap(blob);

            const iw = bitmap.width;
            const ih = bitmap.height;
            const px = Math.round(region.x * iw);
            const py = Math.round(region.y * ih);
            const pw = Math.max(1, Math.round(region.w * iw));
            const ph = Math.max(1, Math.round(region.h * ih));

            // Down-simple to at most 20×20 for speed
            const sw = Math.min(pw, 20);
            const sh = Math.min(ph, 20);
            const sc = document.createElement('canvas');
            sc.width = sw; sc.height = sh;
            const sctx = sc.getContext('2d');
            sctx.drawImage(bitmap, px, py, pw, ph, 0, 0, sw, sh);
            bitmap.close();

            const data = sctx.getImageData(0, 0, sw, sh).data;
            let darkR = 0, darkG = 0, darkB = 0, darkN = 0;
            let lightR = 0, lightG = 0, lightB = 0, lightN = 0;

            for (let i = 0; i < data.length; i += 4) {
                const r = data[i], g = data[i+1], b = data[i+2];
                const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                if (lum < 0.5) { darkR += r; darkG += g; darkB += b; darkN++; }
                else           { lightR += r; lightG += g; lightB += b; lightN++; }
            }

            // The "text" cluster is the minority cluster (smaller count = foreground strokes)
            // unless one cluster is near-empty, in which case pick the other.
            let r, g, b;
            if (darkN === 0) {
                r = lightR/lightN|0; g = lightG/lightN|0; b = lightB/lightN|0;
            } else if (lightN === 0) {
                r = darkR/darkN|0; g = darkG/darkN|0; b = darkB/darkN|0;
            } else if (darkN <= lightN) {
                // Dark text on light background
                r = darkR/darkN|0; g = darkG/darkN|0; b = darkB/darkN|0;
            } else {
                // Light text on dark background
                r = lightR/lightN|0; g = lightG/lightN|0; b = lightB/lightN|0;
            }

            return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
        } catch (_) {
            return '#000000';
        }
    }

    /**
     * Solid mode: estimate the background color of a text region by sampling
     * pixels from a border ring OUTSIDE the OCR bounding box.
     * Returns { avgR, avgG, avgB } or null on failure.
     *
     * Uses per-channel median so stray ink/fringe pixels can't pull the result
     * toward black. OFFSET skips the immediate anti-aliasing fringe zone;
     * BORDER is the ring thickness sampled beyond that.
     */
    async sampleBackgroundColor(imgEl, region) {
        try {
            const resp = await fetch(imgEl.src);
            if (!resp.ok) throw new Error(`fetch failed: ${resp.status}`);
            const blob = await resp.blob();
            const bitmap = await createImageBitmap(blob);

            const iw = bitmap.width;
            const ih = bitmap.height;
            const px = Math.round(region.x * iw);
            const py = Math.round(region.y * ih);
            const pw = Math.max(1, Math.round(region.w * iw));
            const ph = Math.max(1, Math.round(region.h * ih));

            const src = document.createElement('canvas');
            src.width = iw; src.height = ih;
            const sctx = src.getContext('2d');
            sctx.drawImage(bitmap, 0, 0);
            bitmap.close();
            const srcData = sctx.getImageData(0, 0, iw, ih).data;

            const getPixel = (x, y) => {
                const cx = Math.max(0, Math.min(iw - 1, Math.round(x)));
                const cy = Math.max(0, Math.min(ih - 1, Math.round(y)));
                const i = (cy * iw + cx) * 4;
                return [srcData[i], srcData[i+1], srcData[i+2]];
            };

            const OFFSET = 4, BORDER = 6, STEP = 2;
            const allR = [], allG = [], allB = [];

            for (let col = 0; col < pw; col += STEP) {
                const ix = px + col;
                for (let d = OFFSET + 1; d <= OFFSET + BORDER; d++) {
                    const [r,g,b] = getPixel(ix, py - d);
                    allR.push(r); allG.push(g); allB.push(b);
                    const [r2,g2,b2] = getPixel(ix, py + ph - 1 + d);
                    allR.push(r2); allG.push(g2); allB.push(b2);
                }
            }
            for (let row = 0; row < ph; row += STEP) {
                const iy = py + row;
                for (let d = OFFSET + 1; d <= OFFSET + BORDER; d++) {
                    const [r,g,b] = getPixel(px - d, iy);
                    allR.push(r); allG.push(g); allB.push(b);
                    const [r2,g2,b2] = getPixel(px + pw - 1 + d, iy);
                    allR.push(r2); allG.push(g2); allB.push(b2);
                }
            }

            if (allR.length === 0) return null;

            const median = (arr) => {
                const s = [...arr].sort((a, b) => a - b);
                const mid = s.length >> 1;
                return s.length % 2 ? s[mid] : (s[mid-1] + s[mid]) >> 1;
            };

            return { avgR: median(allR), avgG: median(allG), avgB: median(allB) };
        } catch (_) {
            return null;
        }
    }

    /**
     * Inpaint the text region by simpling a border ring of pixels around the
     * box from the original image, then bilinearly interpolating across the
     * interior — reconstructing what the background likely looks like without
     * the text.  Returns { dataUrl, avgR, avgG, avgB } or null on CORS failure.
     *
     * Steps:
     *  1. Draw the full image onto a scratch canvas to read raw pixel data.
     *  2. For each output pixel (u, v) inside the region, compute its distance-
     *     weighted blend of the four nearest border simples:
     *       left edge  → column px-1, same row interpolated to region height
     *       right edge → column px+pw, same row
     *       top edge   → row py-1, same column interpolated to region width
     *       bottom edge→ row py+ph, same column
     *     Weights are 1/distance so nearer edges dominate.
     *  3. Paint the blended colour into an output canvas and export as PNG.
     *  4. Also compute the average of the blended result for text-contrast use.
     */
    async inpaintRegion(imgEl, region) {
        try {
            // Fetch raw image bytes via fetch() to avoid the CORS canvas-taint that
            // occurs when drawing an app:// <img> element directly. createImageBitmap
            // from a Blob is not tainted, so getImageData works freely.
            const resp = await fetch(imgEl.src);
            if (!resp.ok) throw new Error(`fetch failed: ${resp.status}`);
            const blob = await resp.blob();
            const bitmap = await createImageBitmap(blob);

            const iw = bitmap.width;
            const ih = bitmap.height;

            // Region in pixel coords, clamped to image bounds.
            // OFFSET skips the pixels immediately outside the OCR/Vision bounding
            // box — those very often still contain anti-aliased text-ink fringe,
            // since detected bounding boxes are rarely pixel-perfect around glyph
            // edges. BORDER is the thickness of the ring simpled beyond that gap.
            const OFFSET = 2;
            const BORDER = 5; // px ring thickness to simple for better colour accuracy
            const px = Math.round(region.x * iw);
            const py = Math.round(region.y * ih);
            const pw = Math.max(1, Math.round(region.w * iw));
            const ph = Math.max(1, Math.round(region.h * ih));

            // --- Step 1: draw bitmap (not the <img> element) into a scratch canvas ---
            const src = document.createElement('canvas');
            src.width  = iw;
            src.height = ih;
            const sctx = src.getContext('2d');
            sctx.drawImage(bitmap, 0, 0);
            bitmap.close();
            const srcData = sctx.getImageData(0, 0, iw, ih).data;

            // Helper: simple a clamped pixel from the source image
            const srcPx = (x, y) => {
                const cx = Math.max(0, Math.min(iw - 1, Math.round(x)));
                const cy = Math.max(0, Math.min(ih - 1, Math.round(y)));
                const i  = (cy * iw + cx) * 4;
                return [srcData[i], srcData[i+1], srcData[i+2]];
            };

            // Helper: median of a small numeric array — robust to the 1-2
            // outlier pixels (stray dark ink / anti-aliasing) that a plain
            // average would let bleed into the reconstructed background.
            const median = (arr) => {
                const s = [...arr].sort((a, b) => a - b);
                const mid = s.length >> 1;
                return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
            };

            // Helper: robust colour estimate for a set of [r,g,b] simples —
            // per-channel MEDIAN rather than mean, so a minority of dark
            // ink/fringe pixels caught in the ring can't drag the whole strip
            // (and therefore a whole interpolated row/column) toward black.
            const robustColor = (simples) => {
                const rs = simples.map(s => s[0]);
                const gs = simples.map(s => s[1]);
                const bs = simples.map(s => s[2]);
                return [median(rs), median(gs), median(bs)];
            };

            // --- Step 2: pre-simple the four border strips ---
            // Each strip is an array of [r,g,b] — the per-channel median over a
            // ring of thickness BORDER, starting OFFSET pixels out from the box.
            // leftStrip[row]   = robust colour of columns [px-OFFSET-BORDER .. px-OFFSET-1] at that row
            // rightStrip[row]  = robust colour of columns [px+pw+OFFSET .. px+pw+OFFSET+BORDER-1] at that row
            // topStrip[col]    = robust colour of rows    [py-OFFSET-BORDER .. py-OFFSET-1] at that col
            // bottomStrip[col] = robust colour of rows    [py+ph+OFFSET .. py+ph+OFFSET+BORDER-1] at that col
            const leftStrip   = new Array(ph);
            const rightStrip  = new Array(ph);
            const topStrip    = new Array(pw);
            const bottomStrip = new Array(pw);

            for (let row = 0; row < ph; row++) {
                const iy = py + row;
                const lSimples = [], rSimples = [];
                for (let d = OFFSET + 1; d <= OFFSET + BORDER; d++) {
                    lSimples.push(srcPx(px - d, iy));
                    rSimples.push(srcPx(px + pw - 1 + d, iy));
                }
                leftStrip[row]  = robustColor(lSimples);
                rightStrip[row] = robustColor(rSimples);
            }
            for (let col = 0; col < pw; col++) {
                const ix = px + col;
                const tSimples = [], bSimples = [];
                for (let d = OFFSET + 1; d <= OFFSET + BORDER; d++) {
                    tSimples.push(srcPx(ix, py - d));
                    bSimples.push(srcPx(ix, py + ph - 1 + d));
                }
                topStrip[col]    = robustColor(tSimples);
                bottomStrip[col] = robustColor(bSimples);
            }

            // --- Step 3: for each interior pixel, blend the four edge estimates ---
            const out = document.createElement('canvas');
            out.width  = pw;
            out.height = ph;
            const octx = out.getContext('2d');
            const outImg = octx.createImageData(pw, ph);
            const od = outImg.data;

            let sumR = 0, sumG = 0, sumB = 0;

            for (let row = 0; row < ph; row++) {
                // Normalised position 0..1 along height
                const tv = row / Math.max(ph - 1, 1);

                for (let col = 0; col < pw; col++) {
                    const tu = col / Math.max(pw - 1, 1);

                    // Distance from each edge (in pixels, min 0.5 to avoid /0)
                    const dL = Math.max(0.5, col);
                    const dR = Math.max(0.5, pw - 1 - col);
                    const dT = Math.max(0.5, row);
                    const dB = Math.max(0.5, ph - 1 - row);

                    // Interpolate along each strip to the pixel's perpendicular position
                    // Left/right strips indexed by row; top/bottom by col — already aligned.
                    const [lR,lG,lB] = leftStrip[row];
                    const [rR,rG,rB] = rightStrip[row];
                    const [tR,tG,tB] = topStrip[col];
                    const [bR,bG,bB] = bottomStrip[col];

                    // Inverse-distance weights
                    const wL = 1/dL, wR = 1/dR, wT = 1/dT, wB = 1/dB;
                    const wSum = wL + wR + wT + wB;

                    const blendR = (lR*wL + rR*wR + tR*wT + bR*wB) / wSum;
                    const blendG = (lG*wL + rG*wR + tG*wT + bG*wB) / wSum;
                    const blendB = (lB*wL + rB*wR + tB*wT + bB*wB) / wSum;

                    const i = (row * pw + col) * 4;
                    od[i]   = Math.round(blendR);
                    od[i+1] = Math.round(blendG);
                    od[i+2] = Math.round(blendB);
                    od[i+3] = 255;

                    sumR += blendR; sumG += blendG; sumB += blendB;
                }
            }

            octx.putImageData(outImg, 0, 0);

            const total = pw * ph;
            const avgR = Math.round(sumR / total);
            const avgG = Math.round(sumG / total);
            const avgB = Math.round(sumB / total);

            return { dataUrl: out.toDataURL('image/png'), avgR, avgG, avgB };
        } catch (e) {
            return null; // CORS-tainted canvas or other error
        }
    }

    /**
     * Given average RGB values of the inpainted background, return '#000000'
     * or '#ffffff' for maximum text legibility (perceived luminance formula).
     */
    contrastTextColor(r, g, b) {
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance > 0.5 ? '#000000' : '#ffffff';
    }

    /**
     * Median of a numeric array. Used whenever several lines' individual
     * measurements (font size, etc.) need to collapse into one
     * representative value for a merged group.
     */
    medianOf(numbers) {
        const s = [...numbers].sort((a, b) => a - b);
        const mid = s.length >> 1;
        return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
    }

    /**
     * Groups nearby, similarly-sized, horizontally-aligned items into visual
     * "paragraphs" using geometry alone (x, y, w, h, fontSize). Used both to
     * decide which OCR'd lines should be merged and translated together as
     * one paragraph — preserving sentence flow and context across line
     * breaks, instead of translating each line in isolation — and to keep a
     * rendered paragraph's line-to-line font size consistent.
     *
     * Distances are judged relative to font size rather than with a fixed
     * pixel/fraction cutoff: normal single-line spacing (top-of-line to
     * top-of-next-line) is consistently around 1.2-1.6x the font size
     * across ordinary typography, while an actual paragraph break (blank
     * line, heading margin, or a genuinely separate element) is reliably
     * larger than that. Sizes are compared with a generous tolerance
     * because OCR's "ink height" for a line — the only font-size proxy
     * available — varies noticeably line to line just from which letters
     * happen to appear (a line with descenders like "g"/"y"/"p" measures
     * taller than one without, at the exact same real font size).
     *
     * Returns an array of groups, each an array of the original input
     * objects in reading order. An item that doesn't cluster with any
     * neighbor — including standalone headings, captions, or labels — comes
     * back as its own one-item group.
     */
    groupIntoParagraphs(items) {
        if (items.length === 0) return [];
        if (items.length === 1) return [[items[0]]];

        // Work in reading order (top-to-bottom, then left-to-right) rather
        // than trusting whatever order the caller/service provided.
        const ordered = [...items].sort((a, b) => (a.y - b.y) || (a.x - b.x));

        const groups = [];
        let current = [ordered[0]];

        for (let i = 1; i < ordered.length; i++) {
            const prev = ordered[i - 1];
            const cur = ordered[i];

            // Top-to-top spacing, not the gap between ink boxes: the gap
            // between tight OCR ink boxes is itself noisy (it shrinks or
            // grows with ascender/descender content) and, worked through
            // typical line-height ratios, is frequently AS LARGE as the ink
            // height itself for perfectly normal single-spaced text — a
            // fixed small multiplier on it wrongly rejects ordinary lines.
            const topToTop = cur.y - prev.y;
            const prevSize = (typeof prev.fontSize === 'number' && prev.fontSize > 0) ? prev.fontSize : prev.h;
            const curSize  = (typeof cur.fontSize  === 'number' && cur.fontSize  > 0) ? cur.fontSize  : cur.h;
            const avgSize = (prevSize + curSize) / 2;
            // A continuation line must start *below* the previous line by at
            // least ~30% of a line-height. Items at nearly the same Y are
            // side-by-side columns (same visual row), not stacked paragraph
            // lines — merging them is what caused separate captions/columns
            // to be concatenated into one translated block.
            const sufficientlyBelow = avgSize > 0 && topToTop > avgSize * 0.3;
            const closelyStacked = sufficientlyBelow && topToTop < avgSize * 2.0;

            const haveSizes = prevSize > 0 && curSize > 0;
            const sizeRatio = haveSizes ? curSize / prevSize : 1;
            const sizesMatch = !haveSizes || (sizeRatio > 0.55 && sizeRatio < 1.8); // generous — absorbs ink-height noise, still catches a real heading-vs-body jump

            // Require horizontal overlap too, so two unrelated columns
            // sitting at the same height don't get merged just because
            // their y-ranges are close (small tolerance for ordinary jitter).
            const xOverlap = Math.min(cur.x + cur.w, prev.x + prev.w) - Math.max(cur.x, prev.x);
            const horizontallyAligned = xOverlap > 0.01; // require actual overlap, not just nearness

            if (closelyStacked && sizesMatch && horizontallyAligned) {
                current.push(cur);
            } else {
                groups.push(current);
                current = [cur];
            }
        }
        groups.push(current);
        return groups;
    }

    /**
     * Gives every line within a detected paragraph the same font size (the
     * group's median), so translated running text doesn't visually jump in
     * size from one line to the next. A region is left with its own
     * individually-estimated size whenever it sits apart from its
     * neighbors: a bigger vertical gap, a different horizontal column, or a
     * font size that's clearly different (e.g. a heading above body text).
     */
    normalizeParagraphFontSizes(regions) {
        const sized = regions.filter(r => typeof r.fontSize === 'number' && r.fontSize > 0);
        if (sized.length < 2) return;

        const groups = this.groupIntoParagraphs(sized);

        // Snap every line in a multi-line group to the group's median font
        // size. Solo regions (including standalone headings) are untouched.
        for (const group of groups) {
            if (group.length < 2) continue;
            const median = this.medianOf(group.map(r => r.fontSize));
            for (const r of group) r.fontSize = median;
        }
    }

    /**
     * Finds the largest font size (down to a minimum readable floor) at
     * which `text` fits inside a box of `boxWidthPx` x `boxHeightPx`,
     * wrapping across multiple lines if needed. This is what stops a
     * translation that's much longer than the original text (very common —
     * translations often run 20-40%+ longer) from overflowing its box and
     * spilling into a neighboring text region.
     *
     * Uses per-word wrapping for space-delimited scripts, and per-character
     * wrapping for scripts like Chinese/Japanese that don't use spaces
     * between words (detected heuristically from average "word" length).
     */
    fitFontSizeToBox(text, boxWidthPx, boxHeightPx, startingFontPx, bold) {
        if (!text || !boxWidthPx || !boxHeightPx) return startingFontPx;

        const canvas = this._measureCanvas || (this._measureCanvas = document.createElement('canvas'));
        const ctx = canvas.getContext('2d');
        const minFont = 8;

        // Detect RTL/Arabic scripts — Arabic, Hebrew, Persian, Urdu
        // These scripts must never be broken mid-word (word-break:normal),
        // so we always split only on whitespace, never per-character.
        const hasRtlChars = /[\u0600-\u06FF\u0590-\u05FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);

        const words = text.split(/\s+/).filter(Boolean);
        const compact = text.replace(/\s+/g, '');
        const avgWordLen = words.length ? compact.length / words.length : 0;
        // No-space scripts (CJK etc.) wrap at any character, not just spaces.
        // But never do per-char wrapping for RTL scripts (Arabic, Hebrew etc.)
        const perChar = !hasRtlChars && avgWordLen > 6;
        const units = perChar ? [...compact] : words;
        const joiner = perChar ? '' : ' ';

        const fits = (size) => {
            ctx.font = `${bold ? '700' : '400'} ${size}px sans-serif`;
            const joinerWidth = joiner ? ctx.measureText(joiner).width : 0;
            let lines = 1, lineWidth = 0;
            for (const unit of units) {
                const uWidth = ctx.measureText(unit).width;
                const addWidth = (lineWidth > 0 ? joinerWidth : 0) + uWidth;
                if (lineWidth > 0 && lineWidth + addWidth > boxWidthPx) {
                    lines++;
                    lineWidth = uWidth;
                } else {
                    lineWidth += addWidth;
                }
            }
            const totalHeight = lines * size * 1.25; // matches overlay's line-height:1.25
            return totalHeight <= boxHeightPx * 1.0; // no extra tolerance — stay within box
        };

        let fontPx = Math.max(minFont, Math.min(startingFontPx, 72));

        if (fits(fontPx)) {
            // There is room to grow — scale up until we no longer fit, then
            // step back one to stay inside the box. This handles the case where
            // the translated text is shorter than the original (very common for
            // compact target scripts like Arabic, Chinese, etc.) and ensures the
            // rendered font matches the original visual size instead of staying
            // stuck at the OCR-estimated floor.
            const maxFont = 72;
            while (fontPx < maxFont && fits(fontPx + 1)) fontPx += 1;
        } else {
            // Text overflows at startingFontPx — shrink until it fits.
            while (fontPx > minFont && !fits(fontPx)) fontPx -= 1;
        }

        return fontPx;
    }

    /**
     * Wrap the image in a relative-positioned container and render
     * Google-Lens-style overlay blocks for each translated region.
     *
     * Each overlay background is the EXACT pixels from the original image
     * (captured via canvas → data-URL), fully opaque, with translated
     * text drawn on top in a contrasting color.
     * Falls back to a neutral dark block if the canvas is CORS-tainted.
     */
    async applyImageOverlay(imgEl, regions) {
        if (!imgEl.isConnected) return;
        if (this.imageOverlays.has(imgEl)) return;
        if (!regions || regions.length === 0) return;

        // Make same-paragraph lines share one consistent font size instead of
        // each line using its own independently-estimated size (headings and
        // other visually-separate text keep their own size — see method).
        this.normalizeParagraphFontSizes(regions);

        // Build wrapper
        const wrapper = document.createElement('span');
        wrapper.className = 'auto-translate-img-wrapper';

        // ── Snapshot computed style BEFORE touching the DOM ───────────────────
        // getComputedStyle must be called while the <img> is still in its
        // original position so it still matches CSS rules like `.article img`.
        // Once we reparent it into the wrapper those rules stop applying to
        // it, and a later getComputedStyle would return the browser defaults.
        //
        // We capture every layout-relevant property as resolved px/keyword
        // values and then apply them as inline styles on the wrapper so the
        // wrapper occupies exactly the same space the image used to.
        // The image itself is then told to fill the wrapper (width/height 100%)
        // so percentage-based overlay positions remain correct at any size.
        {
            const cs = getComputedStyle(imgEl);

            // Width: prefer the computed px value. If the image is sized by a
            // CSS rule like `width:40%` the computed value is the resolved px
            // equivalent (e.g. "320px") — accurate enough for the wrapper.
            // We do NOT use the raw percentage string from the stylesheet
            // because getComputedStyle always returns resolved values.
            const wrapperW   = cs.width;        // e.g. "320px"
            const wrapperH   = cs.height;       // e.g. "240px" or "auto"
            const maxW       = cs.maxWidth;     // e.g. "40%" or "none"
            const maxH       = cs.maxHeight;
            const floatVal   = cs.float;        // e.g. "left"
            const display    = cs.display === 'inline' ? 'inline-block' : cs.display;
            const vAlign     = cs.verticalAlign;
            const marginTop  = cs.marginTop;
            const marginRight= cs.marginRight;
            const marginBottom=cs.marginBottom;
            const marginLeft = cs.marginLeft;
            const borderRadius = cs.borderRadius;

            // Build wrapper inline style: take over all flow & box properties
            // from the image so nothing moves in the layout.
            let css = `display:${display};position:relative;line-height:0;`;
            if (wrapperW && wrapperW !== '0px') css += `width:${wrapperW};`;
            if (wrapperH && wrapperH !== 'auto' && wrapperH !== '0px') css += `height:${wrapperH};`;
            if (maxW && maxW !== 'none')  css += `max-width:${maxW};`;
            if (maxH && maxH !== 'none')  css += `max-height:${maxH};`;
            if (floatVal && floatVal !== 'none') css += `float:${floatVal};`;
            if (vAlign)  css += `vertical-align:${vAlign};`;
            // Re-apply margins individually so Obsidian/theme spacing is preserved.
            if (marginTop    && marginTop    !== '0px') css += `margin-top:${marginTop};`;
            if (marginRight  && marginRight  !== '0px') css += `margin-right:${marginRight};`;
            if (marginBottom && marginBottom !== '0px') css += `margin-bottom:${marginBottom};`;
            if (marginLeft   && marginLeft   !== '0px') css += `margin-left:${marginLeft};`;
            if (borderRadius && borderRadius !== '0px') css += `border-radius:${borderRadius};`;

            wrapper.style.cssText = css;

            // Strip the layout properties from the image that are now owned by
            // the wrapper; make the image fill the wrapper instead.
            // We override with inline styles (highest specificity) so any
            // stylesheet rule (like `.article img { width:40% }`) that still
            // matches the image doesn't fight us.
            imgEl.style.setProperty('width',  '100%', 'important');
            imgEl.style.setProperty('height', 'auto',  'important');
            imgEl.style.setProperty('max-width',  'none', 'important');
            imgEl.style.setProperty('float', 'none', 'important');
            imgEl.style.setProperty('margin', '0',   'important');
            imgEl.style.setProperty('border-radius', '0', 'important');
        }

        imgEl.parentNode.insertBefore(wrapper, imgEl);
        wrapper.appendChild(imgEl);

        const pct = (n) => (n * 100).toFixed(2) + '%';

        // Compute rendered image pixel dimensions (may differ from natural size due to CSS scaling).
        // These are used only for initial font-size calculation; the overlay positions
        // are all expressed as percentages of the wrapper so they remain correct
        // if the image is later resized.
        const renderedW = imgEl.offsetWidth  || imgEl.naturalWidth  || 300;
        const renderedH = imgEl.offsetHeight || imgEl.naturalHeight || 300;

        for (const region of regions) {
            const overlay = document.createElement('span');
            overlay.className = 'auto-translate-img-overlay';
            overlay.textContent = region.translated;

            // Per-image override: if the Markdown link body (rendered as alt text)
            // contains a recognised keyword, use that mode instead of the global setting.
            // Must be declared before atiRegion so it can be stored there.
            const bgMode = this.getImgOverlayMode(imgEl); // 'inpaint' | 'solid' | 'static'

            // Store the region geometry, color hint, and the resolved bgMode on
            // the element so reapplyOverlayBackgrounds() can update the background
            // in-place when the user switches mode, without re-running OCR/translation.
            // bgMode is stored here so a per-image override (from the link body keyword)
            // survives a mode switch — the per-image mode always wins over the global one.
            overlay.dataset.atiRegion = JSON.stringify({
                x: region.x, y: region.y, w: region.w, h: region.h,
                color: region.color || null,
                bgMode: bgMode,
            });

            let bgStyle, bgAvgR = 128, bgAvgG = 128, bgAvgB = 128;

            if (bgMode === 'inpaint') {
                // Inpaint mode: reconstruct background as a gradient image from border
                // strips. Best for artistic/complex backgrounds (textures, ripples,
                // gradients). Original logic — unchanged from old file.
                const inpainted = await this.inpaintRegion(imgEl, region);

                if (inpainted) {
                    bgStyle = `background-image:url('${inpainted.dataUrl}');background-size:100% 100%;background-repeat:no-repeat;`;
                    bgAvgR = inpainted.avgR; bgAvgG = inpainted.avgG; bgAvgB = inpainted.avgB;
                } else {
                    // Fetch failed — sample a quick average color from the image element.
                    try {
                        const fc = document.createElement('canvas');
                        fc.width = 8; fc.height = 8;
                        const fx = fc.getContext('2d');
                        const iw = imgEl.naturalWidth || imgEl.width || 1;
                        const ih = imgEl.naturalHeight || imgEl.height || 1;
                        fx.drawImage(imgEl,
                            Math.round(region.x * iw), Math.round(region.y * ih),
                            Math.round(region.w * iw), Math.round(region.h * ih),
                            0, 0, 8, 8);
                        const fd = fx.getImageData(0, 0, 8, 8).data;
                        let sr = 0, sg = 0, sb = 0, n = 0;
                        for (let i = 0; i < fd.length; i += 4) { sr += fd[i]; sg += fd[i+1]; sb += fd[i+2]; n++; }
                        if (n) { bgAvgR = sr/n|0; bgAvgG = sg/n|0; bgAvgB = sb/n|0; }
                    } catch (_) { /* still tainted — use midpoint grey */ }
                    bgStyle = `background:rgb(${bgAvgR},${bgAvgG},${bgAvgB});`;
                }
            } else if (bgMode === 'solid') {
                // Solid mode: flat color sampled from the pixels surrounding the box.
                // Robust against text-heavy images; no banding or gradient artifacts.
                const sampled = await this.sampleBackgroundColor(imgEl, region);
                if (sampled) {
                    bgAvgR = sampled.avgR; bgAvgG = sampled.avgG; bgAvgB = sampled.avgB;
                } else {
                    try {
                        const fc = document.createElement('canvas');
                        fc.width = 8; fc.height = 8;
                        const fx = fc.getContext('2d');
                        const iw2 = imgEl.naturalWidth || imgEl.width || 1;
                        const ih2 = imgEl.naturalHeight || imgEl.height || 1;
                        fx.drawImage(imgEl,
                            Math.round(region.x * iw2), Math.round(region.y * ih2),
                            Math.round(region.w * iw2), Math.round(region.h * ih2),
                            0, 0, 8, 8);
                        const fd = fx.getImageData(0, 0, 8, 8).data;
                        let sr = 0, sg = 0, sb = 0, n = 0;
                        for (let i = 0; i < fd.length; i += 4) { sr += fd[i]; sg += fd[i+1]; sb += fd[i+2]; n++; }
                        if (n) { bgAvgR = sr/n|0; bgAvgG = sg/n|0; bgAvgB = sb/n|0; }
                    } catch (_) { /* still tainted — use midpoint grey */ }
                }
                bgStyle = `background:rgb(${bgAvgR},${bgAvgG},${bgAvgB});`;
            } else {
                // Static mode: semi-transparent black with a frosted-glass (backdrop blur)
                // effect so the text sits on a legible dark panel without hiding the image.
                bgStyle = `background:rgba(0,0,0,0.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);`;
                bgAvgR = 0; bgAvgG = 0; bgAvgB = 0;
            }

            // ── Adaptive font color ────────────────────────────────────────────
            // Static mode always gets white text (dark panel).
            // Other modes: (1) color from Gemini/service, (2) pixel-sampled text
            // color, (3) contrast fallback against the background average.
            let textColor;
            if (bgMode === 'static') {
                textColor = '#ffffff';
            } else if (region.color && /^#[0-9a-fA-F]{6}$/.test(region.color)) {
                // Trust the AI-supplied color directly
                textColor = region.color;
            } else {
                // Pixel-simple the dominant foreground color in this region
                const simpled = await this.simpleTextColor(imgEl, region);
                // Validate the simpled color isn't too close to the background
                // (which would make the text invisible). If it is, fall back to contrast.
                const hex2rgb = h => [
                    parseInt(h.slice(1,3),16),
                    parseInt(h.slice(3,5),16),
                    parseInt(h.slice(5,7),16)
                ];
                const [sr2, sg2, sb2] = hex2rgb(simpled);
                const bgLum = (0.299*bgAvgR + 0.587*bgAvgG + 0.114*bgAvgB) / 255;
                const fgLum = (0.299*sr2   + 0.587*sg2   + 0.114*sb2)   / 255;
                const contrast = Math.abs(fgLum - bgLum);
                // If contrast is very low (text matches bg), use computed contrast color
                textColor = contrast > 0.1 ? simpled : this.contrastTextColor(bgAvgR, bgAvgG, bgAvgB);
            }

            // ── Adaptive font size ─────────────────────────────────────────────
            // Start from the service's fontSize fraction (converted to px via
            // the rendered image height), or estimate from region.h if absent.
            let startingFontPx;
            if (region.fontSize && region.fontSize > 0) {
                startingFontPx = region.fontSize * renderedH;
            } else {
                // Heuristic: text height is ~75% of the region height
                startingFontPx = region.h * renderedH * 0.75;
            }
            startingFontPx = Math.max(9, Math.min(startingFontPx, 72));

            // Then shrink to fit if needed: translated text is very often
            // longer than the original (translations commonly run 20-40%+
            // longer), and a box fixed to the original text's size would let
            // that overflow spill visibly into the next text region below it.
            const boxWidthPx  = region.w * renderedW;
            const boxHeightPx = region.h * renderedH;
            const fontPx = this.fitFontSizeToBox(
                region.translated, boxWidthPx, boxHeightPx, startingFontPx, region.bold
            );

            // Convert the fitted px size to a fraction of the wrapper height
            // so the overlay font scales proportionally when the image is
            // resized (by CSS, Obsidian |size syntax, or any other means).
            // cqh (container query height) would be ideal but has limited
            // support; instead we store the fraction as a CSS custom property
            // on the wrapper and read it with a calc() that multiplies by the
            // wrapper's current height — expressed via the `1cqh` trick below.
            // Simpler and universally supported: express as a percentage of the
            // wrapper's height using the fact that `font-size` inside an
            // absolutely-positioned child CANNOT use `%` of the parent's
            // height directly — but we CAN rely on the wrapper emitting a
            // ResizeObserver-free fallback: store the fraction and use `min()`
            // with a vw/vh cap. The most compatible approach that actually
            // works in all Obsidian webviews is to store `fontFrac` as a CSS
            // variable on the wrapper and let the overlay reference it via
            // `calc(var(--ati-h) * <fraction>)` where `--ati-h` is kept in
            // sync by a ResizeObserver on the wrapper.
            const fontFrac = renderedH > 0 ? fontPx / renderedH : 0.05;

            // ── Adaptive font weight ───────────────────────────────────────────
            const fontWeight = region.bold ? '700' : '400';

            const isRtl = ['ar', 'he', 'fa', 'ur'].includes(this.settings.targetLanguage);
            overlay.style.cssText = `
                position:absolute;
                left:${pct(region.x)};top:${pct(region.y)};
                width:${pct(region.w)};height:${pct(region.h)};
                ${bgStyle}
                color:${textColor};
                font-family:${isRtl ? '"Segoe UI", Tahoma, Arial' : 'sans-serif'};
                font-size:calc(var(--ati-h, ${renderedH}px) * ${fontFrac.toFixed(5)});
                font-weight:${fontWeight};
                line-height:1.25;
                display:flex;align-items:center;justify-content:center;
                text-align:center;
                padding:1px 3px;
                box-sizing:border-box;
                border-radius:3px;
                white-space:normal;
                word-break:normal;
                overflow-wrap:break-word;
                overflow:hidden;
                pointer-events:none;
                z-index:5;
                direction:${isRtl ? 'rtl' : 'ltr'};
                text-shadow:0 0 3px ${textColor === '#ffffff' ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.7)'};
            `;
            if (isRtl) {
                overlay.setAttribute('dir', 'rtl');
            }
            wrapper.appendChild(overlay);
        }

        // ── Keep --ati-h in sync with the wrapper's rendered height ───────────
        // All overlay font-sizes are expressed as `calc(var(--ati-h) * fraction)`
        // so they scale automatically whenever the user (or a theme) resizes the
        // image. We seed --ati-h with the current rendered height and then update
        // it via a ResizeObserver so it tracks the live size.
        const updateAtiH = () => {
            const h = wrapper.offsetHeight || imgEl.offsetHeight || renderedH;
            wrapper.style.setProperty('--ati-h', h + 'px');
        };
        updateAtiH(); // seed immediately
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(updateAtiH);
            ro.observe(wrapper);
            // Store the observer on the wrapper element so unwrapImageOverlay
            // can disconnect it and avoid a leak.
            wrapper._atiResizeObserver = ro;
        }

        this.imageOverlays.set(imgEl, wrapper);
    }

    unwrapImageOverlay(wrapper) {
        if (!wrapper || !wrapper.isConnected) return;
        // Disconnect the ResizeObserver that keeps --ati-h up to date so it
        // doesn't hold a reference to a detached DOM node after removal.
        if (wrapper._atiResizeObserver) {
            wrapper._atiResizeObserver.disconnect();
            wrapper._atiResizeObserver = null;
        }
        const img = wrapper.querySelector('img');
        if (img) {
            // Remove every inline style we forced onto the image so that the
            // original stylesheet rules (e.g. `.article img { width:40% }`)
            // take back control cleanly.
            for (const prop of ['width', 'height', 'max-width', 'float', 'margin', 'border-radius']) {
                img.style.removeProperty(prop);
            }
            wrapper.parentNode.insertBefore(img, wrapper);
        }
        wrapper.remove();
    }

    /**
     * Update the background (and text color) of every live overlay in-place
     * to match the current dynamicBackground mode — without tearing down
     * wrappers, re-running OCR, or re-translating anything.
     *
     * Called after the user switches mode so already-rendered overlays
     * immediately reflect the new style without any flicker or re-translation.
     */
    async reapplyOverlayBackgrounds() {
        const globalBgMode = this.settings.dynamicBackground;

        for (const [imgEl, wrapper] of this.imageOverlays.entries()) {
            if (!wrapper.isConnected || !imgEl.isConnected) continue;

            const overlays = wrapper.querySelectorAll('.auto-translate-img-overlay');
            for (const overlay of overlays) {
                let region;
                try { region = JSON.parse(overlay.dataset.atiRegion || 'null'); } catch { region = null; }
                if (!region) continue;

                // Per-image keyword override (stored at render time) takes priority.
                // Only fall back to the newly-selected global mode when the image
                // has no link-body keyword of its own.
                const bgMode = region.bgMode || globalBgMode;

                let bgStyle, bgAvgR = 128, bgAvgG = 128, bgAvgB = 128;

                if (bgMode === 'inpaint') {
                    const inpainted = await this.inpaintRegion(imgEl, region);
                    if (inpainted) {
                        bgStyle = `background-image:url('${inpainted.dataUrl}');background-size:100% 100%;background-repeat:no-repeat;`;
                        bgAvgR = inpainted.avgR; bgAvgG = inpainted.avgG; bgAvgB = inpainted.avgB;
                    } else {
                        bgStyle = `background:rgb(${bgAvgR},${bgAvgG},${bgAvgB});`;
                    }
                } else if (bgMode === 'solid') {
                    const sampled = await this.sampleBackgroundColor(imgEl, region);
                    if (sampled) {
                        bgAvgR = sampled.avgR; bgAvgG = sampled.avgG; bgAvgB = sampled.avgB;
                    }
                    bgStyle = `background:rgb(${bgAvgR},${bgAvgG},${bgAvgB});`;
                } else {
                    bgStyle = `background:rgba(0,0,0,0.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);`;
                    bgAvgR = 0; bgAvgG = 0; bgAvgB = 0;
                }

                // Recompute text color against the new background.
                let textColor;
                if (bgMode === 'static') {
                    textColor = '#ffffff';
                } else if (region.color && /^#[0-9a-fA-F]{6}$/.test(region.color)) {
                    textColor = region.color;
                } else {
                    const simpled = await this.simpleTextColor(imgEl, region);
                    const hex2rgb = h => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
                    const [sr, sg, sb] = hex2rgb(simpled);
                    const bgLum = (0.299*bgAvgR + 0.587*bgAvgG + 0.114*bgAvgB) / 255;
                    const fgLum = (0.299*sr + 0.587*sg + 0.114*sb) / 255;
                    textColor = Math.abs(fgLum - bgLum) > 0.1 ? simpled : this.contrastTextColor(bgAvgR, bgAvgG, bgAvgB);
                }

                // Patch only the background and color properties — leave
                // position, size, font, direction, etc. untouched.
                overlay.style.cssText = overlay.style.cssText
                    .replace(/background(-image|-size|-repeat|-color)?:[^;]+;/g, '')
                    .replace(/backdrop-filter:[^;]+;/g, '')
                    .replace(/-webkit-backdrop-filter:[^;]+;/g, '')
                    .replace(/color:[^;]+;/g, '')
                    .replace(/text-shadow:[^;]+;/g, '');
                overlay.style.cssText += bgStyle +
                    `color:${textColor};` +
                    `text-shadow:0 0 3px ${textColor === '#ffffff' ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.7)'};`;
            }
        }
    }

    /**
     * Determine the overlay background mode to use for a specific image element.
     *
     * If the image's alt text (which Obsidian renders from the Markdown link body —
     * e.g. `[artistic](image.jpeg)` → alt="artistic", or
     * `![[image.png|gradient reconstruct]]` → alt="gradient reconstruct") contains
     * one of the recognised keyword phrases, that phrase wins over the global
     * `dynamicBackground` setting.
     *
     * Recognised phrases (case-insensitive):
     *   "artistic"           → 'inpaint'  (gradient-reconstruct / artistic mode)
     *   "gradient reconstruct" → 'inpaint'
     *   "solid color"        → 'solid'
     *   "text-heavy images"  → 'solid'    (the description used for solid in the UI)
     *   "static panel"       → 'static'
     *   "frosted glass"      → 'static'
     *
     * Falls back to `this.settings.dynamicBackground` when no keyword is found.
     *
     * @param {HTMLImageElement} imgEl
     * @returns {'inpaint'|'solid'|'static'}
     */
    getImgOverlayMode(imgEl) {
        // Collect candidate text from:
        //   1. img.alt  — Obsidian renders the Markdown link body here
        //   2. img.title — sometimes populated by plugins or themes
        //   3. The nearest anchor's text/title — handles `[artistic](img.jpg)` links
        const parts = [];
        if (imgEl.alt)   parts.push(imgEl.alt);
        if (imgEl.title) parts.push(imgEl.title);
        const anchor = imgEl.closest('a');
        if (anchor) {
            if (anchor.title) parts.push(anchor.title);
            // innerText of the anchor excluding the img itself
            const anchorText = (anchor.textContent || '').trim();
            if (anchorText) parts.push(anchorText);
        }
        const haystack = parts.join(' ').toLowerCase();

        if (!haystack) return this.settings.dynamicBackground;

        // Keyword → mode mapping (order: most-specific first)
        if (/gradient\s+reconstruct/.test(haystack)) return 'inpaint';
        if (/artistic/.test(haystack))               return 'inpaint';
        if (/text[-\s]heavy\s+image/.test(haystack)) return 'solid';
        if (/solid\s+color/.test(haystack))          return 'solid';
        if (/frosted\s+glass/.test(haystack))        return 'static';
        if (/static\s+panel/.test(haystack))         return 'static';

        return this.settings.dynamicBackground;
    }

    // ---------- Code block comment patterns ----------
    // Each entry has:
    //   single  – regex matching a full single-line comment (capture group 1 = comment body)
    //   multi   – regex matching a full block comment (capture group 1 = comment body), or null
    // All regexes use the 'g' flag so they can be used with replaceAll-style loops.
    static get CODE_COMMENT_PATTERNS() {
        // Shared pattern sets reused across language aliases
        const cStyle  = { single: /(\/\/[^\n]*)/g,   multi: /(\/\*[\s\S]*?\*\/)/g };
        const hash    = { single: /(#[^\n]*)/g,       multi: null };
        const dashdash = { single: /(--[^\n]*)/g,     multi: null };
        const xmlHtml = { single: null,               multi: /(<!--[\s\S]*?-->)/g };
        const haskellStyle = { single: /(--[^\n]*)/g, multi: /(\{-[\s\S]*?-\})/g };

        return {
            // C-style: // and /* */
            javascript: cStyle, js: cStyle, typescript: cStyle,
            jsx: cStyle, tsx: cStyle,
            java: cStyle, c: cStyle, cpp: cStyle,
            csharp: cStyle, cs: cStyle,
            go: cStyle, rust: cStyle, swift: cStyle,
            kotlin: cStyle, scala: cStyle, dart: cStyle,
            scss: cStyle, less: cStyle,
            // PHP: // or # and /* */
            php: { single: /(\/\/[^\n]*|#[^\n]*)/g, multi: /(\/\*[\s\S]*?\*\/)/g },
            // Hash-style single-line only
            python: hash, ruby: hash, perl: hash, r: hash,
            bash: hash, sh: hash, shell: hash, powershell: hash,
            yaml: hash, toml: hash,
            // Lua: -- and --[[ ]]
            lua: { single: /(--[^\n]*)/g, multi: /(--\[\[[\s\S]*?\]\])/g },
            // SQL: -- and /* */
            sql: { single: dashdash.single, multi: /(\/\*[\s\S]*?\*\/)/g },
            // HTML / XML
            html: xmlHtml, xml: xmlHtml,
            // CSS: /* */ only
            css: { single: null, multi: /(\/\*[\s\S]*?\*\/)/g },
            // Haskell / Elm
            haskell: haskellStyle, elm: haskellStyle,
            // Matlab / Octave
            matlab: { single: /(%[^\n]*)/g, multi: null },
            octave: { single: /(%[^\n]*|#[^\n]*)/g, multi: null },
        };
    }

    /**
     * Reads the language identifier from a <pre> element by inspecting the
     * class list of its child <code> element (e.g. class="language-python").
     * Returns the lowercase language string, or null if not found.
     */
    getCodeBlockLanguage(preEl) {
        const codeEl = preEl.querySelector('code');
        if (!codeEl) return null;
        for (const cls of codeEl.classList) {
            if (cls.startsWith('language-')) {
                return cls.slice('language-'.length).toLowerCase();
            }
        }
        return null;
    }

    /**
     * Strips the comment marker(s) from a raw comment token and returns
     * { marker, body, trailer } so only the human-readable body is sent to the translation API.
     *
     * Examples:
     *   "// Hello world"  → { marker: "// ", body: "Hello world", trailer: "" }
     *   "<!-- Hi -->"     → { marker: "<!-- ",body: "Hi",         trailer: " -->" }
     */
    splitCommentToken(raw) {
        // Single-line markers: //, #, --, %
        const singleMatch = raw.match(/^(\/\/\s*|#\s*|--\s*|%\s*)([\s\S]*)$/);
        if (singleMatch) {
            return { marker: singleMatch[1], body: singleMatch[2], trailer: '' };
        }
        // Block: /* … */
        const cBlockMatch = raw.match(/^(\/\*\s*)([\s\S]*?)(\s*\*\/)$/);
        if (cBlockMatch) {
            return { marker: cBlockMatch[1], body: cBlockMatch[2], trailer: cBlockMatch[3] };
        }
        // HTML/XML: <!-- … -->
        const htmlMatch = raw.match(/^(<!--\s*)([\s\S]*?)(\s*-->)$/);
        if (htmlMatch) {
            return { marker: htmlMatch[1], body: htmlMatch[2], trailer: htmlMatch[3] };
        }
        // Lua block: --[[ … ]]
        const luaMatch = raw.match(/^(--\[\[\s*)([\s\S]*?)(\s*\]\])$/);
        if (luaMatch) {
            return { marker: luaMatch[1], body: luaMatch[2], trailer: luaMatch[3] };
        }
        // Haskell/Elm block: {- … -}
        const haskellMatch = raw.match(/^(\{-\s*)([\s\S]*?)(\s*-\})$/);
        if (haskellMatch) {
            return { marker: haskellMatch[1], body: haskellMatch[2], trailer: haskellMatch[3] };
        }
        // Fallback: treat the whole token as body
        return { marker: '', body: raw, trailer: '' };
    }

    /**
     * Translates only the comments inside a code block element.
     *
     * Two bugs this version fixes vs. the previous one:
     *
     * Bug 1 – Translation silently skipped:
     *   The cache guard (translated === source) was triggering because we sent
     *   the full token "// some text" to the API. The comment marker "//" is
     *   identical in source and result, so the trimmed strings compared equal
     *   and the result was discarded. Fix: strip the marker first, translate
     *   only the human text body, then reattach the marker afterward.
     *
     * Bug 2 – All syntax colours disappear:
     *   The old code did `cloneCode.textContent = result`, which replaces the
     *   entire innerHTML of the <code> element with a plain string, destroying
     *   every <span> that Obsidian's syntax highlighter created. Fix: work
     *   directly on the live DOM spans that carry comment text. Obsidian and
     *   common highlighters (CodeMirror, highlight.js, Prism) mark comment
     *   spans with predictable class names; we target only those spans and
     *   update their textContent in place, leaving every other span intact.
     */
    async translateCodeBlock(preEl, opts = {}) {
        const lang = this.getCodeBlockLanguage(preEl);
        const patterns = lang ? AutoTranslatePlugin.CODE_COMMENT_PATTERNS[lang] : null;

        // Unknown language or no comment syntax defined – skip entirely.
        if (!patterns) return preEl.innerHTML;

        const codeEl = preEl.querySelector('code');
        if (!codeEl) return preEl.innerHTML;

        // ----------------------------------------------------------------
        // Step 1: collect all DOM nodes whose text represents a comment.
        //
        // Obsidian renders code blocks in two ways depending on whether a
        // syntax-highlight plugin is active:
        //
        //   A) Highlighted: <span class="cm-comment">// text</span>
        //      (CodeMirror uses "cm-comment"; highlight.js uses "hljs-comment";
        //       Prism uses "token comment")
        //   B) Plain: a single text node inside <code> with the full source.
        //
        // We handle both by attempting the span path first, then falling back
        // to regex-on-textContent.
        // ----------------------------------------------------------------

        const commentSpanSelectors = [
            '.cm-comment',         // CodeMirror (Obsidian default)
            '.hljs-comment',       // highlight.js
            '.token.comment',      // Prism
            'span[class*="comment"]', // generic fallback
        ];

        const commentSpans = codeEl.querySelectorAll(commentSpanSelectors.join(', '));

        if (commentSpans.length > 0) {
            // --- Path A: highlighted code, comment spans exist ---
            // Build a dedup translation map first (avoid sending duplicates to API)
            const translationMap = new Map();
            for (const span of commentSpans) {
                const raw = span.textContent;
                if (!translationMap.has(raw)) {
                    const { marker, body, trailer } = this.splitCommentToken(raw);
                    if (body.trim()) {
                        const translatedBody = await this.translateSegment(body, opts);
                        translationMap.set(raw, marker + translatedBody + trailer);
                    } else {
                        translationMap.set(raw, raw); // empty comment, keep as-is
                    }
                }
            }

            // Clone the pre innerHTML, patch comment spans inside the clone,
            // then return the clone's innerHTML (keeps all other spans intact).
            const clone = document.createElement('div');
            clone.innerHTML = preEl.innerHTML;
            const clonedCommentSpans = clone.querySelectorAll(commentSpanSelectors.join(', '));
            for (const span of clonedCommentSpans) {
                const translated = translationMap.get(span.textContent);
                if (translated !== undefined) span.textContent = translated;
            }
            return clone.innerHTML;

        } else {
            // --- Path B: plain (un-highlighted) code, no comment spans ---
            // Fall back to regex matching on the raw text content.
            const originalCode = codeEl.textContent;
            const combinedPatterns = [patterns.single, patterns.multi].filter(Boolean);

            const spans = [];
            for (const regex of combinedPatterns) {
                regex.lastIndex = 0;
                let match;
                while ((match = regex.exec(originalCode)) !== null) {
                    spans.push({ start: match.index, end: match.index + match[0].length, raw: match[0] });
                }
            }

            if (!spans.length) return preEl.innerHTML;

            spans.sort((a, b) => a.start - b.start);

            const translationMap = new Map();
            for (const span of spans) {
                if (!translationMap.has(span.raw)) {
                    const { marker, body, trailer } = this.splitCommentToken(span.raw);
                    if (body.trim()) {
                        const translatedBody = await this.translateSegment(body, opts);
                        translationMap.set(span.raw, marker + translatedBody + trailer);
                    } else {
                        translationMap.set(span.raw, span.raw);
                    }
                }
            }

            // Rebuild the plain text string with translated comments spliced in.
            let result = '';
            let cursor = 0;
            for (const span of spans) {
                if (span.start < cursor) continue;
                result += originalCode.slice(cursor, span.start);
                result += translationMap.get(span.raw) ?? span.raw;
                cursor = span.end;
            }
            result += originalCode.slice(cursor);

            // In plain mode there are no highlight spans to preserve, so
            // setting textContent on the <code> element is safe.
            const clone = document.createElement('div');
            clone.innerHTML = preEl.innerHTML;
            const cloneCode = clone.querySelector('code');
            if (cloneCode) cloneCode.textContent = result;
            return clone.innerHTML;
        }
    }

    // ---------- Core translation logic ----------
    async translateElement(el) {
        const originalHTML = this.originalContents.get(el);
        if (!originalHTML) return '';

        try {
            // Code blocks get their own path: only comments are translated,
            // the rest of the code is left completely untouched.
            if (el.tagName === 'PRE') {
                return await this.translateCodeBlock(el);
            }

            return await this.translateHTMLString(originalHTML);
        } catch (err) {
            console.error('Translation error:', err);
            return originalHTML;
        }
    }

    /** Translate an element's HTML (shared by the on-screen path and the whole-file pass). */
    async translateHTMLString(originalHTML, opts = {}) {
        const textNodes = this.extractTextFromHTML(originalHTML);
        let translatedTexts = this.settings.translationUnit === 'line'
            ? await this.translateTextNodesAsLines(textNodes, originalHTML, opts)
            : await this.translateTextNodes(textNodes, opts);
        if (this.settings.translateEverything) {
            translatedTexts = await this.eliminateForeignTerms(originalHTML, translatedTexts, opts);
        }
        return this.rebuildHTML(originalHTML, textNodes, translatedTexts);
    }

    // ---------- Translate in one time (whole file) ----------
    stripFrontmatter(raw) {
        return raw.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/, '');
    }

    /** Changes whenever the note, language, mode or rules change -> the pass must run again. */
    wholeFileSignature(file) {
        const s = this.settings;
        return [file.stat?.mtime ?? 0, s.targetLanguage, s.translateEverything ? 1 : 0, s.translationUnit || 'sentence',
            JSON.stringify([s.doNotTranslate, s.manualTranslations])].join('|');
    }

    startWholeFileTranslation(file) {
        if (!file || file.extension !== 'md') return Promise.resolve();
        const path = file.path;
        if (this.wholeFileJobs.has(path)) return this.wholeFileJobs.get(path);
        const job = this.translateWholeFile(file)
            .catch(err => console.error('Whole-file translation failed:', err))
            .finally(() => this.wholeFileJobs.delete(path));
        this.wholeFileJobs.set(path, job);
        return job;
    }

    /**
     * Reads the note straight from disk, drops the frontmatter (metadata is never
     * translated), renders the body off-screen so every block has exactly the same
     * HTML the on-screen path would see, and translates every block. All results land
     * in the normal cache file, so scrolling afterwards is instant.
     */
    async translateWholeFile(file) {
        if (!this.shouldTranslate(file)) return; // note has no `translate: true` property
        const sig = this.wholeFileSignature(file);
        if (this.cache.fullFiles[file.path] === sig) return; // already done for this exact state

        const raw = await this.app.vault.read(file);
        const body = this.stripFrontmatter(raw);
        if (!body.trim()) return;

        const comp = new Component();
        comp.load();
        const host = document.createElement('div');
        let notice = null;
        try {
            if (typeof MarkdownRenderer.render === 'function') {
                await MarkdownRenderer.render(this.app, body, host, file.path, comp);
            } else {
                await MarkdownRenderer.renderMarkdown(body, host, file.path, comp);
            }
            await sleep(50); // let post-processors finish

            const elements = [...host.querySelectorAll(this.targetSelectors)];
            const total = elements.length;
            if (!total) return;

            notice = new Notice(`Translating "${file.basename}"\u2026`, 0);
            const opts = { filePath: file.path };
            const failStart = this.translationFailures ?? 0;
            const failedNow = () => (this.translationFailures ?? 0) - failStart;
            let aborted = false;
            let done = 0;
            for (const el of elements) {
                if (!this.shouldTranslate(file)) { aborted = true; break; } // property removed meanwhile
                if (failedNow() >= 5) { aborted = true; break; }            // offline / service down: stop wasting time
                const html = el.innerHTML;
                if (html.trim()) {
                    try {
                        if (el.tagName === 'PRE') await this.translateCodeBlock(el, opts);
                        else await this.translateHTMLString(html, opts);
                    } catch (err) {
                        console.error('Whole-file block failed:', err);
                    }
                    await sleep(this.settings.translationDelay);
                }
                done++;
                if (done % 5 === 0 || done === total) {
                    notice.setMessage(`Translating "${file.basename}": ${done}/${total}`);
                }
            }

            const failed = failedNow();
            if (aborted || failed > 0) {
                // Not everything was translated: do NOT mark the note as done, so it is retried next time.
                await this.saveCache(this.cache);
                notice.setMessage(aborted && failed === 0
                    ? `"${file.basename}": translation cancelled.`
                    : `"${file.basename}": translation failed (${failed} request(s)). Check your internet connection.`);
                const n = notice;
                notice = null;
                this.setSafeTimeout(() => n.hide(), 6000);
                return;
            }
            if (this.settings.instantApplyCache && this.currentFile?.path === file.path && this.currentPreviewEl?.isConnected) {
                this.cacheMissed = new WeakSet();
                this.applyCachedElements(this.currentPreviewEl, true);
            }
            this.cache.fullFiles[file.path] = sig;
            await this.saveCache(this.cache);
            notice.setMessage(`"${file.basename}" fully translated.`);
            const n = notice;
            notice = null;
            this.setSafeTimeout(() => n.hide(), 2500);
        } finally {
            if (notice) notice.hide();
            comp.unload();
        }
    }

    // ---------- Translate everything (foreign words -> target language) ----------
    /** One flag per text node (same order as extractTextFromHTML): true = leave it alone. */
    getTextNodeSkipFlags(html) {
        const div = document.createElement('div');
        div.innerHTML = html;
        const flags = [];
        const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const p = walker.currentNode.parentElement;
            flags.push(!!(p && p.closest(FOREIGN_SKIP_SELECTOR)));
        }
        return flags;
    }

    /** Words from do-not-translate terms and manual-translation results must stay as the user set them. */
    buildProtectedWordSet() {
        const set = new Set();
        const add = (s) => { for (const m of String(s || '').matchAll(WORD_TOKEN_RE)) set.add(m[0].toLowerCase()); };
        for (const t of this.settings.doNotTranslate || []) add(t);
        for (const p of this.settings.manualTranslations || []) add(p?.to);
        return set;
    }

    /** True when every letter of the word is outside the target language's script. */
    isForeignWord(word, allowedRe) {
        if (/[\p{N}_]/u.test(word)) return false; // versions, ids, snake_case
        let letters = 0;
        for (const ch of word) {
            if (!/\p{L}/u.test(ch)) continue;
            if (allowedRe.test(ch)) return false;
            letters++;
        }
        return letters >= 2;
    }

    async translateForeignWord(word, owner = null) {
        const key = this.settings.targetLanguage + '|' + word;
        const words = this.cache.words;
        if (Object.prototype.hasOwnProperty.call(words, key)) {
            // Stored word: use it, no request. Just remember that this note uses it too.
            const hit = words[key];
            if (owner && !hit.files.includes(owner)) {
                hit.files.push(owner);
                this.saveCacheDebounced();
            }
            return hit.t;
        }
        try {
            const t = (await this.translateText(word))?.trim();
            const out = t || word;
            // also remembers words the service leaves unchanged (names etc.)
            words[key] = { t: out, files: owner ? [owner] : [] };
            this.saveCacheDebounced();
            await sleep(30);
            return out;
        } catch (err) {
            console.error('Word translation failed:', word, err); // transient: not cached, retried later
            return word;
        }
    }

    async replaceForeignWords(text, skip, owner = null) {
        const allowed = TARGET_SCRIPT_RE[this.settings.targetLanguage] || LATIN_RE;
        const parts = text.split(PROTECTED_SPAN_RE); // odd indexes = URLs / e-mails
        for (let i = 0; i < parts.length; i += 2) {
            const seg = parts[i];
            const found = new Map();
            for (const m of seg.matchAll(WORD_TOKEN_RE)) {
                const w = m[0];
                if (!found.has(w) && !skip.has(w.toLowerCase()) && this.isForeignWord(w, allowed)) found.set(w, w);
            }
            if (!found.size) continue;
            for (const w of [...found.keys()]) found.set(w, await this.translateForeignWord(w, owner));
            parts[i] = seg.replace(WORD_TOKEN_RE, w => (found.has(w) ? found.get(w) : w));
        }
        return parts.join('');
    }

    /** Reads the finished translation and translates leftover foreign words one by one. */
    async eliminateForeignTerms(originalHTML, translatedTexts, opts = {}) {
        const owner = this.resolveOwner(opts);
        const flags = this.getTextNodeSkipFlags(originalHTML);
        const skip = this.buildProtectedWordSet();
        const out = [];
        for (let i = 0; i < translatedTexts.length; i++) {
            const t = translatedTexts[i];
            if (flags[i] || !t || !t.trim()) { out.push(t); continue; }
            out.push(await this.replaceForeignWords(t, skip, owner));
        }
        return out;
    }

    extractTextFromHTML(html) {
        const div = document.createElement('div');
        div.innerHTML = html;
        const textNodes = [];
        const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            textNodes.push(walker.currentNode.textContent);
        }
        return textNodes;
    }

    async translateTextNodes(textNodes, opts = {}) {
        if (!textNodes.length) return [];
        const translatedTexts = [];
        for (let i = 0; i < textNodes.length; i++) {
            const original = textNodes[i];
            const trimmed = original.trim();
            if (!trimmed) {
                translatedTexts.push(original);
                continue;
            }
            const translatedTrimmed = await this.translateSegment(trimmed, opts);
            const leading = original.match(/^\s*/)[0];
            const trailing = original.match(/\s*$/)[0];
            translatedTexts.push(leading + translatedTrimmed + trailing);
            if (i < textNodes.length - 1) await sleep(50);
        }
        return translatedTexts;
    }

    // ---------- "Whole line" translation unit ----------
    static BLOCK_SELECTOR = 'p, li, h1, h2, h3, h4, h5, h6, td, th, tr, blockquote, div, pre, ul, ol, dd, dt, table, section';

    /**
     * Groups the text nodes of an HTML fragment into lines: nodes that share the same closest block
     * element and are not separated by a <br>. Returns arrays of indexes (same order as extractTextFromHTML()).
     */
    groupTextNodesByLine(html) {
        const root = document.createElement('div');
        root.innerHTML = html;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        const ids = new Map();
        const idOf = (el) => { if (!ids.has(el)) ids.set(el, ids.size); return ids.get(el); };
        const groups = [];
        let textIndex = 0, br = 0, lastKey = null;
        while (walker.nextNode()) {
            const node = walker.currentNode;
            if (node.nodeType === 1) { if (node.tagName === 'BR') br++; continue; }
            const block = node.parentElement ? node.parentElement.closest(AutoTranslatePlugin.BLOCK_SELECTOR) : null;
            const key = (block && root.contains(block) ? idOf(block) : 'root') + ':' + br;
            if (key !== lastKey || !groups.length) groups.push([]);
            groups[groups.length - 1].push(textIndex++);
            lastKey = key;
        }
        return groups;
    }

    /** The cache key of one line: its text; with several formatted pieces they are marked <a i="N">…</a>. */
    buildLineKey(nodes) {
        const filled = nodes.filter(t => t.trim()).length;
        if (filled === 0) return '';
        if (filled === 1) return nodes.find(t => t.trim()).trim();
        let k = 0, out = '';
        for (const t of nodes) {
            if (!t.trim()) { out += t; continue; }
            const lead = t.match(/^\s*/)[0];
            const trail = t.match(/\s*$/)[0];
            out += lead + `<a i="${k++}">` + t.trim() + '</a>' + trail;
        }
        return out.trim();
    }

    /** Reads the marked pieces back. Returns null when a marker is missing, duplicated or unknown. */
    parseLineResult(t, n) {
        if (n === 1) return [t.replace(/<\/?a\b[^>]*>/gi, '')];
        const re = /<a\s+i\s*=\s*["']?(\d+)["']?\s*>([\s\S]*?)<\/a\s*>/gi;
        const out = new Array(n).fill(null);
        let m, found = 0;
        while ((m = re.exec(t)) !== null) {
            const k = parseInt(m[1], 10);
            if (k >= n || out[k] !== null) return null;
            out[k] = m[2];
            found++;
        }
        return found === n ? out : null;
    }

    async translateTextNodesAsLines(textNodes, html, opts = {}) {
        const result = new Array(textNodes.length);
        for (const group of this.groupTextNodesByLine(html)) {
            const sub = group.map(i => textNodes[i]);
            const { texts, cached } = await this.translateLineGroup(sub, opts);
            group.forEach((i, j) => { result[i] = texts[j]; });
            if (!cached) await sleep(50);
        }
        for (let i = 0; i < result.length; i++) if (result[i] === undefined) result[i] = textNodes[i];
        return result;
    }

    /** Translates one line as a whole. `nodes` = the text nodes of the line (with their whitespace). */
    async translateLineGroup(nodes, opts = {}) {
        const lang = this.settings.targetLanguage;
        const idx = [];
        nodes.forEach((t, i) => { if (t.trim()) idx.push(i); });
        if (!idx.length) return { texts: nodes.slice(), cached: true };

        const cores = idx.map(i => nodes[i].trim());
        const rebuild = (pieces) => {
            const out = nodes.slice();
            idx.forEach((i, k) => {
                const lead = nodes[i].match(/^\s*/)[0];
                const trail = nodes[i].match(/\s*$/)[0];
                out[i] = lead + String(pieces[k]).trim() + trail;
            });
            return out;
        };

        // Already a translation we produced (the DOM still holds translated text): leave it alone.
        const allKnown = cores.every(c => this.splitIntoSentences(c).every(({ sentence }) => !sentence.trim() || this.isKnownTranslation(sentence, lang)));
        if (allKnown) return { texts: nodes.slice(), cached: true };

        // Protect manual-translation / do-not-translate terms in every piece (one shared numbering).
        let counter = 0, useHTML = false;
        const placeholders = new Map();
        const sigs = [];
        const processedPieces = cores.map(c => {
            const r = this.protectTerms(c, counter);
            counter = r.next;
            r.placeholders.forEach((v, k) => placeholders.set(k, v));
            if (r.signature) sigs.push(r.signature);
            useHTML = r.useHTML;
            return r.processed;
        });
        const signature = sigs.join('\u0002');
        const restoreAll = (pieces) => pieces.map(x => this.restorePlaceholders(x, placeholders, useHTML));

        // Already written in the target language: no request, no cache entry (rules still apply).
        if (this.isMostlyInLanguage(cores.join(' '), lang)) {
            return { texts: rebuild(restoreAll(processedPieces)), cached: true };
        }
        // Nothing translatable (symbols / numbers only).
        const hasLetters = processedPieces.some(x => /\p{L}/u.test(x.replace(/<span[^>]*>|<\/span>/g, '').replace(/\u00abOBS_TR_\d+\u00bb/g, '')));
        if (!hasLetters) return { texts: rebuild(restoreAll(processedPieces)), cached: true };

        const key = this.buildLineKey(nodes);
        const owner = (() => {
            const p = opts.noOwner ? null : (opts.filePath ?? this.currentFile?.path ?? null);
            return p && this.app.vault.getAbstractFileByPath(p) ? p : null;
        })();

        // 1) cache
        const entry = this.getCacheEntry(key);
        if (entry && entry.s === signature && entry.l === lang && entry.h === useHTML) {
            const pieces = this.parseLineResult(entry.t, idx.length);
            if (pieces) {
                if (owner && !entry.files.includes(owner)) { entry.files.push(owner); this.saveCacheDebounced(); }
                const texts = rebuild(restoreAll(pieces));
                idx.forEach(i => this.indexTranslation(lang, texts[i]));
                return { texts, cached: true };
            }
        }

        // 1b) saved sentence by sentence earlier (long line / lost markers): no request needed
        const fromSentences = this.translateLineFromSentences(nodes, opts);
        if (fromSentences) return { texts: fromSentences, cached: true };

        // 2) ask the service for the whole line
        const multi = idx.length > 1;
        let payload = multi
            ? processedPieces.map((x, k) => `<a i="${k}">${x}</a>`).join(' ')
            : processedPieces[0];
        if (useHTML) payload = this.escapeForHtmlMode(payload);
        if (payload.length > this.settings.maxChunkSize) {
            return { texts: await this.translateTextNodes(nodes, opts), cached: false }; // too long for one request
        }

        let translated;
        try {
            translated = await this.getTranslation(payload);
            if (useHTML && translated) translated = this.decodeFromHtmlMode(translated);
        } catch (err) {
            console.error('Translation error:', err);
            this.translationFailures = (this.translationFailures ?? 0) + 1;
            return { texts: rebuild(restoreAll(processedPieces)), cached: false, failed: true };
        }

        const pieces = translated?.trim() ? this.parseLineResult(translated, idx.length) : null;
        if (!pieces) {
            // markers lost / damaged: translate the pieces sentence by sentence instead
            return { texts: await this.translateTextNodes(nodes, opts), cached: false };
        }

        const files = new Set(entry?.files ?? []);
        if (owner) files.add(owner);
        this.cache.entries[key] = { t: translated, l: lang, s: signature, h: useHTML, files: [...files] };
        this.saveCacheDebounced();
        this.scheduleReconcile(owner);

        const texts = rebuild(restoreAll(pieces));
        idx.forEach(i => this.indexTranslation(lang, texts[i]));
        return { texts, cached: false };
    }

    rebuildHTML(originalHTML, textNodes, translatedTexts) {
        const div = document.createElement('div');
        div.innerHTML = originalHTML;
        let i = 0;
        const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
        while (walker.nextNode() && i < translatedTexts.length) {
            walker.currentNode.textContent = translatedTexts[i++];
        }
        return div.innerHTML;
    }

    // ---------- Sentence splitting ----------
    /**
     * Splits text into sentences for natural translation.
     * Handles common abbreviations to avoid false splits (e.g. "Dr.", "e.g.", "U.S.").
     * Returns an array of { sentence, trailing } objects where `trailing` is the
     * whitespace/newline that followed each sentence in the original.
     */
    splitIntoSentences(text) {
        // Abbreviations that should NOT trigger a sentence split
        const abbrevPattern = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|etc|e\.g|i\.e|U\.S|U\.K|Fig|Eq|No|Vol|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\./gi;
        // Temporarily replace abbreviation dots with a placeholder
        const ABBREV_PH = '\x00ABBREV\x00';
        const restore = (str) => str.replace(new RegExp(ABBREV_PH, 'g'), '.');
        const protected_ = text.replace(abbrevPattern, m => m.slice(0, -1) + ABBREV_PH);

        // A candidate sentence end = punctuation (+ closing quotes/brackets), then the whitespace after it.
        // It is a real split only when followed by whitespace + capital letter, or when it ends the text.
        // A candidate that is NOT a split stays inside the sentence (it is never dropped).
        const parts = [];
        const re = /([^.!?]*[.!?]+[\u201C\u201D\u2018\u2019"')\]\u00BB]*)(\s*)/g;
        const CAPITAL = /^[A-Z\u00C0-\u00D6\u0600-\u06FF\u4E00-\u9FFF]/;
        let start = 0;
        let match;
        while ((match = re.exec(protected_)) !== null) {
            if (match[0].length === 0) { re.lastIndex++; continue; }
            const end = match.index + match[0].length;
            const after = protected_.slice(end);
            const isEnd = after === '' || after.trim() === '' || (match[2].length > 0 && CAPITAL.test(after));
            if (!isEnd) continue;
            const sentence = protected_.slice(start, match.index + match[1].length);
            parts.push({ sentence: restore(sentence).trimEnd(), trailing: match[2] });
            start = end;
        }
        // Any remaining text (no terminal punctuation)
        const remainder = restore(protected_.slice(start));
        if (remainder.trim()) {
            parts.push({ sentence: remainder.trimEnd(), trailing: remainder.slice(remainder.trimEnd().length) });
        }

        // If splitting produced nothing useful (single short fragment), return as-is
        return parts.length > 0 ? parts : [{ sentence: text.trimEnd(), trailing: text.slice(text.trimEnd().length) }];
    }

    // ---------- Segment translation with placeholder protection ----------
    /**
     * Translates a piece of text sentence by sentence. Every sentence is cached
     * under its ORIGINAL text (see loadCache for the format), so manual-translation
     * and do-not-translate rules can be re-applied to cached text at any time.
     * opts.noOwner: don't tie the cache entries to the current note (image text).
     */
    async translateSegment(text, opts = {}) {
        if (!text?.trim()) return text;

        const filePath = opts.noOwner ? null : (opts.filePath ?? this.currentFile?.path ?? null);
        const sentences = this.splitIntoSentences(text);
        const parts = [];
        for (let s = 0; s < sentences.length; s++) {
            const { sentence, trailing } = sentences[s];
            if (!sentence.trim()) { parts.push(sentence + trailing); continue; }
            const res = await this.translateSentence(sentence, filePath);
            parts.push(res.text + trailing);
            if (!res.cached && s < sentences.length - 1) await sleep(30);
        }
        return parts.join('');
    }

    /** Replace manual-translation and do-not-translate terms with placeholders. */
    protectTerms(text, startCounter = 0) {
        const useHTML = this.settings.translationService === 'google';
        const dntTerms = [...this.settings.doNotTranslate].sort((a, b) => b.length - a.length);
        const mtPairs = [...this.settings.manualTranslations].sort((a, b) => b.from.length - a.from.length);

        const placeholders = new Map();
        const sig = [];
        let counter = startCounter; // numbering is per sentence (or per line), so a rule in one sentence never shifts others
        const getPlaceholder = () => `«OBS_TR_${counter++}»`;
        const wrap = (ph) => useHTML ? `<span class="notranslate" translate="no">${ph}</span>` : ph;

        let processed = text;

        // Was there whitespace before / after the replaced term? (restored later if the service eats it)
        const spaceAround = (match, rest, leading, trailing) => {
            const oi = rest.findIndex(a => typeof a === 'number');
            const off = oi >= 0 ? rest[oi] : -1;
            const str = oi >= 0 && typeof rest[oi + 1] === 'string' ? rest[oi + 1] : '';
            return {
                before: leading.length > 0 || (off > 0 && /\s/.test(str[off - 1] ?? '')),
                after: trailing.length > 0 || (off >= 0 && /\s/.test(str[off + match.length] ?? '')),
            };
        };

        for (const { from, to } of mtPairs) {
            if (!from) continue;
            processed = processed.replace(this.buildRegexForTerm(from), (match, ...rest) => {
                const leading = match.match(/^\s*/)[0];
                const trailing = match.match(/\s*$/)[0];
                const core = match.slice(leading.length, match.length - trailing.length);
                const ph = getPlaceholder();
                placeholders.set(ph, { replacement: to, original: core, ...spaceAround(match, rest, leading, trailing) });
                sig.push('mt:' + from);
                return leading + wrap(ph) + trailing;
            });
        }

        for (const term of dntTerms) {
            if (!term) continue;
            processed = processed.replace(this.buildRegexForTerm(term), (match, ...rest) => {
                const leading = match.match(/^\s*/)[0];
                const trailing = match.match(/\s*$/)[0];
                const core = match.slice(leading.length, match.length - trailing.length);
                const ph = getPlaceholder();
                placeholders.set(ph, { replacement: core, original: core, ...spaceAround(match, rest, leading, trailing) });
                sig.push('dnt:' + term);
                return leading + wrap(ph) + trailing;
            });
        }

        return { processed, placeholders, signature: sig.join('\u0001'), useHTML, next: counter };
    }

    /** Fill the placeholders of a (cached or fresh) translation from the current rules. */
    restorePlaceholders(translated, placeholders, useHTML) {
        let restored = translated;
        const WORDCH = /[\p{L}\p{N}]/u;
        const put = (marker, info) => {
            if (!restored.includes(marker)) return;
            const parts = restored.split(marker);
            let out = parts[0];
            for (let i = 1; i < parts.length; i++) {
                // the service sometimes removes the space around a protected term: put it back
                if (info.before && out && WORDCH.test(out.slice(-1))) out += ' ';
                out += info.replacement;
                const next = parts[i];
                if (info.after && next && WORDCH.test(next[0])) out += ' ';
                out += next;
            }
            restored = out;
        };
        for (const [ph, info] of placeholders) {
            put(useHTML ? `<span class="notranslate" translate="no">${ph}</span>` : ph, info);
        }
        // Fallback: the API may have mangled the wrapper but kept the placeholder.
        if (restored.includes('«OBS_TR_')) {
            for (const [ph, info] of placeholders) put(ph, info);
        }
        return restored;
    }

    // ---------- HTML-mode helpers (Google translates with format=html) ----------
    static SPAN_OR_TAG_RE = /(<span class="notranslate" translate="no">«OBS_TR_\d+»<\/span>|<\/?a\b[^>]*>)/;

    /** Escape & < > in the text parts of an HTML-mode payload (our own span/<a> tags stay as they are). */
    escapeForHtmlMode(payload) {
        return payload.split(AutoTranslatePlugin.SPAN_OR_TAG_RE)
            .map((part, i) => i % 2 ? part : part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))
            .join('');
    }

    /** Google (format=html) answers with HTML entities (&#39; &quot; ...): turn them back into text. */
    decodeFromHtmlMode(translated) {
        const ta = document.createElement('textarea');
        return translated.split(AutoTranslatePlugin.SPAN_OR_TAG_RE)
            .map((part, i) => { if (i % 2) return part; ta.innerHTML = part; return ta.value; })
            .join('');
    }

    getCacheEntry(sentence) {
        const entries = this.cache.entries;
        return Object.prototype.hasOwnProperty.call(entries, sentence) ? entries[sentence] : null;
    }

    /** The note a cache entry should be tied to (null for image text / deleted notes). */
    resolveOwner(opts = {}) {
        const p = opts.noOwner ? null : (opts.filePath ?? this.currentFile?.path ?? null);
        return p && this.app.vault.getAbstractFileByPath(p) ? p : null;
    }

    // ---- index of sentences that ARE translations already (target -> target must never be requested) ----
    translatedKey(lang, text) { return lang + '\u0001' + String(text).trim(); }

    getTranslatedIndex() {
        if (!this.translatedIndex) {
            this.translatedIndex = new Set();
            for (const [key, e] of Object.entries(this.cache.entries)) {
                if (!e.t || !e.l || e.t === key || e.t.includes('\u00abOBS_TR_') || key.includes('<a i="')) continue;
                this.indexTranslation(e.l, e.t);
            }
        }
        return this.translatedIndex;
    }

    indexTranslation(lang, text) {
        if (!text || !String(text).trim()) return;
        const idx = this.getTranslatedIndex();
        for (const { sentence } of this.splitIntoSentences(String(text).trim())) {
            if (sentence.trim()) idx.add(this.translatedKey(lang, sentence));
        }
    }

    isKnownTranslation(sentence, lang) {
        return this.getTranslatedIndex().has(this.translatedKey(lang, sentence));
    }

    /** Scripts that identify a target language reliably (Latin-script languages are not detectable this way). */
    static LANG_SCRIPT_RE = {
        ar: /\p{Script=Arabic}/gu,
        he: /\p{Script=Hebrew}/gu,
        iw: /\p{Script=Hebrew}/gu,
        ko: /\p{Script=Hangul}/gu,
        th: /\p{Script=Thai}/gu,
        el: /\p{Script=Greek}/gu,
        hi: /\p{Script=Devanagari}/gu,
        ru: /\p{Script=Cyrillic}/gu,
    };

    /** True when most letters of the text are written in the script of the target language. */
    isMostlyInLanguage(text, lang) {
        const re = AutoTranslatePlugin.LANG_SCRIPT_RE[String(lang || '').toLowerCase().split(/[-_]/)[0]];
        if (!re) return false;
        const letters = (String(text).match(/\p{L}/gu) || []).length;
        if (!letters) return false;
        const inScript = (String(text).match(re) || []).length;
        return inScript / letters >= 0.6;
    }

    async translateSentence(sentence, filePath) {
        const { processed, placeholders, signature, useHTML } = this.protectTerms(sentence);
        const lang = this.settings.targetLanguage;

        // 1) Cache hit: same sentence, same rule set, same language/mode.
        //    The rules' replacement text is read from settings right now, so
        //    changing "cat -> X" to "cat -> Y" shows Y immediately, no clearing needed.
        const entry = this.getCacheEntry(sentence);
        // Never tie an entry to a note that has just been deleted (in-flight translation).
        const owner = filePath && this.app.vault.getAbstractFileByPath(filePath) ? filePath : null;
        if (entry && entry.s === signature && entry.l === lang && entry.h === useHTML) {
            if (owner && !entry.files.includes(owner)) {
                entry.files.push(owner);
                this.saveCacheDebounced();
            }
            const text = this.restorePlaceholders(entry.t, placeholders, useHTML);
            this.indexTranslation(lang, text);
            return { text, cached: true };
        }

        // 1b) The text is itself a stored translation into the target language (e.g. the DOM
        //     still holds translated text): use the stored data, never send it out again.
        if (!entry && this.isKnownTranslation(sentence, lang)) {
            return { text: sentence, cached: true };
        }

        // 1c) The sentence is already written in the target language (e.g. Arabic note -> Arabic):
        //     never request it and never cache it. Manual / do-not-translate rules still apply.
        if (this.isMostlyInLanguage(sentence, lang)) {
            return { text: this.restorePlaceholders(processed, placeholders, useHTML), cached: true };
        }

        // 2) Nothing to translate (only placeholders / symbols / numbers).
        const bare = processed.replace(/<span[^>]*>|<\/span>/g, '').replace(/\u00abOBS_TR_\d+\u00bb/g, '');
        if (!/\p{L}/u.test(bare)) {
            return { text: this.restorePlaceholders(processed, placeholders, useHTML), cached: true };
        }

        // 3) Miss, or the rules / language changed for this sentence: translate again
        //    and REPLACE the old entry. A failed request throws and is NOT cached.
        let translated;
        try {
            const payload = useHTML ? this.escapeForHtmlMode(processed) : processed;
            if (payload.length > this.settings.maxChunkSize) translated = await this.translateLongText(payload);
            else translated = await this.getTranslation(payload);
            if (useHTML && translated) translated = this.decodeFromHtmlMode(translated);
        } catch (err) {
            console.error('Translation error:', err);
            this.translationFailures = (this.translationFailures ?? 0) + 1; // lets the whole-file pass know it did not really translate
            return { text: this.restorePlaceholders(processed, placeholders, useHTML), cached: false, failed: true };
        }

        // A result the service left unchanged (text already in the target language, names, ...)
        // is cached too; otherwise it would be requested again on every render.
        if (translated?.trim()) {
            const files = new Set(entry?.files ?? []);
            if (owner) files.add(owner);
            this.cache.entries[sentence] = { t: translated, l: lang, s: signature, h: useHTML, files: [...files] };
            this.saveCacheDebounced();
            // A new entry was created: make sure outdated entries of this note go away.
            this.scheduleReconcile(owner);
        }
        const text = this.restorePlaceholders(translated || processed, placeholders, useHTML);
        if (translated?.trim()) this.indexTranslation(lang, text);
        return { text, cached: false };
    }

    // ---------- Synchronous, cache-only translation (no requests, no sleeps) ----------
    /** Sentence from the cache, or null when it would need a request. Rules are re-applied like in translateSentence(). */
    translateSentenceCached(sentence, filePath) {
        const { processed, placeholders, signature, useHTML } = this.protectTerms(sentence);
        const lang = this.settings.targetLanguage;
        const entry = this.getCacheEntry(sentence);
        const owner = filePath && this.app.vault.getAbstractFileByPath(filePath) ? filePath : null;
        if (entry && entry.s === signature && entry.l === lang && entry.h === useHTML) {
            if (owner && !entry.files.includes(owner)) { entry.files.push(owner); this.saveCacheDebounced(); }
            const text = this.restorePlaceholders(entry.t, placeholders, useHTML);
            this.indexTranslation(lang, text);
            return text;
        }
        if (!entry && this.isKnownTranslation(sentence, lang)) return sentence;
        if (this.isMostlyInLanguage(sentence, lang)) return this.restorePlaceholders(processed, placeholders, useHTML);
        const bare = processed.replace(/<span[^>]*>|<\/span>/g, '').replace(/\u00abOBS_TR_\d+\u00bb/g, '');
        if (!/\p{L}/u.test(bare)) return this.restorePlaceholders(processed, placeholders, useHTML);
        return null;
    }

    translateSegmentCached(text, opts = {}) {
        if (!text?.trim()) return text;
        const filePath = opts.noOwner ? null : (opts.filePath ?? this.currentFile?.path ?? null);
        const parts = [];
        for (const { sentence, trailing } of this.splitIntoSentences(text)) {
            if (!sentence.trim()) { parts.push(sentence + trailing); continue; }
            const t = this.translateSentenceCached(sentence, filePath);
            if (t === null) return null;
            parts.push(t + trailing);
        }
        return parts.join('');
    }

    /**
     * A line with formatted pieces (or one too long for a request) can end up cached sentence by
     * sentence only, with no line entry. Read those sentences back; null if any is missing.
     */
    translateLineFromSentences(nodes, opts = {}) {
        const filled = nodes.filter(t => t.trim());
        if (filled.length < 2 && filled.join('').trim().length <= this.settings.maxChunkSize / 2) return null;
        const out = [];
        for (const t of nodes) {
            if (!t.trim()) { out.push(t); continue; }
            const r = this.translateSegmentCached(t.trim(), opts);
            if (r === null) return null;
            out.push(t.match(/^\s*/)[0] + r + t.match(/\s*$/)[0]);
        }
        return out;
    }

    /** One line from the cache (texts for every node of the line) or null. */
    translateLineGroupCached(nodes, opts = {}) {
        const lang = this.settings.targetLanguage;
        const idx = [];
        nodes.forEach((t, i) => { if (t.trim()) idx.push(i); });
        if (!idx.length) return nodes.slice();
        const cores = idx.map(i => nodes[i].trim());
        const rebuild = (pieces) => {
            const out = nodes.slice();
            idx.forEach((i, k) => {
                const lead = nodes[i].match(/^\s*/)[0];
                const trail = nodes[i].match(/\s*$/)[0];
                out[i] = lead + String(pieces[k]).trim() + trail;
            });
            return out;
        };
        if (cores.every(c => this.splitIntoSentences(c).every(({ sentence }) => !sentence.trim() || this.isKnownTranslation(sentence, lang)))) return nodes.slice();

        let counter = 0, useHTML = false;
        const placeholders = new Map();
        const sigs = [];
        const processedPieces = cores.map(c => {
            const r = this.protectTerms(c, counter);
            counter = r.next;
            r.placeholders.forEach((v, k) => placeholders.set(k, v));
            if (r.signature) sigs.push(r.signature);
            useHTML = r.useHTML;
            return r.processed;
        });
        const signature = sigs.join('\u0002');
        const restoreAll = (pieces) => pieces.map(x => this.restorePlaceholders(x, placeholders, useHTML));

        if (this.isMostlyInLanguage(cores.join(' '), lang)) return rebuild(restoreAll(processedPieces));
        if (!processedPieces.some(x => /\p{L}/u.test(x.replace(/<span[^>]*>|<\/span>/g, '').replace(/\u00abOBS_TR_\d+\u00bb/g, '')))) {
            return rebuild(restoreAll(processedPieces));
        }

        const entry = this.getCacheEntry(this.buildLineKey(nodes));
        if (entry && entry.s === signature && entry.l === lang && entry.h === useHTML) {
            const pieces = this.parseLineResult(entry.t, idx.length);
            if (pieces) {
                const owner = (() => {
                    const p = opts.noOwner ? null : (opts.filePath ?? this.currentFile?.path ?? null);
                    return p && this.app.vault.getAbstractFileByPath(p) ? p : null;
                })();
                if (owner && !entry.files.includes(owner)) { entry.files.push(owner); this.saveCacheDebounced(); }
                const texts = rebuild(restoreAll(pieces));
                idx.forEach(i => this.indexTranslation(lang, texts[i]));
                return texts;
            }
        }
        return this.translateLineFromSentences(nodes, opts);
    }

    translateForeignWordCached(word, owner = null) {
        const hit = this.cache.words[this.settings.targetLanguage + '|' + word];
        if (!hit || !Object.prototype.hasOwnProperty.call(this.cache.words, this.settings.targetLanguage + '|' + word)) return null;
        if (owner && !hit.files.includes(owner)) { hit.files.push(owner); this.saveCacheDebounced(); }
        return hit.t;
    }

    replaceForeignWordsCached(text, skip, owner = null) {
        const allowed = TARGET_SCRIPT_RE[this.settings.targetLanguage] || LATIN_RE;
        const parts = text.split(PROTECTED_SPAN_RE);
        for (let i = 0; i < parts.length; i += 2) {
            const seg = parts[i];
            const found = new Map();
            for (const m of seg.matchAll(WORD_TOKEN_RE)) {
                const w = m[0];
                if (found.has(w) || skip.has(w.toLowerCase()) || !this.isForeignWord(w, allowed)) continue;
                const t = this.translateForeignWordCached(w, owner);
                if (t === null) return null;
                found.set(w, t);
            }
            if (!found.size) continue;
            parts[i] = seg.replace(WORD_TOKEN_RE, w => (found.has(w) ? found.get(w) : w));
        }
        return parts.join('');
    }

    /** The finished HTML of an element from the cache only, or null when anything is missing. */
    translateHTMLStringCached(originalHTML, opts = {}) {
        const textNodes = this.extractTextFromHTML(originalHTML);
        let texts;
        if (this.settings.translationUnit === 'line') {
            texts = new Array(textNodes.length);
            for (const group of this.groupTextNodesByLine(originalHTML)) {
                const r = this.translateLineGroupCached(group.map(i => textNodes[i]), opts);
                if (!r) return null;
                group.forEach((i, j) => { texts[i] = r[j]; });
            }
            for (let i = 0; i < texts.length; i++) if (texts[i] === undefined) texts[i] = textNodes[i];
        } else {
            texts = [];
            for (const original of textNodes) {
                const trimmed = original.trim();
                if (!trimmed) { texts.push(original); continue; }
                const t = this.translateSegmentCached(trimmed, opts);
                if (t === null) return null;
                texts.push(original.match(/^\s*/)[0] + t + original.match(/\s*$/)[0]);
            }
        }
        if (this.settings.translateEverything) {
            const owner = this.resolveOwner(opts);
            const flags = this.getTextNodeSkipFlags(originalHTML);
            const skip = this.buildProtectedWordSet();
            for (let i = 0; i < texts.length; i++) {
                if (flags[i] || !texts[i] || !texts[i].trim()) continue;
                const r = this.replaceForeignWordsCached(texts[i], skip, owner);
                if (r === null) return null;
                texts[i] = r;
            }
        }
        return this.rebuildHTML(originalHTML, textNodes, texts);
    }

    translateElementFromCache(el) {
        const original = this.originalContents.get(el);
        if (!original || el.tagName === 'PRE') return null; // code blocks keep the regular path
        try { return this.translateHTMLStringCached(original, {}); }
        catch (err) { console.error('Cached translation failed:', err); return null; }
    }

    /**
     * Puts every translation that is completely in the cache on screen, synchronously.
     * all=false: only elements near the viewport (used after DOM re-renders).
     * all=true : the whole note at once ("Apply cached translations to the whole note").
     */
    applyCachedElements(container, all = false) {
        if (!container || !this.currentFile) return;
        const cRect = container.getBoundingClientRect();
        const margin = this.settings.preloadDistance || 500;
        for (const el of container.querySelectorAll(this.targetSelectors)) {
            if (!el.isConnected || el.dataset.translated === 'true') continue;
            if (el.parentElement?.closest('[data-translated="true"]')) continue;
            if (this.cacheMissed.has(el)) continue;
            if (!this.originalContents.has(el)) continue; // recorded by observeTargets()
            if (!all) {
                const r = el.getBoundingClientRect();
                if (r.bottom < cRect.top - margin || r.top > cRect.bottom + margin) continue;
            }
            const html = this.translateElementFromCache(el);
            if (html === null) { this.cacheMissed.add(el); continue; }
            this.translationCache.set(el, html);
            this.applyTranslation(el, html);
        }
    }

    // ---------- Cache pruning ----------
    scheduleReconcile(path) {
        if (!path) return;
        this.pendingReconcile.add(path);
        this.reconcileDebounced();
    }

    /**
     * Letters/digits only (HTML entities decoded). Rendered text and raw markdown differ in
     * markup, quotes, entities and whitespace; comparing only the letters is tolerant of all of it.
     */
    normForMatch(str) {
        const chr = (n) => { try { return String.fromCodePoint(n); } catch { return ''; } };
        return String(str)
            .replace(/&#x([0-9a-f]+);/gi, (_, h) => chr(parseInt(h, 16)))
            .replace(/&#(\d+);/g, (_, d) => chr(parseInt(d, 10)))
            .replace(/&(?:amp|lt|gt|quot|apos|nbsp);/gi, '')
            .normalize('NFC')
            .replace(/[^\p{L}\p{N}\p{M}]+/gu, '');
    }

    /**
     * Removes this note's claim on every cached sentence AND foreign-word translation that is
     * no longer in the note (edited sentence, deleted paragraph). Entries nobody claims any
     * more are deleted from the cache (and therefore from the storage file).
     */
    /**
     * The exact sentences the translator would produce for this note: the note is rendered
     * off-screen (same way as the whole-file pass) and split with the same code path.
     * Returns null when that is not possible (the caller then falls back to the loose check).
     */
    async collectNoteSentences(file, raw) {
        const body = this.stripFrontmatter(raw);
        const exact = new Set();
        let codeHay = '';
        const comp = new Component();
        comp.load();
        try {
            const host = document.createElement('div');
            if (typeof MarkdownRenderer.render === 'function') {
                await MarkdownRenderer.render(this.app, body, host, file.path, comp);
            } else {
                await MarkdownRenderer.renderMarkdown(body, host, file.path, comp);
            }
            await sleep(50);
            const elements = [...host.querySelectorAll(this.targetSelectors)];
            if (!elements.length) return null;
            for (const el of elements) {
                if (el.tagName === 'PRE') { codeHay += this.normForMatch(el.textContent || ''); continue; }
                const nodes = this.extractTextFromHTML(el.innerHTML);
                for (const node of nodes) {
                    const t = node.trim();
                    if (!t) continue;
                    for (const { sentence } of this.splitIntoSentences(t)) {
                        const n = this.normForMatch(sentence);
                        if (n) exact.add(n);
                    }
                }
                // "Whole line" mode: the key of every line (both modes are kept valid, so switching loses nothing)
                for (const group of this.groupTextNodesByLine(el.innerHTML)) {
                    const n = this.normForMatch(this.buildLineKey(group.map(i => nodes[i])));
                    if (n) exact.add(n);
                }
            }
        } catch (err) {
            console.error('collectNoteSentences failed:', err);
            return null;
        } finally {
            comp.unload();
        }
        return { exact, codeHay };
    }

    async reconcileFileCache(file) {
        let raw;
        try { raw = await this.app.vault.read(file); } catch { return; }
        const hay = this.normForMatch(raw);
        const tokens = new Set(raw.match(WORD_TOKEN_RE) || []);
        const ownedTranslations = [];
        let changed = false;

        // Strict mode: an entry survives only if its text is still a whole sentence of the note
        // (or, for code blocks, still inside the code). A fragment of a longer sentence no longer counts.
        const strict = this.shouldTranslate(file) ? await this.collectNoteSentences(file, raw) : null;

        for (const [key, entry] of Object.entries(this.cache.entries)) {
            if (!entry.files || !entry.files.includes(file.path)) continue;
            const needle = this.normForMatch(key);
            let keep = !!needle && hay.includes(needle);
            if (keep && strict) keep = strict.exact.has(needle) || strict.codeHay.includes(needle);
            if (keep) { ownedTranslations.push(entry.t || ''); continue; }
            entry.files = entry.files.filter(f => f !== file.path);
            if (entry.files.length === 0) delete this.cache.entries[key];
            changed = true;
        }
        if (changed) this.translatedIndex = null; // rebuilt lazily from the remaining entries

        // Foreign words: kept while the note still contains the word (or a kept translation does).
        const keptTokens = new Set(ownedTranslations.join(' ').match(WORD_TOKEN_RE) || []);
        for (const [key, w] of Object.entries(this.cache.words)) {
            if (!w.files.includes(file.path)) continue;
            const word = key.slice(key.indexOf('|') + 1);
            if (tokens.has(word) || keptTokens.has(word)) continue;
            const needle = this.normForMatch(word);
            if (!needle || hay.includes(needle)) continue;
            w.files = w.files.filter(f => f !== file.path);
            if (w.files.length === 0) delete this.cache.words[key];
            changed = true;
        }
        if (changed) this.saveCacheDebounced();
    }

    /** Re-check every note that owns cache data (startup: catches edits made while the plugin was off). */
    async reconcileAllFiles() {
        const paths = new Set();
        for (const e of Object.values(this.cache.entries)) for (const f of e.files || []) paths.add(f);
        for (const w of Object.values(this.cache.words)) for (const f of w.files || []) paths.add(f);
        for (const path of paths) {
            const f = this.app.vault.getAbstractFileByPath(path);
            if (f && f.extension === 'md') {
                await this.reconcileFileCache(f);
                await sleep(0);
            }
        }
    }

    /** One-time migration: word translations saved by older versions have no owner note. */
    async claimUnownedWords() {
        const pending = new Map(Object.entries(this.cache.words).filter(([, w]) => !w.files.length));
        if (!pending.size) return;
        for (const f of this.app.vault.getMarkdownFiles()) {
            if (!pending.size) break;
            let raw;
            try { raw = await this.app.vault.cachedRead(f); } catch { continue; }
            const tokens = new Set(raw.match(WORD_TOKEN_RE) || []);
            for (const [key, w] of pending) {
                if (tokens.has(key.slice(key.indexOf('|') + 1))) {
                    w.files.push(f.path);
                    pending.delete(key);
                }
            }
            await sleep(0);
        }
        // not used by any note any more -> gone
        for (const key of pending.keys()) delete this.cache.words[key];
        this.saveCacheDebounced();
    }

    /**
     * One-time style clean-up of data created by earlier versions:
     *  - entries whose source text is already in the target language (Arabic -> Arabic),
     *  - claims of notes that do not have `translate: true`.
     * A note whose metadata is not indexed yet is left alone (never guess).
     */
    purgeInvalidEntries() {
        const lang = this.settings.targetLanguage;
        let changed = false;
        const notTranslated = new Map();
        const isUntranslatedNote = (path) => {
            if (notTranslated.has(path)) return notTranslated.get(path);
            const f = this.app.vault.getAbstractFileByPath(path);
            let res = false;
            if (f && f.extension === 'md' && this.app.metadataCache.getFileCache(f)) res = !this.shouldTranslate(f);
            notTranslated.set(path, res);
            return res;
        };
        for (const [key, entry] of Object.entries(this.cache.entries)) {
            if (entry.l === lang && this.isMostlyInLanguage(key, lang)) {
                delete this.cache.entries[key];
                changed = true;
                continue;
            }
            if (!entry.files || entry.files.length === 0) continue;
            const alive = entry.files.filter(f => !isUntranslatedNote(f));
            if (alive.length === entry.files.length) continue;
            changed = true;
            if (alive.length === 0) delete this.cache.entries[key];
            else entry.files = alive;
        }
        for (const [key, w] of Object.entries(this.cache.words)) {
            if (!w.files || w.files.length === 0) continue;
            const alive = w.files.filter(f => !isUntranslatedNote(f));
            if (alive.length === w.files.length) continue;
            changed = true;
            if (alive.length === 0) delete this.cache.words[key];
            else w.files = alive;
        }
        for (const p of Object.keys(this.cache.fullFiles || {})) {
            if (isUntranslatedNote(p)) { delete this.cache.fullFiles[p]; changed = true; }
        }
        if (changed) {
            this.translatedIndex = null;
            this.saveCacheDebounced();
        }
    }

    /** Remove claims of notes that no longer exist; delete entries nobody claims any more. */
    pruneMissingFiles() {
        let changed = false;
        for (const [key, entry] of Object.entries(this.cache.entries)) {
            if (!entry.files || entry.files.length === 0) continue; // image text: not owned by a note
            const alive = entry.files.filter(f => this.app.vault.getAbstractFileByPath(f));
            if (alive.length === entry.files.length) continue;
            changed = true;
            if (alive.length === 0) delete this.cache.entries[key];
            else entry.files = alive;
        }
        for (const [key, w] of Object.entries(this.cache.words)) {
            if (w.files.length === 0) continue; // handled by claimUnownedWords()
            const alive = w.files.filter(f => this.app.vault.getAbstractFileByPath(f));
            if (alive.length === w.files.length) continue;
            changed = true;
            if (alive.length === 0) delete this.cache.words[key];
            else w.files = alive;
        }
        if (changed) this.saveCacheDebounced();
    }

    /** A note (or folder) was deleted. */
    removePathFromCache(path) {
        const hit = (f) => f === path || f.startsWith(path + '/');
        let changed = false;
        for (const p of Object.keys(this.cache.fullFiles || {})) {
            if (hit(p)) { delete this.cache.fullFiles[p]; changed = true; }
        }
        for (const [key, entry] of Object.entries(this.cache.entries)) {
            if (!entry.files || !entry.files.some(hit)) continue;
            entry.files = entry.files.filter(f => !hit(f));
            if (entry.files.length === 0) delete this.cache.entries[key];
            changed = true;
        }
        for (const [key, w] of Object.entries(this.cache.words)) {
            if (!w.files.some(hit)) continue;
            w.files = w.files.filter(f => !hit(f));
            if (w.files.length === 0) delete this.cache.words[key];
            changed = true;
        }
        if (changed) this.saveCacheDebounced();
    }

    /** A note (or folder) was renamed / moved. */
    renamePathInCache(oldPath, newPath) {
        let changed = false;
        const ff = this.cache.fullFiles || {};
        for (const p of Object.keys(ff)) {
            if (p === oldPath) { ff[newPath] = ff[p]; delete ff[p]; changed = true; }
            else if (p.startsWith(oldPath + '/')) { ff[newPath + p.slice(oldPath.length)] = ff[p]; delete ff[p]; changed = true; }
        }
        const remap = (f) => {
            if (f === oldPath) { changed = true; return newPath; }
            if (f.startsWith(oldPath + '/')) { changed = true; return newPath + f.slice(oldPath.length); }
            return f;
        };
        for (const entry of Object.values(this.cache.entries)) {
            if (entry.files) entry.files = entry.files.map(remap);
        }
        for (const w of Object.values(this.cache.words)) {
            w.files = w.files.map(remap);
        }
        if (changed) this.saveCacheDebounced();
    }

    /**
     * Build regex for a term. If the term is a single word (letters/numbers/underscore),
     * add word boundaries to avoid partial matches.
     */
    buildRegexForTerm(term) {
        const escaped = escapeRegExp(term);
        // Single word: only word characters
        if (/^\w+$/.test(term)) {
            return new RegExp(`\\b${escaped}\\b`, 'g');
        }
        return new RegExp(escaped, 'g');
    }

    async translateLongText(text) {
        const maxLength = this.settings.maxChunkSize;
        if (text.length <= maxLength) return await this.getTranslation(text);

        const chunks = this.splitTextRespectingPlaceholders(text, maxLength);
        const translatedChunks = [];
        for (let i = 0; i < chunks.length; i++) {
            translatedChunks.push(await this.getTranslation(chunks[i]));
            if (i < chunks.length - 1) await sleep(50);
        }
        return translatedChunks.join('');
    }

    splitTextRespectingPlaceholders(text, maxLen) {
        const chars = [...text];
        const placeholderPattern = /«OBS_TR_\d+»/g;
        const chunks = [];
        let start = 0;

        while (start < chars.length) {
            let end = start + maxLen;
            if (end >= chars.length) {
                chunks.push(chars.slice(start).join(''));
                break;
            }

            const slice = chars.slice(start, end).join('');
            let cutSafe = end;
            placeholderPattern.lastIndex = 0;
            let match;
            while ((match = placeholderPattern.exec(slice)) !== null) {
                const phEndInSlice = match.index + match[0].length;
                if (match.index < end && phEndInSlice > slice.length) {
                    cutSafe = start + phEndInSlice;
                    break;
                }
            }

            if (cutSafe > chars.length) cutSafe = chars.length;
            if (cutSafe <= start) cutSafe = Math.min(start + maxLen, chars.length);

            chunks.push(chars.slice(start, cutSafe).join(''));
            start = cutSafe;
        }

        return chunks;
    }

    /** Raw translation request. Throws on failure (caching happens per sentence in translateSentence()). */
    async getTranslation(text) {
        if (this.pendingTranslations.has(text)) return this.pendingTranslations.get(text);

        const promise = (async () => {
            try {
                const translated = await this.translateText(text);
                if (!translated?.trim()) throw new Error('Empty translation response');
                return translated;
            } finally {
                this.pendingTranslations.delete(text);
            }
        })();

        this.pendingTranslations.set(text, promise);
        return promise;
    }

    async translateText(text) {
        switch (this.settings.translationService) {
            case 'google': return this.translateWithGoogle(text);
            case 'gemini': return this.translateWithGemini(text);
            case 'custom': return this.translateWithCustomAPI(text);
            default: return this.translateWithGoogle(text);
        }
    }

    // ---------- Translation services ----------
    async translateWithGoogle(text) {
        const sourceLang = this.getSourceLang(text);
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${this.settings.targetLanguage}&dt=t&format=html&q=${encodeURIComponent(text)}`;
        let data;
        try {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`Google Translate HTTP ${resp.status}`);
            data = await resp.json();
        } catch (e) {
            const r = await requestUrl({ url, method: 'GET' });
            data = r.json;
        }
        if (!Array.isArray(data?.[0])) throw new Error('Unexpected Google response');
        // Google returns the text in segments and sometimes drops the whitespace between them:
        // give back the whitespace the original segment had, otherwise words get glued together.
        return data[0]
            .filter(item => Array.isArray(item) && item[0] != null)
            .map(item => {
                let t = String(item[0]);
                const src = typeof item[1] === 'string' ? item[1] : '';
                const lead = src.match(/^\s+/)?.[0];
                const trail = src.match(/\s+$/)?.[0];
                if (lead && !/^\s/.test(t)) t = lead + t;
                if (trail && !/\s$/.test(t)) t += trail;
                return t;
            })
            .join('');
    }

    async translateWithGemini(text) {
        if (!this.settings.geminiApiKey) throw new Error('Gemini API key not configured');

        const model = this.settings.geminiModel || 'gemini-2.5-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.settings.geminiApiKey}`;
        const langName = this.getLanguageName(this.settings.targetLanguage);
        const prompt = `You are a professional translator. Translate the following text into natural, fluent ${langName} — the way a native speaker would write it, not word-for-word. Translate sentence by sentence, preserving the meaning, tone, and intent of each sentence. Do not add, remove, or summarise content. IMPORTANT: Keep all placeholders that look like «OBS_TR_*» EXACTLY as they are (including the guillemets «»). Do not modify, translate, split, or reorder them. If the text contains tags like <a i="0">...</a>, keep every tag exactly (same number, opening and closing) and translate only the text inside it. Keep the spaces between words. Return ONLY the translated text, with no preamble or explanation.\n\nText: ${text}`;

        const body = {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 2048,
                topP: 0.8,
                topK: 40
            }
        };

        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (!resp.ok) {
            const errorText = await resp.text();
            if (resp.status === 403 || resp.status === 401) throw new Error('Invalid Gemini API key');
            if (resp.status === 429) throw new Error('Rate limit exceeded');
            throw new Error(`Gemini API error: ${resp.status} - ${errorText}`);
        }

        const data = await resp.json();
        const translated = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!translated) throw new Error('Unexpected Gemini response format');
        return translated.trim().replace(/^["']|["']$/g, '');
    }

    async translateWithCustomAPI(text) {
        if (!this.settings.customApiUrl) throw new Error('Custom API URL not configured');

        let headers = {};
        try {
            headers = JSON.parse(this.settings.customApiHeaders);
        } catch {
            console.warn('Invalid custom API headers, using {}');
        }

        let bodyObj;
        try {
            bodyObj = JSON.parse(this.settings.customApiBodyTemplate);
        } catch {
            throw new Error('Custom API body template is not valid JSON');
        }
        this.replacePlaceholdersInObject(bodyObj, text, this.settings.targetLanguage);

        const resp = await fetch(this.settings.customApiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(bodyObj)
        });

        if (!resp.ok) throw new Error(`Custom API HTTP ${resp.status}`);
        const data = await resp.json();

        const path = this.settings.customApiResponsePath.split('.');
        let result = data;
        for (const key of path) {
            if (result && typeof result === 'object') result = result[key];
            else throw new Error(`Invalid response path: ${this.settings.customApiResponsePath}`);
        }
        if (typeof result !== 'string') throw new Error('Translation result is not a string');
        return result;
    }

    replacePlaceholdersInObject(obj, text, targetLang) {
        if (typeof obj === 'string') {
            return obj.replace(/\{\{text\}\}/g, text).replace(/\{\{targetLang\}\}/g, targetLang);
        }
        if (Array.isArray(obj)) {
            return obj.map(item => this.replacePlaceholdersInObject(item, text, targetLang));
        }
        if (obj && typeof obj === 'object') {
            for (const key of Object.keys(obj)) {
                obj[key] = this.replacePlaceholdersInObject(obj[key], text, targetLang);
            }
        }
        return obj;
    }

    /**
     * Determine the source language code for Google Translate based on text content.
     * This improves accuracy for mixed‑script texts by choosing the dominant language.
     */
    getSourceLang(text) {
        if (this.settings.sourceLanguage && this.settings.sourceLanguage !== 'auto') {
            return this.settings.sourceLanguage;
        }

        // Count CJK characters (Han, Hiragana, Katakana)
        const cjkCount = (text.match(/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/g) || []).length;
        const totalChars = text.replace(/\s/g, '').length;
        if (totalChars > 0 && cjkCount / totalChars > 0.6) {
            return 'zh'; // approximate; could be improved with language detection lib
        }
        // Default to auto
        return 'auto';
    }

    getLanguageName(langCode) {
        const map = {
            ar: 'Arabic', en: 'English', fr: 'French', es: 'Spanish',
            de: 'German', ja: 'Japanese', ko: 'Korean', zh: 'Chinese',
            ru: 'Russian', pt: 'Portuguese', it: 'Italian', nl: 'Dutch', tr: 'Turkish'
        };
        return map[langCode] || langCode;
    }

    // ---------- DOM manipulation ----------
    applyTranslation(el, translatedHTML) {
        if (!el?.isConnected) return;
        if (el.dataset.translated === 'true') return; // already showing its translation: do not re-render it
        if (!this.originalContents.has(el)) {
            this.originalContents.set(el, el.innerHTML);
        }
        el.innerHTML = translatedHTML;
        el.dataset.translated = 'true';
        // Never force a text direction on code blocks — the code itself is
        // always LTR regardless of the target language, and applying dir="rtl"
        // to the <pre> flips the entire block layout.
        if (el.tagName !== 'PRE') {
            if (this.settings.targetLanguage === 'ar') el.setAttribute('dir', 'rtl');
            else el.removeAttribute('dir');
        }
        // After innerHTML replacement, any <img> nodes inside this element are
        // fresh DOM nodes (the old ones were destroyed). Queue them for image
        // translation now that they exist in the live DOM.
        if (this.settings.imageTranslationEnabled) {
            for (const img of el.querySelectorAll('img')) {
                if (!this.isBannerImage(img)) this.queueImageTranslation(img);
            }
        }
    }

    restoreOriginal(el) {
        if (!el?.isConnected) return;
        const original = this.originalContents.get(el);
        if (original && el.dataset.translated === 'true') {
            el.innerHTML = original;
            delete el.dataset.translated;
            el.removeAttribute('dir');
        }
    }
};

// ---------- Interface translation (community plugins only) ----------
const CORE_VIEW_TYPES = new Set(['markdown', 'file-explorer', 'search', 'bookmarks', 'tag', 'backlink',
    'outgoing-link', 'outline', 'graph', 'localgraph', 'canvas', 'image', 'audio', 'video', 'pdf', 'empty',
    'file-properties', 'all-properties', 'webviewer', 'webviewer-history', 'sync', 'release-notes', 'bases']);
// Never touched: code, editors, note content, file names and suggestion lists.
const UI_SKIP = 'code, pre, kbd, svg, style, script, textarea, .cm-editor, [contenteditable="true"], '
    + '.nav-file-title, .nav-folder-title, .suggestion-item, .notranslate, '
    + '.auto-translate-img-wrapper, .workspace-tab-header, .view-header-title, .view-header-title-parent, .inline-title';
// Inside plugin views, rendered notes and tree entries are your own content.
const VIEW_SKIP = UI_SKIP + ', .markdown-rendered, .tree-item-inner';
// Inside plugin views only controls and labels are translated, so your own data is left alone.
const VIEW_CONTROLS = 'button, label, summary, th, h1, h2, h3, h4, h5, h6, option, input, textarea, [aria-label], '
    + '[placeholder], [data-placeholder], [data-tooltip], [title], '
    + '.setting-item-name, .setting-item-description, .pane-empty';
const UI_ATTRS = ['aria-label', 'aria-placeholder', 'placeholder', 'data-placeholder', 'data-tooltip', 'title', 'alt'];

class InterfaceTranslator {
    constructor(plugin) {
        this.plugin = plugin;
        this.app = plugin.app;
        this.active = false;
        this.cache = null;
        this.records = new Map();   // node -> { slot: { original, translated } }
        this.commands = new Map();  // command -> { original, translated }
        this.queue = new Set();
        this.failed = new Map();    // text -> { count, until }
        this.pending = new Set();   // texts inside a request that has not finished yet
        this.busy = false;          // only one request at a time
        this.pausedUntil = 0;       // set after "429 Too Many Requests"
        this.backoff = 0;
        this.roots = new WeakSet(); // containers known to belong to plugins
        this.observers = new Map(); // document -> { observer, onClick }
        this.pluginClick = 0;
        this.browserTexts = new Set(); // original names and descriptions seen in the browser
        // Browsing results live in memory only and are dropped when the browser closes.
        this.browsing = false;
        this.browserOpen = false;
        this.temp = {};
        this.keepKeys = new Set();     // texts used by installed plugins: these are saved
        this.images = new Map();       // src -> regions (null while waiting or after a failure)
        this.browserImages = new Set();
        this.imageChain = Promise.resolve();
        this.patches = [];
    }

    get lang() {
        const code = this.plugin.settings.targetLanguage;
        return code === 'zh' ? 'zh-CN' : code;
    }

    get cachePath() {
        return normalizePath(this.plugin.manifest.dir + '/interface-cache.json');
    }

    async start() {
        if (this.active || this.plugin.unloaded) return;
        this.active = true;
        if (!this.cache) {
            try { this.cache = JSON.parse(await this.app.vault.adapter.read(this.cachePath)); }
            catch { this.cache = {}; }
        }
        if (!this.active) return;
        this.patch(Menu.prototype, 'addItem', (original, fromPlugin, self) => function (callback) {
            const mine = fromPlugin(new Error().stack);
            return original.call(this, item => {
                callback(item);
                if (!mine || !self.plugin.settings.interfaceMenus || !item.dom) return;
                // Cached titles are applied now, so native system menus get them too.
                const walker = document.createTreeWalker(item.titleEl || item.dom, NodeFilter.SHOW_TEXT);
                for (let n = walker.nextNode(); n; n = walker.nextNode()) self.apply(n, 'text');
                self.mark(item.dom);
            });
        });
        this.patch(Modal.prototype, 'open', (original, fromPlugin, self) => function (...args) {
            const mine = fromPlugin(new Error().stack);
            const result = original.apply(this, args);
            if (mine) self.mark(this.modalEl);
            return result;
        });
        this.patch(ItemView.prototype, 'addAction', (original, fromPlugin, self) => function (...args) {
            const mine = fromPlugin(new Error().stack);
            const el = original.apply(this, args);
            if (mine) self.mark(el);
            return el;
        });
        this.timer = window.setInterval(() => this.scan(), 1500);
        this.scan();
    }

    // Line 2 of the stack is the direct caller; Obsidian names plugin code "plugin:<id>".
    patch(proto, name, build) {
        const original = proto[name];
        const fromPlugin = stack => /plugin:/.test((stack || '').split('\n')[2] || '');
        const wrapped = build(original, fromPlugin, this);
        proto[name] = wrapped;
        this.patches.push({ proto, name, original, wrapped });
    }

    mark(el) {
        el.dataset.itx = 'true';
        window.setTimeout(() => this.scan(), 0);
    }

    async stop() {
        if (!this.active) return;
        this.active = false;
        window.clearInterval(this.timer);
        window.clearTimeout(this.scanTimer);
        window.clearTimeout(this.pumpTimer);
        this.scanTimer = this.pumpTimer = null;
        for (const [doc, { observer, onClick }] of this.observers) {
            observer.disconnect();
            doc.removeEventListener('click', onClick, true);
        }
        this.observers.clear();
        for (const { proto, name, original, wrapped } of this.patches.reverse()) {
            if (proto[name] === wrapped) proto[name] = original;
        }
        this.patches = [];
        this.queue.clear();
        for (const [node, slots] of this.records) {
            for (const [slot, r] of Object.entries(slots)) {
                if (this.read(node, slot) === r.translated) this.write(node, slot, r.original);
            }
        }
        this.records.clear();
        this.forgetBrowser();
        for (const [command, r] of this.commands) {
            if (command.name === r.translated) command.name = r.original;
        }
        this.commands.clear();
        await this.save();
    }

    async save() {
        window.clearTimeout(this.saveTimer);
        this.saveTimer = null;
        if (!this.cache) return;
        try { await this.app.vault.adapter.write(this.cachePath, JSON.stringify(this.cache)); }
        catch (err) { console.error('Interface cache save failed:', err); }
    }

    async clearCache() {
        const wasActive = this.active;
        await this.stop();
        this.cache = {};
        this.failed.clear();
        await this.save();
        if (wasActive) await this.start();
    }

    soon() {
        if (this.scanTimer || !this.active) return;
        this.scanTimer = window.setTimeout(() => {
            this.scanTimer = null;
            this.scan();
        }, 100);
    }

    isPluginArea(target) {
        const setting = this.app.setting;
        if (setting?.tabContentContainer?.contains(target)) {
            return !!this.app.plugins.manifests[setting.activeTab?.id];
        }
        for (let el = target; el; el = el.parentElement) {
            if (this.roots.has(el) || el.dataset?.itx) return true;
        }
        return false;
    }

    // Watches for content that appears later, e.g. after pressing a button.
    watch(doc) {
        if (this.observers.has(doc)) return;
        const onClick = event => {
            this.pluginClick = this.isPluginArea(event.target) ? Date.now() : 0;
        };
        const observer = new MutationObserver(mutations => {
            const fromClick = Date.now() - this.pluginClick < 1500;
            for (const mutation of mutations) {
                for (const el of mutation.addedNodes) {
                    if (!fromClick || el.nodeType !== Node.ELEMENT_NODE) continue;
                    const popup = mutation.target === doc.body || el.matches('.notice');
                    if (!popup || el.matches('.tooltip, .workspace, .mod-settings') || el.querySelector('.mod-settings')) continue;
                    if (el.matches('.menu') && !this.plugin.settings.interfaceMenus) continue;
                    el.dataset.itx = 'true';
                }
            }
            this.soon();
        });
        doc.addEventListener('click', onClick, true);
        observer.observe(doc.body, { childList: true, subtree: true });
        this.observers.set(doc, { observer, onClick });
    }

    read(node, slot) {
        return slot === 'text' ? node.nodeValue : node.getAttribute(slot);
    }

    write(node, slot, value) {
        if (slot === 'text') node.nodeValue = value;
        else node.setAttribute(slot, value);
    }

    // Returns the translation if cached, otherwise queues it and returns null.
    // True when most letters already belong to the target language's own script.
    inTargetScript(text) {
        const script = { ar: TARGET_SCRIPT_RE.ar, ru: TARGET_SCRIPT_RE.ru, ko: /\p{Script=Hangul}/u }[this.lang];
        if (!script) return false;
        const letters = text.match(/\p{L}/gu) || [];
        return letters.filter(c => script.test(c)).length > letters.length / 2;
    }

    async detectLanguage(text) {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(text)}`;
        const response = await requestUrl({ url });
        return response.json?.[2];
    }

    lookup(text) {
        if (this.inTargetScript(text)) return null;
        const manual = this.plugin.settings.manualTranslations.find(m => m.from === text);
        if (manual) return manual.to;
        if (this.plugin.settings.doNotTranslate.includes(text)) return null;
        const numbers = [];
        const key = text.replace(/\d+(?:[.,:]\d+)*/g, n => `{${numbers.push(n) - 1}}`);
        const table = this.cache[this.lang] || {};
        if (Object.prototype.hasOwnProperty.call(table, key)) {
            return table[key].replace(/\{(\d+)\}/g, (match, i) => numbers[i] ?? match);
        }
        if (!this.browsing) this.keepKeys.add(key);
        const temporary = this.temp[this.lang] || {};
        if (Object.prototype.hasOwnProperty.call(temporary, key)) {
            // An installed plugin now uses a text first seen while browsing: keep it.
            if (!this.browsing) (this.cache[this.lang] || (this.cache[this.lang] = {}))[key] = temporary[key];
            return temporary[key].replace(/\{(\d+)\}/g, (match, i) => numbers[i] ?? match);
        }
        const failure = this.failed.get(key);
        if (!this.pending.has(key) && (!failure || (failure.count < 3 && Date.now() > failure.until))) {
            this.queue.add(key);
        }
        return null;
    }

    apply(node, slot) {
        const current = this.read(node, slot);
        if (!current || !/\p{L}{2}/u.test(current) || /^\s*(https?:|www\.)/.test(current)) return;
        const slots = this.records.get(node) || {};
        if (slots[slot]?.translated === current) return;
        const [, lead, core, trail] = current.match(/^(\s*)([\s\S]*?)(\s*)$/);
        const result = this.lookup(core.replace(/\s+/g, ' '));
        if (!result || result === core) return;
        const translated = lead + result + trail;
        slots[slot] = { original: current, translated };
        this.records.set(node, slots);
        this.write(node, slot, translated);
    }

    element(el, skip = UI_SKIP) {
        // An input box keeps its content, but its placeholder and label are interface text.
        const isField = el.matches('textarea, [contenteditable="true"]');
        if ((isField ? el.parentElement : el)?.closest(skip)) return;
        if (el.matches('input[type="button"], input[type="submit"]') && el.hasAttribute('value')) this.apply(el, 'value');
        for (const attr of UI_ATTRS) if (el.hasAttribute(attr)) this.apply(el, attr);
        // Options without a value attribute would change their value along with their text.
        if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', el.value);
    }

    tree(root, skip = UI_SKIP) {
        if (!root?.isConnected) return;
        this.roots.add(root);
        const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
        for (let node = root; node; node = walker.nextNode()) {
            if (node.nodeType === Node.ELEMENT_NODE) this.element(node, skip);
            else if (!node.parentElement.closest(skip)) this.apply(node, 'text');
        }
    }

    // Community plugin browser: the list, the details of the selected plugin and its README.
    translateBrowser(doc) {
        this.browsing = true;
        try {
            this.translateBrowserModals(doc);
        } finally {
            this.browsing = false;
        }
    }

    translateBrowserModals(doc) {
        doc.querySelectorAll('.modal').forEach(modal => {
            if (modal.matches('.mod-community-theme')) return;
            if (!modal.matches('.mod-community-modal, .mod-community-plugin')
                && !modal.querySelector('.community-item, .community-modal-details')) return;
            const list = [...modal.querySelectorAll('.community-item-name, .community-item-desc')];
            // The details panel repeats the list's texts, so remember their originals.
            for (const el of list) {
                for (const node of el.childNodes) {
                    if (node.nodeType !== Node.TEXT_NODE) continue;
                    const original = this.records.get(node)?.text?.original || node.nodeValue;
                    this.browserTexts.add(original.trim());
                }
            }
            this.browserOpen = true;
            list.forEach(el => this.tree(el));
            modal.querySelectorAll('.community-modal-readme img, .community-readme img, .markdown-rendered img')
                .forEach(img => this.browserImage(img));
            modal.querySelectorAll('.community-modal-info-name, .community-modal-info-desc, '
                + '.community-modal-readme, .community-readme, .community-modal-details .markdown-rendered')
                .forEach(el => this.tree(el));
            const details = modal.querySelector('.community-modal-details');
            if (!details) return;
            const walker = doc.createTreeWalker(details, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if (this.browserTexts.has(node.nodeValue.trim())) this.apply(node, 'text');
            }
        });
    }

    // Pictures in a README. Videos and animated GIFs are left alone.
    browserImage(img) {
        if (!this.plugin.settings.imageTranslationEnabled) return;
        const src = img.getAttribute('src') || '';
        if (!src || /\.(gif|svg)([?#]|$)|^data:image\/(gif|svg)|shields\.io|badge/i.test(src)) return;
        if (!img.complete || img.naturalWidth < 120 || img.naturalHeight < 60) return; // icons, badges
        const view = img.ownerDocument.defaultView;
        const box = img.getBoundingClientRect();
        if (box.bottom < 0 || box.top > view.innerHeight * 1.5) return; // wait until it is near the screen

        const key = this.lang + '|' + src;
        const regions = this.images.get(key);
        if (regions) {
            if (regions.length && !this.plugin.imageOverlays.has(img)) {
                this.browserImages.add(img);
                this.plugin.applyImageOverlay(img, regions).catch(err => console.warn(err));
            }
            return;
        }
        if (this.images.has(key)) return;
        this.images.set(key, null);
        const images = this.images;
        this.imageChain = this.imageChain.then(async () => {
            if (!this.active || images !== this.images) return; // browser was closed
            try {
                images.set(key, await this.readImage(img.src));
                this.soon();
            } catch (err) {
                console.warn('Browser image translation failed:', src, err);
            }
            await sleep(3000); // the free OCR service has tight limits
        });
    }

    async readImage(src) {
        // requestUrl is not blocked by cross-origin rules, unlike fetch.
        const response = await requestUrl({ url: src });
        const type = (response.headers['content-type'] || '').split(';')[0];
        if (/gif|svg|video/.test(type)) return [];
        const bitmap = await createImageBitmap(new Blob([response.arrayBuffer], { type }));
        const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        let data = canvas.toDataURL('image/png');
        // OCR.space rejects files over about 1 MB.
        if (this.plugin.settings.imageTranslationService === 'simple' && data.length > 1300000) {
            data = canvas.toDataURL('image/jpeg', 0.8);
        }
        // Same image translator as for notes, but nothing it produces is saved.
        const context = Object.create(this.plugin);
        context.settings = { ...this.plugin.settings, targetLanguage: this.lang, sourceLanguage: 'auto' };
        context.imgToBase64DataUri = async () => data;
        context.translateImageText = async text => {
            const manual = context.settings.manualTranslations.find(m => m.from === text);
            if (manual) return manual.to;
            if (context.isSymbolOnlyText(text) || this.inTargetScript(text)
                || context.settings.doNotTranslate.includes(text)) return text;
            const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const raw = await context.translateText(escaped);
            await sleep(800);
            return new DOMParser().parseFromString(raw, 'text/html').body.textContent.trim() || text;
        };
        const regions = await context.translateImage({ src, naturalWidth: canvas.width, naturalHeight: canvas.height });
        // Only cover text that was really in another language.
        return regions.filter(r => r.translated.trim().toLowerCase() !== r.original.trim().toLowerCase());
    }

    forgetBrowser() {
        this.temp = {};
        this.images = new Map();
        this.browserTexts.clear();
        for (const img of this.browserImages) {
            const wrapper = this.plugin.imageOverlays.get(img);
            if (wrapper) this.plugin.unwrapImageOverlay(wrapper);
            this.plugin.imageOverlays.delete(img);
        }
        this.browserImages.clear();
        for (const text of this.queue) if (!this.keepKeys.has(text)) this.queue.delete(text);
    }

    scan() {
        if (!this.active) return;
        const wasBrowsing = this.browserOpen;
        this.browserOpen = false;
        for (const node of this.records.keys()) if (!node.isConnected) this.records.delete(node);
        const manifests = this.app.plugins.manifests;
        const options = this.plugin.settings;
        const workspace = this.app.workspace;
        this.watch(document);

        // Command palette and hotkey names
        for (const [id, command] of options.interfaceCommands ? Object.entries(this.app.commands.commands) : []) {
            if (!manifests[id.split(':')[0]]) continue;
            const r = this.commands.get(command);
            if (r && command.name === r.translated) continue;
            const translated = this.lookup(command.name);
            if (!translated || translated === command.name) continue;
            this.commands.set(command, { original: command.name, translated });
            command.name = translated;
        }

        // Settings window
        const setting = options.interfacePluginSettings ? this.app.setting : null;
        if (setting?.tabContentContainer?.isConnected) this.watch(setting.tabContentContainer.ownerDocument);
        for (const tab of setting?.pluginTabs || []) if (manifests[tab.id]) this.tree(tab.navEl);
        const content = setting?.tabContentContainer;
        if (content?.isConnected) {
            const id = setting.activeTab?.id;
            if (manifests[id]) this.tree(content);
            else if (id === 'community-plugins') {
                const known = new Set(Object.values(manifests).flatMap(m => [m.name, m.description]));
                content.querySelectorAll('.setting-item-name, .setting-item-description, .setting-item-description *')
                    .forEach(el => el.childNodes.forEach(n => {
                        if (n.nodeType === Node.TEXT_NODE && known.has(n.nodeValue.trim())) this.apply(n, 'text');
                    }));
            }
        }

        // Ribbon icons
        const ribbon = new Set((this.app.workspace.leftRibbon?.items || [])
            .filter(i => manifests[String(i.id).split(':')[0]]).map(i => i.title));
        if (options.interfaceSidebar) document.querySelectorAll('.side-dock-ribbon-action').forEach(el => {
            // Core icons must not count as plugin areas, or the windows they open get translated.
            if (!this.records.has(el) && !ribbon.has(el.getAttribute('aria-label'))) return;
            this.roots.add(el);
            this.apply(el, 'aria-label');
        });

        // Plugin views (tab titles are deliberately left as they are)
        this.app.workspace.iterateAllLeaves(leaf => {
            const view = leaf.view;
            if (!view || CORE_VIEW_TYPES.has(view.getViewType())) return;
            this.watch(view.containerEl.ownerDocument);
            const root = leaf.getRoot();
            const inSidebar = root === workspace.leftSplit || root === workspace.rightSplit;
            if (inSidebar && !options.interfaceSidebar) return;
            this.roots.add(view.containerEl);
            // A view that displays a file holds your content: translate its controls only.
            if (!view.file) return this.tree(view.containerEl, VIEW_SKIP);
            view.containerEl.querySelectorAll(VIEW_CONTROLS).forEach(el => {
                if (el.matches('[aria-label]:not(button), [title]:not(button), [data-tooltip]:not(button), [data-placeholder], input, textarea')) this.element(el, VIEW_SKIP);
                else this.tree(el, VIEW_SKIP);
            });
        });

        // Status bar, marked menus / windows / buttons, community plugin browser
        const docs = new Set([document, window.activeDocument || document, content?.ownerDocument || document]);
        for (const doc of docs) {
            doc.querySelectorAll('.status-bar-item[class*="plugin-"]').forEach(el => {
                if ([...el.classList].some(c => c.startsWith('plugin-') && manifests[c.slice(7)])) this.tree(el);
            });
            doc.querySelectorAll('[data-itx="true"]').forEach(el => {
                if (!el.matches('.menu-item, .menu') || options.interfaceMenus) this.tree(el);
            });
            if (options.interfacePluginSettings) {
                this.translateBrowser(doc);
            }
        }
        if (wasBrowsing && !this.browserOpen) this.forgetBrowser();
        this.pump();
    }

    // One request at a time, with a pause after each one finishes.
    async pump() {
        if (!this.active || this.busy || this.pumpTimer || !this.queue.size) return;
        const wait = this.pausedUntil - Date.now();
        if (wait > 0) return this.schedulePump(wait);

        const google = !['gemini', 'custom'].includes(this.plugin.settings.translationService);
        const batch = [];
        let length = 0;
        for (const text of this.queue) {
            // Google accepts many short texts at once, one per line.
            const alone = !google || text.includes('\n') || this.failed.has(text);
            if (batch.length && (alone || batch.length >= 20 || length + text.length > 1200)) break;
            batch.push(text);
            length += text.length;
            if (alone) break;
        }
        batch.forEach(text => { this.queue.delete(text); this.pending.add(text); });
        this.busy = true;
        try {
            await this.translateBatch(batch, google);
            this.backoff = 0;
        } catch (err) {
            if (err?.status === 429 || /429|rate limit/i.test(err?.message)) {
                // Stop completely for a while: 1, 2, 4 ... 15 minutes.
                this.backoff = Math.min(this.backoff ? this.backoff * 2 : 60000, 900000);
                this.pausedUntil = Date.now() + this.backoff;
                batch.forEach(text => this.queue.add(text));
            } else {
                for (const text of batch) {
                    const count = (this.failed.get(text)?.count || 0) + 1;
                    this.failed.set(text, { count, until: Date.now() + count * 60000 });
                }
            }
            console.warn('Interface translation failed:', err);
        } finally {
            batch.forEach(text => this.pending.delete(text));
            this.busy = false;
        }
        this.schedulePump(google ? 1000 : 4000);
    }

    schedulePump(delay) {
        if (!this.active) return;
        this.pumpTimer = window.setTimeout(() => {
            this.pumpTimer = null;
            this.pump();
        }, delay);
    }

    // Same route as note translation: fetch first, requestUrl only if fetch cannot connect.
    async requestGoogle(url) {
        let response;
        try {
            response = await fetch(url);
        } catch {
            return (await requestUrl({ url })).json;
        }
        if (!response.ok) {
            throw Object.assign(new Error(`Google Translate HTTP ${response.status}`), { status: response.status });
        }
        return response.json();
    }

    async translateBatch(batch, google) {
        const lang = this.lang;
        let results;
        if (google) {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${lang}&dt=t&q=${encodeURIComponent(batch.join('\n'))}`;
            const data = await this.requestGoogle(url);
            if (!Array.isArray(data?.[0])) throw new Error('Unexpected Google response');
            const same = String(data[2]).split('-')[0] === lang.split('-')[0];
            results = same ? batch : data[0].map(part => part?.[0] || '').join('').split('\n');
            // Mixed languages or merged lines: redo these texts one by one.
            if (batch.length > 1 && (same || results.length !== batch.length)) {
                batch.forEach(text => {
                    this.failed.set(text, { count: 0, until: 0 });
                    this.queue.add(text);
                });
                return;
            }
            if (batch.length === 1) results = [results.join('\n')];
        } else {
            const context = Object.create(this.plugin);
            context.settings = { ...this.plugin.settings, targetLanguage: lang, sourceLanguage: 'auto' };
            results = [await context.translateText(batch[0])];
        }
        batch.forEach((text, i) => {
            let result = (results[i] || '').trim() || text;
            // A lost number placeholder would corrupt the text: keep the original instead.
            if ((text.match(/\{\d+\}/g) || []).some(p => !result.includes(p))) result = text;
            const store = this.keepKeys.has(text) ? this.cache : this.temp;
            const table = store[lang] || (store[lang] = {});
            table[text] = result;
            table[result] = result;   // never translate a translation again
            this.failed.delete(text);
        });
        if (!this.saveTimer) {
            this.saveTimer = window.setTimeout(() => this.save(), 2000);
        }
        this.soon();
    }
}

// ---------- Settings Tab ----------
class AutoTranslateSettingTab extends PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
        this.rulesDirty = false;
    }

    /** Called by Obsidian when the settings window closes: re-render the open note
     *  so added / edited / removed rules show up without clearing any cache. */
    hide() {
        if (this.rulesDirty) {
            this.rulesDirty = false;
            this.plugin.setSafeTimeout(() => this.plugin.reinitialize(), 150);
        }
    }

    display() {
        const { containerEl } = this;
        containerEl.empty();

        containerEl.createEl('h2', { text: 'Auto Translate Settings' });
        containerEl.createEl('h3', { text: 'Language Settings' });

        new Setting(containerEl)
            .setName('Target Language')
            .setDesc('Language to translate content into')
            .addDropdown(d => d
                .addOption('ar', 'Arabic')
                .addOption('en', 'English')
                .addOption('fr', 'French')
                .addOption('es', 'Spanish')
                .addOption('de', 'German')
                .addOption('ja', 'Japanese')
                .addOption('ko', 'Korean')
                .addOption('zh', 'Chinese')
                .addOption('ru', 'Russian')
                .addOption('pt', 'Portuguese')
                .addOption('it', 'Italian')
                .addOption('nl', 'Dutch')
                .addOption('tr', 'Turkish')
                .setValue(this.plugin.settings.targetLanguage)
                .onChange(async v => {
                    await this.plugin.interfaceTranslator.stop();   // put the originals back first
                    this.plugin.settings.targetLanguage = v;
                    await this.plugin.saveSettings();
                    if (this.plugin.settings.interfaceTranslation) await this.plugin.interfaceTranslator.start();
                    this.display();
                })
            );

        new Setting(containerEl)
            .setName('Translation Service')
            .setDesc('Choose which service to use')
            .addDropdown(d => d
                .addOption('google', 'Google Translate')
                .addOption('gemini', 'Gemini AI')
                .addOption('custom', 'Custom API')
                .setValue(this.plugin.settings.translationService)
                .onChange(async v => {
                    this.plugin.settings.translationService = v;
                    await this.plugin.saveSettings();
                    this.display();
                })
            );

        if (this.plugin.settings.translationService === 'gemini') {
            this.renderGeminiSettings(containerEl);
        }
        if (this.plugin.settings.translationService === 'custom') {
            this.renderCustomAPISettings(containerEl);
        }

        this.renderTranslationModeSettings(containerEl);
        this.renderInterfaceSettings(containerEl);
        this.renderImageTranslationSettings(containerEl);
        this.renderDntAndMt(containerEl);
    }

    renderInterfaceSettings(containerEl) {
        containerEl.createEl('h3', { text: 'Interface Translation' });
        const translator = this.plugin.interfaceTranslator;

        new Setting(containerEl)
            .setName('Interface Translation')
            .setDesc('Translate community plugins into the target language: names, descriptions, settings, commands, menus, ribbon icons, tabs, views and windows. Interface texts are sent to your translation service.')
            .addToggle(t => t
                .setValue(this.plugin.settings.interfaceTranslation)
                .onChange(async v => {
                    this.plugin.settings.interfaceTranslation = v;
                    await this.plugin.saveSettings();
                    if (v) await translator.start();
                    else await translator.stop();
                    this.display();
                })
            );

        const parts = [
            ['interfaceCommands', 'Translate commands', 'Command palette and hotkey names added by plugins'],
            ['interfaceMenus', 'Translate menu items', 'Items that plugins add to menus, including native menus'],
            ['interfaceSidebar', 'Translate sidebar items', 'Plugin views in the sidebars and plugin ribbon icons'],
            ['interfacePluginSettings', 'Translate plugin settings', 'Plugin settings pages, names and descriptions, and the community browser'],
        ];
        if (this.plugin.settings.interfaceTranslation) {
            for (const [key, name, desc] of parts) {
                new Setting(containerEl)
                    .setName(name)
                    .setDesc(desc)
                    .addToggle(t => t
                        .setValue(this.plugin.settings[key])
                        .onChange(async v => {
                            await translator.stop();   // restore, then apply the new choice
                            this.plugin.settings[key] = v;
                            await this.plugin.saveSettings();
                            if (this.plugin.settings.interfaceTranslation) await translator.start();
                        })
                    );
            }
        }

        new Setting(containerEl)
            .setName('Clear interface translation cache')
            .addButton(b => b.setButtonText('Clear').onClick(async () => {
                await translator.clearCache();
                new Notice('Interface translation cache cleared');
            }));
    }

    renderTranslationModeSettings(containerEl) {
        containerEl.createEl('h3', { text: 'Translation Mode' });

        new Setting(containerEl)
            .setName('Translate in one time')
            .setDesc(
                'Translate the whole note at once instead of section by section. The note is read ' +
                'directly from its file (its properties/metadata are ignored), translated completely ' +
                'and stored in the cache file, so scrolling never has to wait for a translation.'
            )
            .addToggle(t => t
                .setValue(this.plugin.settings.translateAtOnce)
                .onChange(async v => {
                    this.plugin.settings.translateAtOnce = v;
                    await this.plugin.saveSettings();
                    this.rulesDirty = true; // re-run when settings close
                })
            );

        new Setting(containerEl)
            .setName('Translate everything')
            .setDesc(
                'After a text is translated, read it and translate every word that is still in a foreign ' +
                'script into the target language, one by one, so the result is one coherent text. ' +
                'Code, math, links/e-mail addresses, do-not-translate terms and manual translations are left as they are.'
            )
            .addToggle(t => t
                .setValue(this.plugin.settings.translateEverything)
                .onChange(async v => {
                    this.plugin.settings.translateEverything = v;
                    await this.plugin.saveSettings();
                    this.rulesDirty = true;
                })
            );

        new Setting(containerEl)
            .setName('Apply cached translations to the whole note at once')
            .setDesc(
                'When on, everything that is already in the cache replaces the original text of the whole note ' +
                'in one step (instantly, not line by line), and translated text is not switched back to the ' +
                'original when you scroll away. Parts that are not cached yet are translated as usual.'
            )
            .addToggle(t => t
                .setValue(!!this.plugin.settings.instantApplyCache)
                .onChange(async v => {
                    this.plugin.settings.instantApplyCache = v;
                    await this.plugin.saveSettings();
                    this.rulesDirty = true;
                })
            );

        new Setting(containerEl)
            .setName('Translation unit')
            .setDesc(
                'Sentence by sentence: each sentence is translated separately (every sentence is cached on its own). ' +
                'Whole line: each line / list item / paragraph is translated as one piece, so the text keeps its ' +
                'flow even when it contains bold, italic, links or code. Bold/italic/link text is carried through ' +
                'with temporary markers; if the service damages the markers, that line falls back to sentence mode.'
            )
            .addDropdown(d => d
                .addOption('sentence', 'Sentence by sentence')
                .addOption('line', 'Whole line at once')
                .setValue(this.plugin.settings.translationUnit || 'sentence')
                .onChange(async v => {
                    this.plugin.settings.translationUnit = v;
                    await this.plugin.saveSettings();
                    this.rulesDirty = true;
                })
            );
    }

    renderImageTranslationSettings(containerEl) {
        containerEl.createEl('h3', { text: 'Image Translation (Google Lens style)' });

        new Setting(containerEl)
            .setName('Enable image translation')
            .setDesc('Detect and translate text found in images, overlaid directly on the image.')
            .addToggle(t => t
                .setValue(this.plugin.settings.imageTranslationEnabled)
                .onChange(async v => {
                    this.plugin.settings.imageTranslationEnabled = v;
                    await this.plugin.saveSettings();
                    this.display();
                })
            );

        if (!this.plugin.settings.imageTranslationEnabled) return;

        new Setting(containerEl)
            .setName('Image translation service')
            .setDesc('simple: no API keys needed, works immediately. Gemini/Vision require API keys but handle more languages and complex images.')
            .addDropdown(d => d
                .addOption('simple', 'OCR.space + Translate (no key required)')
                .addOption('gemini', 'Gemini AI (uses existing Gemini key)')
                .addOption('google-vision', 'Google Cloud Vision + Translate')
                .setValue(this.plugin.settings.imageTranslationService)
                .onChange(async v => {
                    this.plugin.settings.imageTranslationService = v;
                    await this.plugin.saveSettings();
                    this.display();
                })
            );

        if (this.plugin.settings.imageTranslationService === 'gemini') {
            const hasKey = !!this.plugin.settings.geminiApiKey;
            containerEl.createEl('p', {
                text: hasKey
                    ? '✓ Uses the Gemini API key configured above.'
                    : '⚠ Please configure a Gemini API key in the Translation Service section above.',
                cls: 'setting-item-description'
            });
            new Setting(containerEl)
                .setName('Test image translation')
                .setDesc('Sends a small test image to Gemini to verify image OCR works.')
                .addButton(btn => btn.setButtonText('Test').onClick(async () => {
                    btn.setButtonText('Testing…');
                    btn.setDisabled(true);
                    try {
                        const canvas = document.createElement('canvas');
                        canvas.width = 200; canvas.height = 60;
                        const ctx = canvas.getContext('2d');
                        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,200,60);
                        ctx.fillStyle = '#000'; ctx.font = '22px sans-serif';
                        ctx.fillText('Hello World', 20, 38);
                        const b64 = canvas.toDataURL('image/png').split(',')[1];
                        const langName = this.plugin.getLanguageName(this.plugin.settings.targetLanguage);
                        const regions = await this.plugin.translateImageWithGemini(b64, langName);
                        if (regions.length > 0) {
                            new Notice(`✓ Image translation works! Found: "${regions[0].translated}"`);
                        } else {
                            new Notice('⚠ No text detected in test image.');
                        }
                    } catch (e) {
                        new Notice(`⨉ ${e.message}`);
                    } finally {
                        btn.setButtonText('Test');
                        btn.setDisabled(false);
                    }
                }));
        }

        if (this.plugin.settings.imageTranslationService === 'google-vision') {
            new Setting(containerEl)
                .setName('Google Cloud Vision API Key')
                .setDesc('Create a key at console.cloud.google.com → APIs & Services. Enable "Cloud Vision API" and "Cloud Translation API".')
                .addText(t => t
                    .setPlaceholder('AIza…')
                    .setValue(this.plugin.settings.googleVisionApiKey)
                    .onChange(async v => {
                        this.plugin.settings.googleVisionApiKey = v;
                        await this.plugin.saveSettings();
                    })
                );
        }

        new Setting(containerEl)
            .setName('Overlay background style')
            .setDesc(
                'Artistic (gradient reconstruct): rebuilds the background by interpolating surrounding border ' +
                'pixels — best for complex/artistic images with textures, ripples, or gradients. ' +
                'Solid color: samples the dominant color from surrounding pixels — best for text-heavy images, ' +
                'no banding. ' +
                'Static panel: semi-transparent frosted-glass dark overlay — fastest, always readable.'
            )
            .addDropdown(d => d
                .addOption('inpaint', 'Artistic (gradient reconstruct)')
                .addOption('solid',   'Solid color (text-heavy images)')
                .addOption('static',  'Static panel (frosted glass)')
                .setValue(this.plugin.settings.dynamicBackground || 'inpaint')
                .onChange(async v => {
                    this.plugin.settings.dynamicBackground = v;
                    await this.plugin.saveSettings();
                })
            );

        new Setting(containerEl)
            .setName('Clear image translation cache')
            .setDesc('Remove cached translations to force re-translation of images.')
            .addButton(btn => btn
                .setButtonText('Clear cache…')
                .onClick(() => this.plugin.clearImageTranslationCache())
            );
    }

    renderGeminiSettings(containerEl) {
        containerEl.createEl('h4', { text: 'Gemini AI' });

        new Setting(containerEl)
            .setName('API Key')
            .setDesc('Your Google AI Studio API key')
            .addText(t => t.setPlaceholder('Enter key').setValue(this.plugin.settings.geminiApiKey)
                .onChange(async v => {
                    this.plugin.settings.geminiApiKey = v;
                    await this.plugin.saveSettings();
                })
            );

        new Setting(containerEl)
            .setName('Model')
            .setDesc('Gemini model')
            .addDropdown(d => d
                .addOption('gemini-2.5-flash', 'Gemini 2.5 Flash')
                .setValue(this.plugin.settings.geminiModel)
                .onChange(async v => {
                    this.plugin.settings.geminiModel = v;
                    await this.plugin.saveSettings();
                })
            );

        new Setting(containerEl)
            .setName('Test Connection')
            .setDesc('Verify your Gemini setup')
            .addButton(btn => btn.setButtonText('Test').onClick(async () => {
                btn.setButtonText('Testing...');
                btn.setDisabled(true);
                try {
                    const result = await this.plugin.translateWithGemini('Hello test');
                    new Notice(`✓ Gemini works! "${result.substring(0, 100)}"`);
                } catch (e) {
                    new Notice(`⨉ ${e.message}`);
                } finally {
                    btn.setButtonText('Test');
                    btn.setDisabled(false);
                }
            }));
    }

    renderCustomAPISettings(containerEl) {
        containerEl.createEl('h4', { text: 'Custom API' });

        new Setting(containerEl)
            .setName('API URL')
            .addText(t => t.setPlaceholder('https://...').setValue(this.plugin.settings.customApiUrl)
                .onChange(async v => {
                    this.plugin.settings.customApiUrl = v;
                    await this.plugin.saveSettings();
                })
            );

        new Setting(containerEl)
            .setName('Headers (JSON)')
            .addTextArea(t => t.setPlaceholder('{}').setValue(this.plugin.settings.customApiHeaders)
                .onChange(async v => {
                    this.plugin.settings.customApiHeaders = v;
                    await this.plugin.saveSettings();
                })
            );

        new Setting(containerEl)
            .setName('Body Template (JSON with {{text}} and {{targetLang}})')
            .addTextArea(t => t.setPlaceholder('...').setValue(this.plugin.settings.customApiBodyTemplate)
                .onChange(async v => {
                    this.plugin.settings.customApiBodyTemplate = v;
                    await this.plugin.saveSettings();
                })
            );

        new Setting(containerEl)
            .setName('Response Path (dot notation)')
            .addText(t => t.setPlaceholder('translated_text').setValue(this.plugin.settings.customApiResponsePath)
                .onChange(async v => {
                    this.plugin.settings.customApiResponsePath = v;
                    await this.plugin.saveSettings();
                })
            );
    }

    renderDntAndMt(containerEl) {
        containerEl.createEl('h3', { text: 'Do Not Translate' });
        this.renderDntList(containerEl);

        new Setting(containerEl)
            .setName('Add term')
            .addText(t => {
                t.setPlaceholder('word or phrase');
                t.inputEl.addEventListener('keydown', async (e) => {
                    if (e.key === 'Enter' && t.getValue()) {
                        this.plugin.settings.doNotTranslate.push(t.getValue());
                        await this.plugin.saveSettings();
                    this.rulesDirty = true;
                        this.display();
                    }
                });
            });

        containerEl.createEl('h3', { text: 'Manual Translations' });
        this.renderMtList(containerEl);

        let fromVal = '', toVal = '';
        new Setting(containerEl)
            .setName('Add translation')
            .addText(t => { t.setPlaceholder('English'); t.onChange(v => fromVal = v); })
            .addText(t => { t.setPlaceholder('Translation'); t.onChange(v => toVal = v); })
            .addButton(btn => btn.setButtonText('Add').onClick(async () => {
                if (fromVal && toVal) {
                    this.plugin.settings.manualTranslations.push({ from: fromVal, to: toVal });
                    await this.plugin.saveSettings();
                    this.rulesDirty = true;
                    this.display();
                }
            }));
    }

    renderDntList(container) {
        const ul = container.createEl('ul');
        this.plugin.settings.doNotTranslate.forEach((term, idx) => {
            const li = ul.createEl('li', { text: term });
            new Setting(li)
                .addButton(btn => btn.setIcon('trash').onClick(async () => {
                    this.plugin.settings.doNotTranslate.splice(idx, 1);
                    await this.plugin.saveSettings();
                    this.rulesDirty = true;
                    this.display();
                }));
        });
    }

    renderMtList(container) {
        const ul = container.createEl('ul');
        this.plugin.settings.manualTranslations.forEach((pair, idx) => {
            const li = ul.createEl('li', { text: `${pair.from} → ${pair.to}` });
            new Setting(li)
                .addButton(btn => btn.setIcon('pencil').onClick(async () => {
                    const newFrom = await this.prompt('Edit source phrase', pair.from);
                    if (newFrom === null) return;
                    const newTo = await this.prompt('Edit translation', pair.to);
                    if (newTo === null) return;
                    pair.from = newFrom;
                    pair.to = newTo;
                    await this.plugin.saveSettings();
                    this.rulesDirty = true;
                    this.display();
                }))
                .addButton(btn => btn.setIcon('trash').onClick(async () => {
                    this.plugin.settings.manualTranslations.splice(idx, 1);
                    await this.plugin.saveSettings();
                    this.rulesDirty = true;
                    this.display();
                }));
        });
    }

    async prompt(title, defaultValue = '') {
        return new Promise((resolve) => {
            const modal = new Modal(this.app);
            modal.titleEl.setText(title);
            let value = defaultValue;
            new Setting(modal.contentEl)
                .addText(t => t.setValue(defaultValue).onChange(v => value = v))
                .addButton(btn => btn.setButtonText('OK').onClick(() => { modal.close(); resolve(value); }))
                .addButton(btn => btn.setButtonText('Cancel').onClick(() => { modal.close(); resolve(null); }));
            modal.open();
        });
    }
}

// ---------- Overlay Mode Switch Modal ----------
/**
 * Opened by the command palette command "Image overlay: switch background mode".
 * Shows three clearly-labelled buttons — one per mode — so the user can switch
 * without opening the settings tab.
 */
class OverlayModeSwitchModal extends Modal {
    constructor(app, plugin) {
        super(app);
        this.plugin = plugin;
    }

    onOpen() {
        const { contentEl } = this;

        const modes = [
            {
                value: 'inpaint',
                label: 'Artistic',
            },
            {
                value: 'solid',
                label: 'Solid color',
            },
            {
                value: 'static',
                label: 'Frosted glass',
            },
        ];

        const current = this.plugin.settings.dynamicBackground || 'inpaint';

        for (const mode of modes) {
            const row = contentEl.createDiv();
            row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--background-modifier-border);';

            const btn = row.createEl('button', { text: mode.label });
            btn.style.cssText = 'width:100%;flex-shrink:0;';
            if (mode.value === current) {
                btn.addClass('mod-cta');
                btn.textContent = '\u2713 ' + mode.label;
            }

            btn.addEventListener('click', async () => {
                this.plugin.settings.dynamicBackground = mode.value;
                await this.plugin.saveSettings();
                this.close();
            });
        }
    }

    onClose() {
        this.contentEl.empty();
    }
}

// ---------- Image Cache Clear Modal ----------
/**
 * Presents two options:
 *   1. Delete all cached image translations at once.
 *   2. Browse the cached images and select specific ones to remove.
 */
class ClearImgCacheModal extends Modal {
    constructor(app, plugin) {
        super(app);
        this.plugin = plugin;
        this._selectedKeys = new Set();
    }

    onOpen() {
        this.titleEl.setText('Clear image translation cache');
        this._renderChoiceView();
    }

    _renderChoiceView() {
        const { contentEl } = this;
        contentEl.empty();

        contentEl.createEl('p', {
            text: 'Choose what to clear:',
            cls: 'setting-item-description',
        });

        const btnRow = contentEl.createDiv();
        btnRow.style.cssText = 'display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;';

        // ── Button 1: Delete all ──────────────────────────────────────────────
        const allBtn = btnRow.createEl('button', { text: 'Delete all cache' });
        allBtn.addClass('mod-warning');
        allBtn.addEventListener('click', async () => {
            allBtn.disabled = true;
            allBtn.textContent = 'Clearing\u2026';
            await this.plugin._clearAllImgCache();
            this.close();
        });

        // ── Button 2: Select specific ─────────────────────────────────────────
        const cacheKeys = Object.keys(this.plugin.imgCache || {});
        const selectBtn = btnRow.createEl('button', {
            text: `Select specific (${cacheKeys.length} cached)`,
        });
        selectBtn.disabled = cacheKeys.length === 0;
        selectBtn.addEventListener('click', () => this._renderListView(cacheKeys));
    }

    _renderListView(keys) {
        const { contentEl } = this;
        contentEl.empty();
        this._selectedKeys.clear();

        contentEl.createEl('p', {
            text: 'Select the images whose cache you want to remove, then click "Delete selected".',
            cls: 'setting-item-description',
        });

        // Select-all toggle
        const topRow = contentEl.createDiv();
        topRow.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:8px;';
        const selectAllCb = topRow.createEl('input', { type: 'checkbox' });
        topRow.createEl('span', { text: 'Select all' });
        selectAllCb.addEventListener('change', () => {
            const checked = selectAllCb.checked;
            contentEl.querySelectorAll('.ati-cache-row input[type=checkbox]').forEach(cb => {
                cb.checked = checked;
                const k = cb.dataset.key;
                if (checked) this._selectedKeys.add(k);
                else this._selectedKeys.delete(k);
            });
            deleteBtn.disabled = this._selectedKeys.size === 0;
            deleteBtn.textContent = `Delete selected (${this._selectedKeys.size})`;
        });

        // Scrollable list
        const list = contentEl.createDiv();
        list.style.cssText = 'max-height:320px;overflow-y:auto;border:1px solid var(--background-modifier-border);border-radius:4px;padding:6px;margin-bottom:10px;';

        for (const key of keys) {
            const row = list.createDiv({ cls: 'ati-cache-row' });
            row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 2px;border-bottom:1px solid var(--background-modifier-border-hover);';

            const cb = row.createEl('input', { type: 'checkbox' });
            cb.dataset.key = key;
            cb.addEventListener('change', () => {
                if (cb.checked) this._selectedKeys.add(key);
                else this._selectedKeys.delete(key);
                const total = keys.length;
                const sel = this._selectedKeys.size;
                selectAllCb.indeterminate = sel > 0 && sel < total;
                selectAllCb.checked = sel === total;
                deleteBtn.disabled = sel === 0;
                deleteBtn.textContent = `Delete selected (${sel})`;
            });

            // Thumbnail
            const thumb = row.createEl('img');
            thumb.style.cssText = 'width:48px;height:36px;object-fit:cover;border-radius:3px;flex-shrink:0;';
            thumb.src = key;
            thumb.onerror = () => { thumb.style.display = 'none'; };

            // Label: filename portion of the src URL
            const label = row.createEl('span');
            label.style.cssText = 'font-size:0.85em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;color:var(--text-muted);';
            try {
                label.textContent = decodeURIComponent(key.split('/').pop().split('?')[0]) || key;
            } catch {
                label.textContent = key;
            }
        }

        // Action buttons
        const btnRow = contentEl.createDiv();
        btnRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

        const deleteBtn = btnRow.createEl('button', { text: 'Delete selected (0)' });
        deleteBtn.addClass('mod-warning');
        deleteBtn.disabled = true;
        deleteBtn.addEventListener('click', async () => {
            if (this._selectedKeys.size === 0) return;
            deleteBtn.disabled = true;
            deleteBtn.textContent = 'Deleting\u2026';
            await this.plugin._clearImgCacheKeys(new Set(this._selectedKeys));
            this.close();
        });

        const backBtn = btnRow.createEl('button', { text: '\u2190 Back' });
        backBtn.addEventListener('click', () => this._renderChoiceView());
    }

    onClose() {
        this.contentEl.empty();
    }
}