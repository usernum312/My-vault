---
icon: lucide-arrow-right-left
---
```dataviewjs
(async () => {
    const VERSION = 3;
    const KEY = "__navigatorArrowsManager";

    // ───────────── المدير العام (نسخة واحدة فقط لكل نافذة Obsidian) ─────────────
    function createManager() {
        const bars = new Map();   // leaf -> { el, prev, next }
        const refs = [];
        let timer = null;

        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(refreshAll, 30);
        };

        const isLive = (leaf) => {
            let found = false;
            app.workspace.iterateAllLeaves(l => { if (l === leaf) found = true; });
            return found;
        };

        // قائمة الملفات المجاورة تُحسب في كل مرة (لا نحتفظ بنسخة قديمة)
        const getSiblings = (file) => {
            const folder = file && file.parent;
            if (!folder) return [];
            return folder.children
                .filter(f => f.extension === "md")
                .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
        };

        function go(leaf, step) {
            const file = leaf.view && leaf.view.file;
            if (!file) return;
            const files = getSiblings(file);
            const i = files.findIndex(f => f.path === file.path);
            const target = files[i + step];
            if (i === -1 || !target) return;
            let mode;
            try { mode = leaf.view.getState().mode; } catch (e) {}
            // الفتح داخل نفس الـ leaf دائماً
            leaf.openFile(target, mode ? { state: { mode } } : undefined);
        }

        function makeBtn(text, onClick) {
            const btn = document.createElement("button");
            btn.textContent = text;
            Object.assign(btn.style, {
                pointerEvents: "auto",
                background: "transparent",
                border: "none",
                boxShadow: "none",
                color: "var(--text-muted)",
                fontSize: "13px",
                padding: "1px 4px",
                lineHeight: "1",
                borderRadius: "3px",
                transition: "all 0.2s ease",
                height: "auto",
                minHeight: "0"
            });
            btn.onmouseover = () => {
                if (btn.dataset.disabled === "1") return;
                btn.style.opacity = "0.9";
                btn.style.background = "var(--background-modifier-hover)";
            };
            btn.onmouseout = () => {
                btn.style.background = "transparent";
                btn.style.opacity = btn.dataset.disabled === "1" ? "0.15" : "0.4";
            };
            btn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (btn.dataset.disabled !== "1") onClick();
            };
            return btn;
        }

        function setDisabled(btn, disabled) {
            btn.dataset.disabled = disabled ? "1" : "0";
            btn.style.opacity = disabled ? "0.15" : "0.4";
            btn.style.cursor = disabled ? "default" : "pointer";
        }

        function build(leaf) {
            const el = document.createElement("div");
            el.className = "navigator-arrows";
            Object.assign(el.style, {
                position: "absolute",
                display: "flex",
                flexDirection: "row",
                gap: "4px",
                zIndex: "20",
                pointerEvents: "none",
                direction: "ltr"
            });
            const prev = makeBtn("←", () => go(leaf, -1));
            const next = makeBtn("→", () => go(leaf, +1));
            el.append(prev, next);
            return { el, prev, next };
        }

        function refresh(leaf) {
            const entry = bars.get(leaf);
            if (!entry) return;

            if (!isLive(leaf)) {            // الـ leaf أُغلقت
                entry.el.remove();
                bars.delete(leaf);
                return;
            }

            const view = leaf.view;
            const file = view && view.file;
            const host = view && view.containerEl;
            if (!host || !file || file.extension !== "md") {
                entry.el.style.display = "none";
                return;
            }

            // إعادة التثبيت إذا تغيّر الـ view الداخلي
            if (entry.el.parentElement !== host) host.appendChild(entry.el);
            if (getComputedStyle(host).position === "static") host.style.position = "relative";

            const files = getSiblings(file);
            const idx = files.findIndex(f => f.path === file.path);
            if (idx === -1 || files.length <= 1) {
                entry.el.style.display = "none";
                return;
            }

            // الموضع: أسفل أسهم Obsidian الحقيقية مباشرة
            const header = host.querySelector(":scope > .view-header");
            const nav = host.querySelector(".view-header-nav-buttons");
            const hostRect = host.getBoundingClientRect();
            let left = 20;
            if (nav) {
                const r = nav.getBoundingClientRect();
                if (r.width) left = r.left - hostRect.left + 8;
            }
            entry.el.style.top = (header ? header.offsetHeight : 0) + "px";
            entry.el.style.left = left + "px";
            entry.el.style.display = "flex";

            setDisabled(entry.prev, idx <= 0);
            setDisabled(entry.next, idx >= files.length - 1);
        }

        function refreshAll() {
            for (const leaf of Array.from(bars.keys())) refresh(leaf);
        }

        function track(leaf) {
            if (!bars.has(leaf)) bars.set(leaf, build(leaf));
            refresh(leaf);
        }

        // الأحداث: تبقى الأسهم حية وتتحدث مع تغيّر الملف داخل نفس الـ leaf
        refs.push(app.workspace.on("file-open", schedule));
        refs.push(app.workspace.on("active-leaf-change", schedule));
        refs.push(app.workspace.on("layout-change", schedule));
        refs.push(app.workspace.on("resize", schedule));
        refs.push(app.vault.on("create", schedule));
        refs.push(app.vault.on("delete", schedule));
        refs.push(app.vault.on("rename", schedule));

        function dispose() {
            clearTimeout(timer);
            refs.forEach(r => { try { app.workspace.offref(r); } catch (e) {} try { app.vault.offref(r); } catch (e) {} });
            bars.forEach(b => b.el.remove());
            bars.clear();
        }

        return { version: VERSION, track, dispose };
    }

    // ───────────── التشغيل ─────────────
    let mgr = window[KEY];
    if (mgr && mgr.version !== VERSION) { mgr.dispose(); mgr = null; }
    if (!mgr) { mgr = createManager(); window[KEY] = mgr; }

    // تحديد الـ leaf المضيف (حتى لو كان الملف مضمّناً داخل ملف آخر)
    let leaf = null;
    const leafEl = dv.container && dv.container.closest ? dv.container.closest(".workspace-leaf") : null;
    if (leafEl) app.workspace.iterateAllLeaves(l => { if (l.containerEl === leafEl) leaf = l; });
    if (!leaf) leaf = app.workspace.activeLeaf || app.workspace.getMostRecentLeaf();

    if (leaf) mgr.track(leaf);
})();
```