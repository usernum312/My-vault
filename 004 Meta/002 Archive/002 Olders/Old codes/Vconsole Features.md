---
Categories:
  - "[[Technical Doc's|Technical Doc's]]"
link pages:
  - "[[obsidian plugins]]"
---

**Plugin name:** vconsole
**Plugin url:**
1. in Obsidian: obsidian://show-plugin?id=vconsole
2. in GitHub: **[https://github.com/obsidian-vconsole](https://github.com/zhouhua/obsidian-vconsole)**

##### My edit

> Add copy all feature 
> remove settings and hide showSwitchButton button
###### Location to add the code
```js
return e2.onReady = function() {
              var n3, e3;
              t2.prototype.onReady.call(this), this.model.maxLogNumber = Number(null == (n3 = this.vConsole.option.log) ? void 0 : n3.maxLogNumber) || 1e3, this.compInstance.showTimestamps = !(null == (e3 = this.vConsole.option.log) || !e3.showTimestamps);
            }, e2.onRemove = function() {
              t2.prototype.onRemove.call(this), this.model.unbindPlugin(this.id);
            }, e2.onAddTopBar = function(t3) {
              for (var n3 = this, e3 = ["All", "Log", "Info", "Warn", "Error"], o2 = [], r2 = 0; r2 < e3.length; r2++)
                o2.push({ name: e3[r2], data: { type: e3[r2].toLowerCase() }, actived: 0 === r2, className: "", onClick: function(t4, e4) {
                  if (e4.type === n3.compInstance.filterType)
                    return false;
                  n3.compInstance.filterType = e4.type;
                } });
              o2[0].className = "vc-actived", t3(o2);
            }, e2.onAddTool = function(t3) {
              var n3 = this;
              t3([{ name: "Clear", global: false, onClick: function(t4) {
                n3.model.clearPluginLog(n3.id), n3.vConsole.triggerEvent("clearLog");
              } }, { name: "Top", global: false, onClick: function(t4) {
                n3.compInstance.scrollToTop();
              } }, { name: "Bottom", global: false, onClick: function(t4) {
                n3.compInstance.scrollToBottom();
              } }
```

###### The code

```js
,{
    name: "Copy All",
    global: false,
    onClick: function(t4) {
        try {
            if (n3.compInstance && n3.compInstance.$$ && n3.compInstance.$$.ctx) {
                var ctx = n3.compInstance.$$.ctx;
                var logList = null;
                for (var i = 0; i < ctx.length; i++) {
                    if (ctx[i] && ctx[i].logList) {
                        logList = ctx[i].logList;
                        break;
                    }
                }
                
                if (logList && logList.length > 0) {
                    var text = logList.map(function(log) {
                        return log.data.map(function(item) {
                            if (typeof item.origData === 'string') return item.origData;
                            try {
                                return JSON.stringify(item.origData, null, 2);
                            } catch (e) {
                                return String(item.origData);
                            }
                        }).join(' ');
                    }).join('\n');
                    
                    navigator.clipboard.writeText(text).then(function() {
                        console.log('Logs copied successfully!');
                    }).catch(function(err) {
                        console.error('Clipboard write failed:', err);
                    });
                    return;
                }
            }
            
            if (n3.model && n3.model.logQueue && n3.model.logQueue.length > 0) {
                var text = n3.model.logQueue.map(function(log) {
                    return log.data.map(function(item) {
                        return item.origData;
                    }).join(' ');
                }).join('\n');
                
                navigator.clipboard.writeText(text);
                return;
            }
            
            console.warn('Could not access logs');
            
        } catch (e) {
            console.error('Error copying logs:', e);
        }
    }
```

___

##### My edit

> Add a Search tool to the Element (page structure) panel. It matches class, id, tag, attribute name, attribute value, or text, expands the tree down to the match, highlights it, and scrolls to it. Tap Search again with the same word to jump to the next match.

###### Location to add the code

Find the Element plugin's `onAddTool`, which has the Expand and Collapse buttons (around line 7648):

```js
e2.onAddTool = function(t3) {
  var n3 = this;
  t3([{ name: "Expand", global: false, onClick: function(t4) {
    n3._expandActivedNode();
  } }, { name: "Collapse", global: false, onClick: function(t4) {
    n3._collapseActivedNode();
  } }
```

Add the code right after the Collapse button's closing `}`, before the final `]);`.

###### The code

```js
,(function() {
  // ================= 1) History recorder (starts once, at load) =================
  if (!n3._hist) {
    var H = n3._hist = { list: [], byNode: new WeakMap(), byKey: {}, max: 300 };
    var hash = function(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; };
    var pathOf = function(el) {
      var parts = [];
      for (; el && el.nodeType === 1 && parts.length < 5; el = el.parentElement) {
        var s = el.nodeName.toLowerCase();
        if (el.id) s += "#" + el.id;
        else if (el.getAttribute("class")) s += "." + el.getAttribute("class").trim().split(/\s+/).slice(0, 2).join(".");
        parts.unshift(s);
        if (el.id) break;
      }
      return parts.join(" > ");
    };
    var dropEntry = function(e) {
      var i = H.list.indexOf(e);
      if (i > -1) H.list.splice(i, 1);
      if (H.byKey[e.key] === e) delete H.byKey[e.key];
    };
    var SKIP = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, NOSCRIPT: 1 };

    new MutationObserver(function(recs) {
      for (var r = 0; r < recs.length; r++) {
        var rec = recs[r];
        if (n3._isInVConsole(rec.target)) continue;

        // an element that came back is live again, so remove it from history
        for (var a = 0; a < rec.addedNodes.length; a++) {
          var an = rec.addedNodes[a];
          if (an.nodeType === 1 && H.byNode.has(an)) { dropEntry(H.byNode.get(an)); H.byNode.delete(an); }
        }

        // an element that disappeared: keep a snapshot of it
        for (var d = 0; d < rec.removedNodes.length; d++) {
          var node = rec.removedNodes[d];
          if (node.nodeType !== 1 || SKIP[node.nodeName] || node.id === "__vconsole") continue;
          var html = node.outerHTML;
          var path = pathOf(rec.target);
          var key = path + "|" + hash(html) + "|" + html.length;
          var ex = H.byKey[key];
          if (ex) { ex.time = Date.now(); ex.count++; H.byNode.set(node, ex); continue; }
          var entry = { key: key, root: node.cloneNode(true), html: html, parent: rec.target, path: path, time: Date.now(), count: 1 };
          H.list.push(entry); H.byKey[key] = entry; H.byNode.set(node, entry);
          if (H.list.length > H.max) dropEntry(H.list[0]);
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  // ================= 2) The Search button =================
  return {
    name: "Search",
    global: false,
    onClick: function(t4) {
      try {
        var box = document.querySelector('#__vconsole [id^="__vc_plug_element"]');
        if (!box) return;
        var old = box.querySelector(".vc-esearch");
        if (old) { old.remove(); return; }

        var H2 = n3._hist;
        var results = [], idx = -1, timer, tokens = [], marked = [];

        // ---------- matching ----------
        function hasAll(s) {
          s = s.toLowerCase();
          return tokens.every(function(t) { return s.indexOf(t) > -1; });
        }
        function collect(els, selSet, ghost, out) {
          for (var i = 0; i < els.length; i++) {
            var el = els[i];
            if (!ghost && n3._isInVConsole(el)) continue;
            var head = el.nodeName + " " + (el.id || "") + " " + (el.getAttribute("class") || "");
            for (var a = 0; a < el.attributes.length; a++)
              head += " " + el.attributes[a].name + "=" + el.attributes[a].value;
            if (selSet.has(el) || (tokens.length && hasAll(head)))
              out.push({ dom: el, type: "el", ghost: ghost });
            for (var c = 0; c < el.childNodes.length; c++) {
              var cn = el.childNodes[c];
              if (cn.nodeType === 3 && tokens.length && hasAll(cn.textContent))
                out.push({ dom: cn, type: "text", ghost: ghost });
            }
          }
        }
        function runSearch(q) {
          q = (q || "").trim();
          var out = [];
          tokens = q.toLowerCase().split(/[.#\s]+/).filter(Boolean);
          if (!q) return out;

          // live page
          var sel = new Set();
          try { document.querySelectorAll(q).forEach(function(el) { sel.add(el); }); } catch (e) {}
          collect(document.documentElement.querySelectorAll("*"), sel, null, out);

          // history of removed elements (newest first)
          H2.list.slice().reverse().forEach(function(g) {
            var s2 = new Set();
            try {
              if (g.root.matches(q)) s2.add(g.root);
              g.root.querySelectorAll(q).forEach(function(el) { s2.add(el); });
            } catch (e) {}
            var els = [g.root].concat([].slice.call(g.root.querySelectorAll("*")));
            collect(els, s2, g, out);
          });
          return out;
        }

        // ---------- highlight helpers ----------
        function clearMarks() {
          marked.forEach(function(m) { m.el.style.cssText = m.css; });
          marked = [];
        }
        function mark(el, css) {
          marked.push({ el: el, css: el.style.cssText });
          el.style.cssText += ";" + css;
        }
        function scroller(el) {
          for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            var s = getComputedStyle(p);
            if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
          }
          return null;
        }

        // ---------- wait for render, highlight, scroll ----------
        function focusRow(entry, tries, lastTop) {
          var row = box.querySelector(".vcelm-l.vc-actived");
          var header = row && (row.querySelector(":scope > .vcelm-node") || row);
          var ready = header;
          if (ready && entry.type === "el")
            ready = header.textContent.replace(/^\s+/, "").toLowerCase().indexOf("<" + entry.dom.nodeName.toLowerCase()) === 0;
          if (!ready) {
            if (tries < 30) setTimeout(function() { focusRow(entry, tries + 1, null); }, 50);
            return;
          }
          var top = header.getBoundingClientRect().top;
          if (top !== lastTop && tries < 30) {
            setTimeout(function() { focusRow(entry, tries + 1, top); }, 50);
            return;
          }

          clearMarks();
          var focusEl = header;
          if (entry.type === "el" && !entry.ghost) {
            var firstHit = null;
            header.querySelectorAll(".vcelm-k, .vcelm-v").forEach(function(s) {
              var t = s.textContent.toLowerCase();
              if (tokens.some(function(k) { return t.indexOf(k) > -1; })) {
                mark(s, "background:#ffe44d;color:#000;border-radius:2px;");
                if (!firstHit) firstHit = s;
              }
            });
            if (firstHit) focusEl = firstHit;
          }
          mark(header, "outline:2px solid " + (entry.ghost ? "#e53935" : "#ff9800") + ";outline-offset:1px;");

          var sc = scroller(focusEl);
          if (sc) {
            var cr = sc.getBoundingClientRect(), r = focusEl.getBoundingClientRect();
            sc.scrollTop += (r.top - cr.top) - cr.height / 2 + r.height / 2;
            if (sc.scrollWidth > sc.clientWidth + 1) sc.scrollLeft += (r.left - cr.left) - 24;
          } else {
            focusEl.scrollIntoView({ block: "center", inline: "nearest" });
          }
        }

        // ---------- card that shows a removed element ----------
        function showCard(entry) {
          var g = entry.ghost;
          var sn = entry.dom.nodeType === 3 ? entry.dom.parentElement : entry.dom;
          var html = sn.outerHTML;
          card.style.display = "block";
          card.querySelector(".vc-ehead").textContent =
            "🗑 Removed element · last seen " + new Date(g.time).toLocaleTimeString() +
            (g.count > 1 ? " · ×" + g.count : "") + "\nWas inside: " + g.path;
          card.querySelector("pre").textContent = html.length > 1500 ? html.slice(0, 1500) + " …" : html;
          card._html = html;
        }

        // ---------- go to result ----------
        function go(dir) {
          var count = bar.querySelector(".vc-ecount");
          if (!results.length) { clearMarks(); card.style.display = "none"; count.textContent = "0/0"; return; }
          idx = (idx + dir + results.length) % results.length;
          var entry = results[idx];
          count.textContent = (idx + 1) + "/" + results.length + (entry.ghost ? " 🗑" : "");

          var nav = entry;
          if (entry.ghost) {
            // removed element: go to the closest parent that still exists on the page
            var anchor = entry.ghost.parent;
            while (anchor && !anchor.isConnected) anchor = anchor.parentElement;
            nav = { dom: anchor || document.body, type: "el", ghost: true };
            showCard(entry);
          } else {
            card.style.display = "none";
          }

          var vnode = n3.nodeMap.get(nav.dom);
          if (!vnode) return;
          for (var p = nav.dom.parentElement; p; p = p.parentElement) {
            var pv = n3.nodeMap.get(p);
            if (pv) pv._isExpand = true;
          }
          So.set(vnode);
          n3._refreshStore();
          setTimeout(function() { focusRow(nav, 0, null); }, 120);
        }

        // ---------- UI ----------
        var wrap = document.createElement("div");
        wrap.className = "vc-esearch";
        wrap.style.cssText = "position:sticky;top:0;z-index:10;background:var(--VC-BG-1);border-bottom:1px solid var(--VC-FG-3);";
        var btn = "padding:4px 10px;border:1px solid var(--VC-FG-3);border-radius:4px;background:var(--VC-BG-2);color:var(--VC-FG-0);font-size:14px;";
        wrap.innerHTML =
          '<div class="vc-ebar" style="display:flex;gap:4px;align-items:center;padding:6px;">' +
            '<input type="text" placeholder=".class  #id  tag  [attr]  text" style="flex:1;min-width:0;padding:6px;border:1px solid var(--VC-FG-3);border-radius:4px;background:var(--VC-BG-2);color:var(--VC-FG-0);font-size:13px;">' +
            '<span class="vc-ecount" style="font-size:12px;min-width:56px;text-align:center;color:var(--VC-FG-1)">0/0</span>' +
            '<button data-d="-1" style="' + btn + '">▲</button>' +
            '<button data-d="1" style="' + btn + '">▼</button>' +
            '<button data-x="1" style="' + btn + '">✕</button>' +
          '</div>' +
          '<div class="vc-ecard" style="display:none;padding:6px;border-top:1px dashed #e53935;max-height:28vh;overflow:auto;">' +
            '<div class="vc-ehead" style="font-size:12px;color:#e53935;white-space:pre-wrap;"></div>' +
            '<pre style="margin:4px 0;font-size:11px;white-space:pre-wrap;word-break:break-all;color:var(--VC-FG-0);"></pre>' +
            '<button data-copy="1" style="' + btn + 'font-size:12px;">Copy HTML</button>' +
          '</div>';
        box.insertBefore(wrap, box.firstChild);

        var bar = wrap.querySelector(".vc-ebar");
        var card = wrap.querySelector(".vc-ecard");
        var input = bar.querySelector("input");

        input.addEventListener("input", function() {
          clearTimeout(timer);
          timer = setTimeout(function() { results = runSearch(input.value); idx = -1; go(1); }, 250);
        });
        input.addEventListener("keydown", function(e) {
          if (e.key === "Enter") { e.preventDefault(); go(e.shiftKey ? -1 : 1); }
        });
        wrap.addEventListener("click", function(e) {
          var b = e.target.closest("button");
          if (!b) return;
          if (b.getAttribute("data-x")) { clearMarks(); wrap.remove(); return; }
          if (b.getAttribute("data-copy")) { try { navigator.clipboard.writeText(card._html || ""); } catch (x) {} return; }
          go(Number(b.getAttribute("data-d")));
        });
        input.focus();
      } catch (e) {
        console.error("Search error:", e);
      }
    }
  };
})()
```

##### second edit

Delete `this.addSettingTab(new VConsoleSettingTab(this.app, this));`
Change `showSwitchButton: true` to `showSwitchButton: false`