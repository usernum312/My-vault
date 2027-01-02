---
icon: lucide-timer-off
---
```dataviewjs
const targetFolder = "003 Daily/001 Active Diaries";
const defaultTime = 20;

const customRules = [
    { term: "حفظ", time: 80, count: 4 }
];

const actionTaskCosts = {
    "hobby": { name: "ممارسة هواية ممتعة", cost: 1, pkg: "", Tcost: 30, effective: false },
    "shower": { name: "أخذ شاور", cost: 1, pkg: "", Tcost: 15, effective: false },  
    "gum": { name: "شراء علكة", cost: 2, pkg: "", Tcost: 2, effective: false },
    "nuts": { name: "شراء مكسرات", cost: 2, pkg: "", Tcost: 2, effective: false },
    "icecream": { name: "شراء آيس كريم", cost: 3, pkg: "", Tcost: 2, effective: false },
    "juice": { name: "شراء عصير مجمد", cost: 3, pkg: "", Tcost: 2, effective: false },
    "read_nov": { name:"قراءة روايات", cost: 3, pkg: "net.waterfox.android.release", Tcost: 45, effective: true },
    "ply_bro": { name: "اللعب مع اخي الصغير", cost: 3, pkg: "", Tcost: 30, effective: false }
};

const defaultGamesData = [
    { name: "RPG Vanilla", pkg: "com.grimdev.grimquest" },
    //{ name: "UnderDark", pkg: "com.FreeDust.UnderDark" },
    { name: "Boom Slingers", pkg: "com.tuokio.boomslingers" },
    { name: "Alto Relaxing", pkg: "com.noodlecake.altosodyssey" },
    { name: "Final Outpost", pkg: "com.ExabyteGames.FinalOutpost" }
];

const audioPath = app.vault.adapter.getResourcePath("004 Meta/001 Attach/002 Attachment media/SNDs/Sounds/Assets/end.m4a");

const todayStr = moment().format("YYYY-MM-DD");
const filePath = `${targetFolder}/${todayStr}.md`;
const page = dv.page(filePath);

if (!page) {
    dv.paragraph("⚠️ لم يتم العثور على ملف يوميات اليوم بعد.");
} else {
    // ===== التخزين داخل الملف نفسه =====
    const APP = "AllowedTime";
    const START = `<!-- ${APP}_DATA_START`;
    const END = `${APP}_DATA_END -->`;
    const filePathSelf = dv.currentFilePath;
    const selfFile = app.vault.getAbstractFileByPath(filePathSelf);

    const defaults = () => ({ customGames: [], appsCache: {}, consumed: null, tasksSpent: null, borrowed: null, activeSession: null });
    const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
    const isValid = d => isObj(d) && Array.isArray(d.customGames) && d.customGames.every(g => isObj(g) && typeof g.pkg === "string")
        && isObj(d.appsCache) && ["consumed", "tasksSpent", "borrowed", "activeSession"].every(k => d[k] === null || isObj(d[k]));

    // العلامات تُطابق كأسطر كاملة وخارج أي code fence فقط
    function parseFile(content) {
        const lines = content.split("\n");
        let fence = null, start = -1, end = -1, afterFence = 0;
        lines.forEach((raw, i) => {
            const line = raw.replace(/\r$/, "");
            const f = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
            if (fence) {
                if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) { fence = null; afterFence = i + 1; }
            } else if (f) { fence = f[1]; start = end = -1; }
            else if (line === START) { start = i; end = -1; }
            else if (line === END) end = i;
        });
        const join = (a, b) => lines.slice(a, b).join("\n");

        if (start === -1 && end === -1) return { before: content, data: defaults(), damaged: false };

        if (start !== -1 && end > start) {
            // أي نص أُضيف بعد الكتلة يُحفظ ويُنقل فوقها
            const tail = join(end + 1).trim();
            const before = join(0, start).trimEnd() + (tail ? "\n\n" + tail : "");
            try {
                const data = { ...defaults(), ...JSON.parse(join(start + 1, end)) };
                if (isValid(data)) {
                    data.customGames.forEach(g => { g.id = g.id || crypto.randomUUID(); });
                    return { before, data, damaged: false };
                }
            } catch (e) {}
            return { before, data: defaults(), damaged: true };
        }

        // كتلة تالفة (إحدى العلامتين مفقودة): تُزال وتُبنى من جديد
        let cutAt = start;
        if (cutAt === -1) {
            cutAt = lines.findIndex((l, i) => i >= afterFence && i < end && l.trim() === "{");
            if (cutAt === -1) cutAt = end;
        }
        const rest = end > cutAt ? join(end + 1) : "";
        return { before: join(0, cutAt).trimEnd() + (rest.trim() ? "\n\n" + rest.trim() : ""), data: defaults(), damaged: true };
    }

    function buildFile(before, data) {
        const json = JSON.stringify(data, null, 2).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
        return `${before.trimEnd()}\n\n${START}\n${json}\n${END}\n`;
    }

    // قراءة وتعديل وكتابة في عملية ذرية واحدة. إذا أعاد mutate القيمة false أو كانت الكتلة تالفة فلا يُكتب شيء
    const DAMAGED = "كتلة البيانات غير صالحة، ولم يتم تغيير أي شيء. أصلحها يدوياً أو اضغط زر إعادة التعيين.";

    async function changeStore(mutate) {
        let result, ok = true, broken = false;
        await app.vault.process(selfFile, content => {
            const { before, data, damaged } = parseFile(content);
            broken = damaged;
            if (damaged) return content;
            ok = mutate(data) !== false;
            result = data;
            return ok ? buildFile(before, data) : content;
        });
        if (broken) { showDamaged(true); throw new Error(DAMAGED); }
        render(result);
        return ok;
    }

    async function loadStore() {
        const parsed = parseFile(await app.vault.read(selfFile));
        showDamaged(parsed.damaged);
        if (!parsed.damaged) render(parsed.data);
    }

    // إعادة بناء الكتلة بالإعدادات الافتراضية، فقط عند الضغط على الزر
    async function resetStore() {
        await app.vault.process(selfFile, content => {
            const { before, damaged } = parseFile(content);
            return damaged ? buildFile(before, defaults()) : content;
        });
        await loadStore();
    }

    const showError = e => { console.error(e); new Notice("خطأ في التخزين: " + e.message); };

    // ===== حساب الأرصدة =====
    function sumTasks(key, fallback) {
        const current = dv.page(filePath);
        let total = 0;
        for (let task of current ? current.file.tasks.where(t => t.completed) : []) {
            const rule = customRules.find(r => task.text.includes(r.term));
            total += rule ? rule[key] : fallback;
        }
        return total;
    }

    const todays = (entry, field) => entry && entry.date === todayStr ? entry[field] || 0 : 0;

    function balances(data) {
        return {
            totalTime: Math.max(0, sumTasks("time", defaultTime) + todays(data.borrowed, "minutes") - todays(data.consumed, "consumedTime")),
            totalTasks: Math.max(0, sumTasks("count", 1) - todays(data.tasksSpent, "spentTasks"))
        };
    }

    // حالة الواجهة المؤقتة فقط (لا تُحفظ في الملف)
    const mem = window.__allowedTime || (window.__allowedTime = { videoTime: 5, gameTime: 5, panelOpen: false, modalOpen: false, draft: {}, interval: null, rung: 0, fetching: false });
    const state = { ...balances(defaults()), videoTime: mem.videoTime, gameTime: mem.gameTime, panelOpen: mem.panelOpen };
    let storeData = defaults();

    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const FALLBACK_ICON = "https://cdn-icons-png.flaticon.com/512/3408/3408506.png";

    async function fetchAppMetadataFromStore(pkg) {
        let appName = "";
        let iconUrl = "https://cdn-icons-png.flaticon.com/512/3408/3408506.png";

        try {
            const url = `https://play.google.com/store/apps/details?id=${pkg}`;
            const response = await requestUrl({ url: url, method: 'GET' });
            const htmlText = response.text;
            
            const iconMatch = htmlText.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i) || 
                              htmlText.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
            if (iconMatch && iconMatch[1]) iconUrl = iconMatch[1];

            const nameMatch = htmlText.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i) || 
                              htmlText.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
            if (nameMatch && nameMatch[1]) {
                appName = nameMatch[1].replace(/\s-\sApps\son\sGoogle\sPlay/i, "").trim();
            }
        } catch (e) {}

        return { name: appName, icon: iconUrl };
    }

    let viewContainer;
    const dvContainer = dv.el("div", "");

    function buildGamesGridHTML() {
        return [...defaultGamesData, ...storeData.customGames].map(g => {
            const cached = storeData.appsCache[g.pkg] || {};
            const name = esc(g.name || cached.name || g.pkg.split('.').pop());
            const icon = esc(g.icon || cached.icon || FALLBACK_ICON);
            return `
            <div style="text-align:center; background:var(--background-primary); padding:8px; border-radius:6px; border:1px solid var(--background-modifier-border); display:flex; flex-direction:column; justify-content:space-between; align-items:center;">
                <a href="android-app://${esc(g.pkg)}" style="display:block; text-decoration:none; margin-bottom:5px;">
                    <img src="${icon}" style="width:54px; height:54px; border-radius:12px; object-fit:cover; border:1px solid rgba(0,0,0,0.1);" title="${name}" />
                </a>
                <div style="font-size:11px; font-weight:bold; color:var(--text-normal); height:32px; overflow:hidden;">${name}</div>
                <button class="play-btn" data-pkg="${esc(g.pkg)}" style="font-size:10px; padding:4px 2px; margin-top:8px; width:100%; cursor:pointer;">ابدأ اللعب</button>
            </div>`;
        }).join('');
    }

    viewContainer = document.createElement("div");
    dvContainer.appendChild(viewContainer);

    viewContainer.innerHTML = `
        <div class="custom-popup-overlay" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:9999; align-items:center; justify-content:center;">
            <div style="background:var(--background-primary); padding:20px; border-radius:10px; width:85%; max-width:350px; text-align:center; border:2px solid var(--interactive-accent); box-shadow:0 4px 15px rgba(0,0,0,0.3);">
                <p class="popup-message" style="font-size:15px; font-weight:bold; margin-bottom:15px; color:var(--text-normal);"></p>
                <button class="popup-close-btn" style="background:var(--interactive-accent); color:white; border:none; padding:8px 25px; border-radius:5px; cursor:pointer; font-weight:bold;">حسناً</button>
            </div>
        </div>

        <!-- Add New Game Modal -->
        <div class="add-game-modal" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); z-index:9999; align-items:center; justify-content:center;">
            <div style="background:var(--background-primary); padding:20px; border-radius:10px; width:90%; max-width:350px; border:1px solid var(--interactive-accent); box-shadow:0 4px 15px rgba(0,0,0,0.4); text-align:right;">
                <h3 style="margin-top:0; font-size:16px; margin-bottom:15px;">➕ إضافة لعبة جديدة</h3>
                <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">اسم اللعبة (اختياري):</label>
                <input type="text" class="add-game-name" style="width:100%; padding:8px; margin-bottom:12px; border-radius:4px; border:1px solid var(--background-modifier-border); background:var(--background-secondary); color:var(--text-normal);" />
                <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">أيقونة اللعبة (اختياري):</label>
                <input type="text" class="add-game-icon" style="width:100%; padding:8px; margin-bottom:12px; border-radius:4px; border:1px solid var(--background-modifier-border); background:var(--background-secondary); color:var(--text-normal);" />
                
                <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">اسم الحزمة (إجباري):</label>
                <input type="text" class="add-game-pkg" style="width:100%; padding:8px; margin-bottom:15px; border-radius:4px; border:1px solid var(--background-modifier-border); background:var(--background-secondary); color:var(--text-normal);" />
                
                <div style="display:flex; justify-content:flex-end; gap:8px;">
                    <button class="cancel-add-game-btn" style="background:var(--background-secondary); color:var(--text-normal); border:1px solid var(--background-modifier-border); padding:6px 14px; border-radius:4px; cursor:pointer;">إلغاء</button>
                    <button class="save-add-game-btn" style="background:var(--interactive-accent); color:white; border:none; padding:6px 14px; border-radius:4px; cursor:pointer; font-weight:bold;">حفظ</button>
                </div>
            </div>
        </div>

        <div style="background: var(--background-secondary); padding: 15px; border-radius: 8px; margin-bottom: 15px; display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
            <div style="border-left: 3px solid var(--interactive-accent); padding-left:10px; text-align:right;">
                <p style="margin:0; font-size:13px; color:var(--text-muted);">🎯 المهمات المتاحة:</p>
                <p style="margin:5px 0 0 0; font-size:20px; font-weight:bold; color:var(--interactive-accent);"><span class="ui-tasks">${state.totalTasks}</span> مهمة</p>
            </div>
            <button id="Borrowed-time" style="position: absolute; right: 5px; width: 15px !important; height: 15px !important; padding: 0 !important; font-size: 11px; border-radius: 9px; cursor: pointer; color: white; text-align: center;" title="إضافة وقت مستعار">+</button>
            <div style="text-align:right;">
                <p style="margin:0; font-size:13px; color:var(--text-muted);">⏳ وقت الترفيه المتاح:</p>
                <p style="margin:5px 0 0 0; font-size:20px; font-weight:bold; color:var(--text-accent);"><span class="ui-time">${state.totalTime}</span> دقيقة</p>
            </div>
        </div>

        <button class="ui-toggle-btn" style="width:100%; padding:10px; font-weight:bold; background:var(--interactive-accent); color:white; border-radius:6px; margin-bottom:15px; cursor:pointer;">✨ فتح لوحة المقايضة والترفيه</button>

        <div class="ui-trading-panel" style="display: none;">
            
            <div style="border: 1px solid var(--background-modifier-border); padding: 12px; border-radius: 6px; margin-bottom: 12px;">
                <h4 style="margin-top:0;">📺 مشاهدة الفيديوهات</h4>
                <div style="display:flex; align-items:center; gap: 12px;">
                    <button class="video-minus" style="padding:4px 12px;">-</button>
                    <span style="font-weight:bold; font-size:16px;"><span class="ui-video-time">${state.videoTime}</span> دقيقة</span>
                    <button class="video-plus" style="padding:4px 12px;">+</button>
                    <button class="video-start" style="background:var(--text-accent); color:white; margin-right:auto; padding:6px 12px; cursor:pointer;">بدء المشاهدة</button>
                </div>
            </div>

            <div style="border: 1px solid var(--background-modifier-border); padding: 12px; border-radius: 6px; margin-bottom: 12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <h4 style="margin:0;">🎮 الألعاب المتاحة</h4>
                    <button class="open-add-game-btn" style=" color:white; border:none; width:26px; height:26px; border-radius:50%; font-weight:bold; font-size:16px; line-height:1; cursor:pointer; display:flex; align-items:center; justify-content:center;" title="إضافة لعبة جديدة">+</button>
                </div>
                <div style="margin-bottom:15px; display:flex; align-items:center; gap:12px; background:var(--background-primary); padding:8px; border-radius:6px;">
                    <span>⏱️ حدد وقت اللعب:</span>
                    <button class="game-minus" style="padding:2px 10px;">-</button>
                    <span style="font-weight:bold;"><span class="ui-game-time">${state.gameTime}</span> دقيقة</span>
                    <button class="game-plus" style="padding:2px 10px;">+</button>
                </div>
                <div class="ui-games-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 12px;">
                    
                </div>
            </div>

            <div style="border: 1px solid var(--background-modifier-border); padding: 12px; border-radius: 6px; margin-bottom: 12px;">
                <h4 style="margin-top:0;">🛒 المكافئات المتاحة</h4>
                <div class="ui-actions-grid" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap:8px;">
                    ${Object.keys(actionTaskCosts).map(key => {
                        const act = actionTaskCosts[key];
                        let icon = "";
                        if (act.pkg && act.pkg !== "") icon += "← ";
                        if (act.effective) icon += "⏱ ";
                        const isDisabled = act.cost > state.totalTasks;
                        const opacityStyle = isDisabled ? "opacity:0.4; cursor:not-allowed;" : "";
                        return `
                            <button class="act-btn" data-key="${key}" style="text-align:right; padding:8px; font-size:12px; cursor:pointer; ${opacityStyle}" ${isDisabled ? 'disabled' : ''}>
                                ${icon}${act.name} (خصم ${act.cost} مهمة)
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>

            <div class="countdown-box" style="display:none; background: var(--text-selection); padding:15px; border-radius:6px; font-weight:bold; text-align:center; margin-top:10px; border:1px solid var(--interactive-accent);">
                ⏳ الجلسة نشطة! متبقي: <span class="clock-display" style="font-size:18px; color:var(--text-accent);">00:00</span>
            </div>
        </div>
    `;

    function showPopup(message) {
        const overlay = viewContainer.querySelector(".custom-popup-overlay");
        const msgEl = viewContainer.querySelector(".popup-message");
        if (overlay && msgEl) {
            msgEl.innerText = message;
            overlay.style.display = "flex";
        }
    }

    function updateTextUI() {
        const tasksEl = viewContainer.querySelector(".ui-tasks");
        const timeEl = viewContainer.querySelector(".ui-time");
        const videoEl = viewContainer.querySelector(".ui-video-time");
        const gameEl = viewContainer.querySelector(".ui-game-time");
        
        if (tasksEl) tasksEl.innerText = state.totalTasks;
        if (timeEl) timeEl.innerText = state.totalTime;
        if (videoEl) videoEl.innerText = state.videoTime;
        if (gameEl) gameEl.innerText = state.gameTime;
        
        const panel = viewContainer.querySelector(".ui-trading-panel");
        const toggleBtn = viewContainer.querySelector(".ui-toggle-btn");
        
        if (panel && toggleBtn) {
            if (state.panelOpen) {
                panel.style.display = "block";
                toggleBtn.innerText = "🔼 إخفاء لوحة المقايضة";
            } else {
                panel.style.display = "none";
                toggleBtn.innerText = "✨ فتح لوحة المقايضة والترفيه";
            }
        }
    }

    function updateActionButtons() {
        const actionButtons = viewContainer.querySelectorAll(".act-btn");
        actionButtons.forEach(btn => {
            const key = btn.getAttribute("data-key");
            const act = actionTaskCosts[key];
            if (!act) return;
            
            const isDisabled = act.cost > state.totalTasks;
            if (isDisabled) {
                btn.style.opacity = "0.4";
                btn.style.cursor = "not-allowed";
                btn.disabled = true;
            } else {
                btn.style.opacity = "1";
                btn.style.cursor = "pointer";
                btn.disabled = false;
            }
        });
    }

    function render(data) {
        storeData = data;
        Object.assign(state, balances(data), { videoTime: mem.videoTime, gameTime: mem.gameTime, panelOpen: mem.panelOpen });
        viewContainer.querySelector(".ui-games-grid").innerHTML = buildGamesGridHTML();
        updateTextUI();
        updateActionButtons();
        resumeCountdown(data.activeSession);
    }

    // العداد يُستعاد من الملف، فيستمر بعد إعادة الرسم أو إعادة فتح الملف
    function resumeCountdown(session) {
        const countBox = viewContainer.querySelector(".countdown-box");
        const clockDisp = viewContainer.querySelector(".clock-display");
        clearInterval(mem.interval);
        countBox.style.display = "none";
        if (!session) return;
        const endTime = session.startTime + session.durationMinutes * 60000;
        if (Date.now() >= endTime + 5000) return;

        const tick = () => {
            const msLeft = endTime - Date.now();
            if (msLeft <= 0) {
                clearInterval(mem.interval);
                countBox.style.display = "none";
                if (mem.rung !== session.id) {
                    mem.rung = session.id;
                    new Audio(audioPath).play().catch(e => console.log("Audio play blocked: ", e));
                }
                return;
            }
            const s = Math.ceil(msLeft / 1000);
            clockDisp.innerText = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        };
        countBox.style.display = "block";
        mem.interval = setInterval(tick, 1000);
        tick();
    }

    const newSession = minutes => ({ id: crypto.randomUUID(), date: todayStr, startTime: Date.now(), durationMinutes: minutes });
    const addConsumed = (d, minutes) => { d.consumed = { date: todayStr, consumedTime: todays(d.consumed, "consumedTime") + minutes }; };

    async function openWithTimer(url, minutes) {
        /*try {
            await app.vault.adapter.write(".timer.md", minutes.toString());
        } catch (err) {
            console.error("خطأ أثناء الكتابة في ملف التوقيت: ", err);
        }*/
        window.open(url);
    }

    // خصم الوقت وبدء الجلسة في كتابة واحدة
    async function startActivity(url, minutes) {
        const ok = await changeStore(d => {
            if (balances(d).totalTime < minutes) return false;
            addConsumed(d, minutes);
            d.activeSession = newSession(minutes);
        });
        if (!ok) return showPopup("❌ رصيد الدقائق المتاحة لديك لا يكفي لهذه المدة!");
        await openWithTimer(url, minutes);
    }

    // خصم المهمات (والدقائق إن لزم) معاً أو لا شيء
    async function trade(act) {
        const minutes = act.Tcost || 5;
        let problem = "";
        const ok = await changeStore(d => {
            const b = balances(d);
            if (b.totalTasks < act.cost) { problem = `❌ رصيد المهمات غير كافٍ! تحتاج إلى ${act.cost} مهمات لهذه المقايضة، لديك ${b.totalTasks} مهمات فقط.`; return false; }
            if (act.effective && b.totalTime < minutes) { problem = `❌ رصيد الدقائق المتاحة لا يكفي! تحتاج ${minutes} دقيقة.`; return false; }
            d.tasksSpent = { date: todayStr, spentTasks: todays(d.tasksSpent, "spentTasks") + act.cost };
            if (act.effective) addConsumed(d, minutes);
            d.activeSession = newSession(minutes);
        });
        if (!ok) return showPopup(problem);
        new Notice(`🛒 تم تسجيل مقايضة (${act.name}) بنجاح!`);
        if (act.effective) await openWithTimer(`android-app://${act.pkg}`, minutes);
    }

    // جلب الأيقونات الناقصة ثم حفظها دفعة واحدة
    async function loadAllAppsMetadata() {
        if (mem.fetching) return;
        mem.fetching = true;
        try {
            const found = {};
            for (let g of [...defaultGamesData, ...storeData.customGames]) {
                if (g.icon || storeData.appsCache[g.pkg]) continue;
                const meta = await fetchAppMetadataFromStore(g.pkg);
                found[g.pkg] = { name: g.name || meta.name || g.pkg.split('.').pop(), icon: meta.icon, timestamp: Date.now() };
            }
            if (Object.keys(found).length) await changeStore(d => { Object.assign(d.appsCache, found); });
        } finally {
            mem.fetching = false;
        }
    }

    const warning = document.createElement("div");
    warning.style.display = "none";
    warning.innerHTML = `<p>⚠️ ${DAMAGED}</p><button class="reset-data-btn">إعادة تعيين البيانات (يحذف المحفوظ)</button>`;
    viewContainer.appendChild(warning);
    function showDamaged(damaged) { warning.style.display = damaged ? "block" : "none"; }

    const modal = viewContainer.querySelector(".add-game-modal");
    const inputs = { name: ".add-game-name", icon: ".add-game-icon", pkg: ".add-game-pkg" };
    for (const [key, selector] of Object.entries(inputs)) {
        const el = viewContainer.querySelector(selector);
        el.value = mem.draft[key] || "";
        el.addEventListener("input", () => { mem.draft[key] = el.value; });
    }
    const setModal = open => { mem.modalOpen = open; modal.style.display = open ? "flex" : "none"; };
    setModal(mem.modalOpen);

    async function onClick(target) {
        const has = c => target.classList.contains(c);
        const step = (key, delta) => { mem[key] = state[key] = Math.max(5, mem[key] + delta); updateTextUI(); };

        if (has("reset-data-btn")) await resetStore();
        else if (has("popup-close-btn")) viewContainer.querySelector(".custom-popup-overlay").style.display = "none";
        else if (has("open-add-game-btn")) setModal(true);
        else if (has("cancel-add-game-btn")) setModal(false);
        else if (has("video-minus")) step("videoTime", -5);
        else if (has("video-plus")) step("videoTime", 5);
        else if (has("game-minus")) step("gameTime", -5);
        else if (has("game-plus")) step("gameTime", 5);
        else if (has("ui-toggle-btn")) {
            mem.panelOpen = !mem.panelOpen;
            await loadStore();
        }
        else if (todayStr !== moment().format("YYYY-MM-DD")) showPopup("📅 بدأ يوم جديد، أعد فتح الملف أولاً.");
        else if (target.id === "Borrowed-time") {
            await changeStore(d => { d.borrowed = { date: todayStr, minutes: todays(d.borrowed, "minutes") + 20 }; });
            new Notice("تم إضافة 20 دقائق وقت مستعار");
        }
        else if (has("save-add-game-btn")) {
            const [name, icon, pkg] = ["name", "icon", "pkg"].map(k => (mem.draft[k] || "").trim());
            if (!pkg) return showPopup("❌ يرجى إدخال اسم الحزمة (Package Name) على الأقل.");
            await changeStore(d => { d.customGames.push({ id: crypto.randomUUID(), name, pkg, icon }); });
            mem.draft = {};
            Object.values(inputs).forEach(s => { viewContainer.querySelector(s).value = ""; });
            setModal(false);
            new Notice("🎮 تم إضافة اللعبة بنجاح!");
            await loadAllAppsMetadata();
        }
        else if (has("video-start")) await startActivity('https://youtube.com', state.videoTime);
        else if (has("play-btn")) {
            const pkg = target.getAttribute("data-pkg");
            let url = pkg;
            if (!pkg.includes("https://") && !pkg.includes("android-app://")) {
                url = pkg.includes("com.") || pkg.includes("net.") ? `android-app://${pkg}` : `https://${pkg}`;
            }
            await startActivity(url, state.gameTime);
        }
        else if (has("act-btn")) await trade(actionTaskCosts[target.getAttribute("data-key")]);
    }

    viewContainer.addEventListener("click", e => { onClick(e.target).catch(showError); });

    // تحديث عند تغير هذا الملف (مثلاً بالمزامنة) أو ملف اليوميات
    dv.component.registerEvent(app.vault.on("modify", f => { if (f.path !== filePathSelf) return;
        clearTimeout(mem.reload);
        mem.reload = setTimeout(() => loadStore().catch(showError), 1500);
    }));
    dv.component.registerEvent(app.metadataCache.on("dataview:metadata-change", (type, f) => { if (f && f.path === filePath) loadStore().catch(showError); }));

    loadStore().then(loadAllAppsMetadata).catch(showError);
}
```

<!-- AllowedTime_DATA_START
{
  "customGames": [],
  "appsCache": {
    "com.grimdev.grimquest": {
      "name": "RPG Vanilla",
      "icon": "https://play-lh.googleusercontent.com/pcsb/AEecphYhsEkI2l8fpiXfr9_Cj_q1l8OWgugO5xU_ABnHryJlbGcKvfhQvkTd9xT-3z4052nBvW7Os8G0cgA4o2fbIPFMothdVYQ=s0-br30",
      "timestamp": 1798829947669
    },
    "com.tuokio.boomslingers": {
      "name": "Boom Slingers",
      "icon": "https://play-lh.googleusercontent.com/ANu6LXbDKT6oLyvbs7aQgEgXtJu44v6a9Cp3UQJxubMGgJ4d4hWdIo5Y3RuED6u_yBJ_jLMf0tgrCb3A_KPWBw=s0-br30",
      "timestamp": 1798829948045
    },
    "com.noodlecake.altosodyssey": {
      "name": "Alto Relaxing",
      "icon": "https://play-lh.googleusercontent.com/9URwm9Pyp4-hf73pD-4Ka9ZnMPLE8--iZ2wddsXm3I0AguLAdyotFkYUl_PPTIrWhHRjl-i-BIdpSicxCZPURbw=s0-br30",
      "timestamp": 1798829948388
    },
    "com.ExabyteGames.FinalOutpost": {
      "name": "Final Outpost",
      "icon": "https://play-lh.googleusercontent.com/AVdWexI84JRerP0-QQwRN7MoWlH8IG6BdrzzIwIBCLxf4T_7J0hArO4om703GBoSZv_WQl3Xbr1aOkqOSRFD=s0-br30",
      "timestamp": 1798829948701
    }
  },
  "consumed": null,
  "tasksSpent": null,
  "borrowed": null,
  "activeSession": null
}
AllowedTime_DATA_END -->
