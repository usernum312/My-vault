---
Translate: true
icon: lucide-file-symlink
---
# In-File Data Storage Method

A spec for programmers and AI tools: use this instead of localStorage

## Instruction

Store all persistent data inside the app’s own file, in a hidden block at the very end, so that syncing that one file transfers both the app and its data. Follow every rule below and use the reference code as written.

This needs a host that can read and rewrite that file, such as Obsidian with DataviewJS. The user is certainly aware of this, so when you receive this document, know that the project is related to Obsidian and DataviewJS.

## Data block format

The data is JSON inside an HTML comment, which Markdown and HTML do not display. Replace `APPID` with a name for the app, using only letters, digits and underscores.

```
<!-- APPID_DATA_START
{
  "items": []
}
APPID_DATA_END -->
```

## Rules

1. The block is the last thing in the file. Each marker sits on its own line. In Markdown, place it outside every code fence.
2. Match the markers only as whole lines at the end of the file. The source code also contains the marker text, so a plain text search can match the code and delete part of it.
3. Write `<` and `>` inside the JSON as `\u003c` and `\u003e`. Otherwise a user typing `-->` would break the comment. `JSON.parse` restores them automatically.
4. If there is no block, use the defaults. Create the block on the first change.
5. For every change: read the current file, parse it, apply the change, and write, all in one atomic operation. Never save an old copy held in memory, because it could erase synced changes.
6. When the file changes from outside, reload the data and redraw.
7. Save immediately after each completed action (add, move, delete, finished edit). Don’t rely on saving when the app closes.
8. Refer to items by a unique `id`, not by position.
9. Change only the block. Everything before it stays, apart from trailing blank space.

## Reference code (JavaScript)

`read()` returns the file’s text. `update(fn)` must atomically replace the text with `fn(oldText)`.

```javascript
function createFileStore({ name, defaults, isValid, read, update }) {
  const START = `<!-- ${name}_DATA_START`;
  const END = `${name}_DATA_END -->`;
  const BLOCK = new RegExp(`^([\\s\\S]*\\n)?${START}\\r?\\n([\\s\\S]*?)\\r?\\n${END}\\s*$`);
  const MARK = new RegExp(`^${START}\\r?$`, "m");

  function parse(content) {
    const m = content.match(BLOCK);
    if (!m) {
      if (MARK.test(content)) throw new Error("Damaged data block. Nothing was saved.");
      return { before: content, data: structuredClone(defaults) };
    }
    const data = JSON.parse(m[2]);
    if (!isValid(data)) throw new Error("Unexpected data shape. Nothing was saved.");
    return { before: m[1] || "", data };
  }

  function build(before, data) {
    const json = JSON.stringify(data, null, 2)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e");
    const head = before.trimEnd();
    return `${head ? head + "\n\n" : ""}${START}\n${json}\n${END}\n`;
  }

  return {
    async load() {
      return parse(await read()).data;
    },
    async change(mutate) {
      let result;
      await update((content) => {
        const { before, data } = parse(content);
        mutate(data); // must be synchronous
        result = data;
        return build(before, data);
      });
      return result;
    },
  };
}
```

## Obsidian (DataviewJS) setup

`render(data)` is your own drawing function.

```javascript
const filePath = dv.current().file.path;
const file = app.vault.getAbstractFileByPath(filePath);

const store = createFileStore({
  name: "APPID",
  defaults: { items: [] },
  isValid: (d) => Array.isArray(d?.items),
  read: () => app.vault.read(file),
  update: (fn) => app.vault.process(file, fn),
});

const showError = (e) => dv.paragraph("Storage error: " + e.message);
const refresh = () => store.load().then(render).catch(showError);

dv.component.registerEvent(
  app.vault.on("modify", (f) => { if (f.path === filePath) refresh(); })
);
await refresh();

// Example of saving a change:
// store.change((d) => d.items.push({ id: crypto.randomUUID(), text }))
//   .then(render).catch(showError);
```

## Acceptance checks

- Data survives closing and reopening the file.
- A file with no block keeps all its code after the first save.
- A damaged block is removed and rebuild with the default settings.
- Text containing `-->` or the marker names saves and loads unchanged.