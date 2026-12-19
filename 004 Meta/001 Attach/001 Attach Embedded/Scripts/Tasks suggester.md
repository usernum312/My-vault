---
icon: lucide-chevron-right-square
---
```dataviewjs
const { EditorSuggest } = require("obsidian");

// ===== Settings =====
const DICT_PATH  = "003 Daily/Daily Tasks.md";
const TARGET_DIR = "003 Daily/001 Active Diaries";
const tDate = new Date().toISOString().split('T')[0];
const EMBED_NAME = "Automatically";
const INSERT_RAW = true;
const MIN_CHARS  = 2;

// ===== Helpers =====
const norm = s => s
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[أإآ]/g, "ا")
  .replace(/ى/g, "ي")
  .replace(/ة/g, "ه")
  .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
  .toLowerCase();

const clean = s => s
  .replace(/<!--.*?-->/g, "")
  .replace(/<[^>]+>/g, "")
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
  .replace(/\s+/g, " ")
  .trim();

// ===== Suggester =====
class TaskSuggest extends EditorSuggest {
  constructor(app) {
    super(app);
    this.tasks = [];
    this.mtime = 0;
  }

  async loadTasks() {
    const f = this.app.vault.getAbstractFileByPath(DICT_PATH);
    if (!f) return [];
    if (f.stat.mtime === this.mtime) return this.tasks;

    const text = (await this.app.vault.cachedRead(f)).replace(/^---\n[\s\S]*?\n---\n/, "");
    const seen = new Set();
    const out = [];

    for (const line of text.split("\n")) {
      const m = line.match(/^\s*- \[.\]\s+(.+)$/);
      if (!m) continue;
      const raw = m[1].trim().replace(/ <!--.*?-->/g, "").replace (/{{date}}/g, tDate);
      const label = clean(raw);
      if (!label || seen.has(label)) continue;
      seen.add(label);
      out.push({ raw, label, key: norm(label) });
    }

    this.tasks = out;
    this.mtime = f.stat.mtime;
    return out;
  }

  onTrigger(cursor, editor, file) {
    if (!file || !file.path.startsWith(TARGET_DIR + "/")) return null;

    const embeds = this.app.metadataCache.getFileCache(file)?.embeds || [];
    if (!embeds.some(e => e.link.split("#")[0].split("/").pop() === EMBED_NAME)) return null;

    const before = editor.getLine(cursor.line).slice(0, cursor.ch);
    const m = before.match(/^(\s*)- (?:\[ \] )?(.+)$/);
    if (!m || m[2].trim().length < MIN_CHARS) return null;

    return {
      start: { line: cursor.line, ch: 0 },
      end: cursor,
      query: m[2].trim(),
    };
  }

  async getSuggestions(ctx) {
    const q = norm(ctx.query);
    const tasks = await this.loadTasks();
    return tasks.filter(t => t.key.includes(q) && t.key !== q);
  }

  renderSuggestion(t, el) {
    el.setText(t.label);
    el.setAttr("dir", "auto");
  }

  selectSuggestion(t) {
    const { editor, start, end } = this.context;
    const indent = editor.getLine(start.line).match(/^\s*/)[0];
    editor.replaceRange(indent + "- [ ] " + (INSERT_RAW ? t.raw : t.label), start, end);
  }
}

// ===== Register =====
const list = app.workspace.editorSuggest.suggests;
if (window.__taskSuggest) {
  const i = list.indexOf(window.__taskSuggest);
  if (i > -1) list.splice(i, 1);
}
window.__taskSuggest = new TaskSuggest(app);
list.push(window.__taskSuggest);
```