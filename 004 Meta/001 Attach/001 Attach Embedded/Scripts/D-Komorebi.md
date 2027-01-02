---
ui: preview-force
icon: lucide-layout-dashboard
link pages:
  - "[[Dashboard]]"
  - "[[Tasks]]"
cssclasses:
  - metadata-no-actions
  - center-titles
  - font-bold
---
![[Auto-run scripts]]![[Tracker Q]]
```dataviewjs
const KOMO_STYLE_ID = 'komo-dashboard-style';
const komoCss = `
/*
  Dashboard-Komorebi — embedded styles
  Catppuccin Mocha palette · JetBrains Mono
  Original design by InlitX
*/
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600;700&family=Noto+Sans+JP:wght@300;400;500;700&display=swap');

/* ── DESIGN TOKENS ── */
:root {
  --komo-base:          #0d0e14;
  --komo-surface:       #111218;
  --komo-overlay:       #181920;
  --komo-raised:        #1e1f29;
  --komo-border:        rgba(203, 166, 247, 0.13);
  --komo-border-hover:  rgba(203, 166, 247, 0.32);
  --komo-border-sakura: rgba(245, 194, 231, 0.26);

  --komo-sakura:   #f5c2e7;
  --komo-lavender: #cba6f7;
  --komo-teal:     #89dceb;
  --komo-yellow:   #f9e2af;
  --komo-red:      #f38ba8;
  --komo-green:    #a6e3a1;
  --komo-peach:    #fab387;

  --komo-text:    #cdd6f4;
  --komo-sub:     #a6adc8;
  --komo-muted:   #585b70;
  --komo-faint:   #313244;

  --komo-font:    'JetBrains Mono', 'Noto Sans JP', monospace;
  --komo-font-jp: 'Noto Sans JP', sans-serif;

  --komo-radius:  3px;
  --komo-gap:     14px;
  --komo-pad:     18px;
  --komo-shadow:  0 2px 20px rgba(0,0,0,0.45);
}

/* ── BLOCK RESET ── */
.komo-header-block,
.komo-grid-block,
.komo-bottom-block {
  font-family: var(--komo-font) !important;
  color: var(--komo-text);
  max-width: 1460px;
  margin: 0 auto;
  padding: 0 4px;
}
.komo-header-block { padding-top: 4px; }
.komo-bottom-block { padding-bottom: 20px; }
.komo-header-block p,
.komo-grid-block p,
.komo-bottom-block p { margin: 0 !important; }

/* ── HEADER ── */
.komo-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--komo-gap);
  background: var(--komo-surface);
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  padding: 20px 26px;
  margin-bottom: 10px;
  position: relative;
  overflow: hidden;
}
.komo-header::before {
  content: '桜';
  position: absolute;
  right: -20px; bottom: -40px;
  font-size: 180px;
  color: var(--komo-sakura);
  opacity: 0.018;
  font-family: var(--komo-font-jp);
  pointer-events: none;
  user-select: none;
  line-height: 1;
}
.komo-brand { display: flex; flex-direction: column; gap: 4px; }
.komo-title {
  font-size: 1.55rem;
  font-weight: 700;
  color: var(--komo-sakura);
  letter-spacing: 0.08em;
  line-height: 1;
  cursor: text;
  outline: none;
  border-bottom: 1px dashed transparent;
  transition: border-color 0.2s;
  caret-color: var(--komo-sakura);
  -webkit-background-clip: unset;
  background-clip: unset;
  -webkit-text-fill-color: unset;
}
.komo-title:focus { border-color: var(--komo-border-sakura); }
.komo-title::before { content: '> '; color: var(--komo-muted); }
.komo-mantra {
  font-size: 0.72rem;
  color: var(--komo-muted);
  letter-spacing: 0.04em;
  cursor: text;
  outline: none;
  caret-color: var(--komo-sub);
  line-height: 1.4;
  transition: color 0.2s;
}
.komo-mantra:focus { color: var(--komo-sub); }
.komo-mantra::before { content: '// '; }

.komo-clock-block { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.komo-time {
  font-size: 2.4rem;
  font-weight: 600;
  color: var(--komo-text);
  letter-spacing: 0.04em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.komo-date { font-size: 0.68rem; color: var(--komo-muted); text-align: center; letter-spacing: 0.02em; }
.komo-sep { opacity: 0.4; margin: 0 4px; }
.komo-date-en { color: var(--komo-faint); opacity: 0.7; }

.komo-header-right { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
.komo-greeting { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.komo-greet-jp {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--komo-lavender);
  font-family: var(--komo-font);
  letter-spacing: 0.18em;
  text-transform: uppercase;
}
.komo-greet-en { font-size: 0.68rem; color: var(--komo-muted); letter-spacing: 0.04em; }

.komo-stats-row { display: flex; gap: 6px; }
.komo-pill {
  display: flex;
  flex-direction: column;
  align-items: center;
  background: var(--komo-overlay);
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  padding: 6px 12px;
  min-width: 48px;
  transition: border-color 0.2s;
}
.komo-pill:hover { border-color: var(--komo-border-hover); }
.komo-pill-num { font-size: 1.05rem; font-weight: 600; color: var(--komo-text); line-height: 1; }
.komo-pill-lbl { font-size: 0.58rem; color: var(--komo-muted); letter-spacing: 0.06em; margin-top: 2px; }

.komo-divider {
  height: 1px;
  background: linear-gradient(to right, transparent, var(--komo-sakura), transparent);
  opacity: 0.12;
  margin: 2px 0 10px;
}

/* ── SHARED CARD ── */
.komo-card {
  background: var(--komo-surface);
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  padding: var(--komo-pad);
  transition: border-color 0.2s;
}
.komo-card:hover { border-color: var(--komo-border-hover); }

.komo-music-card {
  padding: 0 !important;
  overflow: hidden !important;
  display: flex !important;
  flex-direction: column !important;
  height: 260px !important;
  max-height: 260px !important;
  min-height: 260px !important;
}
.komo-music-card .komo-label { flex-shrink: 0 !important; padding: 14px 14px 8px 14px !important; }
.komo-music-player {
  display: flex !important;
  flex-direction: column !important;
  flex: 1 1 auto !important;
  padding: 0 12px 12px 12px !important;
  gap: 8px !important;
  overflow: hidden !important;
  min-height: 0 !important;
}
.komo-music-player.komo-music-img-mode { padding: 0 !important; gap: 0 !important; }
.komo-music-player .komo-spotify-container {
  flex: 0 0 auto !important;
  height: 152px !important;
  overflow: hidden !important;
  border-radius: 4px !important;
  background: var(--komo-overlay) !important;
}
.komo-music-player .komo-spotify-container iframe {
  width: 100% !important;
  height: 152px !important;
  border: none !important;
  display: block !important;
}
.komo-music-player .komo-music-error {
  flex: 1 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  color: var(--komo-muted) !important;
  font-size: 0.75rem !important;
}
.komo-playlist-wrap {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 6px !important;
  padding: 8px !important;
  flex-shrink: 0 !important;
  background: var(--komo-overlay) !important;
  border-radius: 4px !important;
}
.komo-playlist-btn {
  padding: 3px 8px !important;
  background: var(--komo-surface) !important;
  border: 1px solid var(--komo-border) !important;
  border-radius: 4px !important;
  cursor: pointer !important;
  font-size: 10px !important;
  color: var(--komo-sub) !important;
  font-family: var(--komo-font) !important;
  white-space: nowrap !important;
  line-height: 1.4 !important;
  transition: all 0.15s !important;
}
.komo-playlist-btn:hover {
  background: rgba(245, 194, 231, 0.1) !important;
  border-color: var(--komo-sakura) !important;
  color: var(--komo-sakura) !important;
}

.komo-label {
  font-size: 0.6rem;
  font-weight: 500;
  color: var(--komo-sakura);
  opacity: 0.75;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  margin-bottom: 12px;
  font-family: var(--komo-font);
  display: flex;
  align-items: center;
  gap: 6px;
}
.komo-label::before { content: '//'; color: var(--komo-muted); opacity: 0.6; font-family: var(--komo-font); }

/* ── MAIN GRID ── */
.komo-grid {
  display: grid;
  grid-template-columns: 220px 1fr 200px;
  gap: var(--komo-gap);
  margin-bottom: var(--komo-gap);
}
.komo-col-left { display: flex; flex-direction: column; gap: var(--komo-gap); }

/* Focus card */
.komo-focus {
  font-size: 1.1rem !important;
  font-weight: 400 !important;
  color: var(--komo-text) !important;
  outline: none;
  line-height: 1.5 !important;
  cursor: text;
  min-height: 160px;
  caret-color: var(--komo-sakura);
  font-family: 'Noto Sans JP', sans-serif !important;
}
.markdown-preview-view .komo-focus *,
.markdown-reading-view .komo-focus *,
.view-content .komo-focus *,
.komo-focus div, .komo-focus p,
.komo-focus span, .komo-focus font {
  font-family: 'Noto Sans JP', sans-serif !important;
  font-size: 1.1rem !important;
  font-weight: 400 !important;
  color: var(--komo-text) !important;
  line-height: 1.5 !important;
  background: transparent !important;
  -webkit-text-fill-color: var(--komo-text) !important;
}
.komo-focus:empty::before {
  content: attr(placeholder);
  color: var(--komo-muted);
  font-size: 0.85rem;
  font-family: 'Noto Sans JP', sans-serif;
  font-weight: 300;
}

/* System quick actions */
.komo-sys-card .komo-label { margin-bottom: 10px; }
.komo-act-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
.komo-act-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 10px 4px;
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  cursor: pointer;
  transition: all 0.15s ease;
  background: var(--komo-overlay);
}
.komo-act-btn:hover {
  border-color: var(--komo-sakura);
  background: rgba(245, 194, 231, 0.05);
  transform: translateY(-1px);
}
.komo-act-icon { color: var(--komo-lavender); display: flex; align-items: center; justify-content: center; }
.komo-act-icon svg { width: 15px; height: 15px; }
.komo-act-lbl { font-size: 0.57rem; color: var(--komo-muted); letter-spacing: 0.06em; text-align: center; }
.komo-act-btn:hover .komo-act-lbl { color: var(--komo-sub); }

/* ── CENTER — COLLECTION CARDS ── */
.komo-col-center { display: flex; flex-direction: column; gap: var(--komo-gap); }
.komo-cards-card { flex: 1; }
.komo-cards-hdr { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.komo-cards-hdr .komo-label { margin-bottom: 0; }
.komo-add-card-btn {
  font-size: 0.6rem;
  color: var(--komo-muted);
  cursor: pointer;
  padding: 4px 10px;
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  transition: all 0.15s;
  background: var(--komo-overlay);
}
.komo-add-card-btn:hover {
  color: var(--komo-sakura);
  border-color: var(--komo-border-sakura);
  background: rgba(245, 194, 231, 0.08);
}
.komo-cards-container {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(180px, 100%), 1fr));
  gap: 16px;
  max-height: 500px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--komo-faint) transparent;
}
.komo-cards-container::-webkit-scrollbar { width: 4px; }
.komo-cards-container::-webkit-scrollbar-thumb { background: var(--komo-faint); border-radius: 2px; }
.komo-cards-big { grid-template-columns: repeat(auto-fill, minmax(min(200px, 100%), 1fr)); }
.komo-cards-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 80px 20px;
  color: var(--komo-muted);
  font-size: 0.85rem;
  grid-column: 1 / -1;
}
.komo-related-card {
  background: var(--komo-overlay);
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  padding: 16px;
  transition: all 0.15s ease;
  position: relative;
  overflow: hidden;
}
.komo-card-big { min-height: 160px; }
.komo-related-card:hover { border-color: var(--komo-border-hover); box-shadow: 0 4px 12px rgba(0,0,0,0.2); }
.komo-card-img-wrap {
  width: 100%;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.2rem;
  margin-bottom: 12px;
  border-radius: var(--komo-radius);
  background: var(--komo-raised);
  overflow: hidden;
}
.komo-card-img-wrap-big {
  width: 100%;
  height: 100px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.8rem;
  margin-bottom: 12px;
  border-radius: var(--komo-radius);
  background: var(--komo-raised);
  overflow: hidden;
}
.komo-card-img, .komo-card-img-big { width: 100%; height: 100%; object-fit: cover; }
.komo-card-content, .komo-card-content-big { text-align: center; }
.komo-card-title {
  font-size: 0.8rem; font-weight: 600; color: var(--komo-text); margin-bottom: 4px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.komo-card-title-big {
  font-size: 0.95rem; font-weight: 600; color: var(--komo-text); margin-bottom: 6px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.komo-card-subtitle { font-size: 0.65rem; color: var(--komo-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.komo-card-subtitle-big { font-size: 0.75rem; color: var(--komo-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.komo-card-actions { position: absolute; top: 6px; right: 6px; display: flex; gap: 4px; opacity: 0; transition: opacity 0.15s; }
.komo-related-card:hover .komo-card-actions { opacity: 1; }
.komo-card-action {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.7rem;
  color: var(--komo-muted);
  cursor: pointer;
  border-radius: 2px;
  transition: all 0.1s;
  background: var(--komo-surface);
  border: 1px solid var(--komo-border);
}
.komo-card-action:hover { color: var(--komo-text); background: var(--komo-raised); }
.komo-card-del:hover { color: var(--komo-red); border-color: var(--komo-red); }

/* Card modal / forms */
.komo-card-modal { min-width: min(380px, 92vw); }
.komo-card-form { display: flex; flex-direction: column; gap: 14px; margin-bottom: 16px; }
.komo-form-row { display: flex; flex-direction: column; gap: 6px; }
.komo-form-row label { font-size: 0.6rem; color: var(--komo-muted); text-transform: uppercase; letter-spacing: 0.08em; }
.komo-form-row select { cursor: pointer; }
.komo-form-row select option { background: var(--komo-surface); color: var(--komo-text); }
.komo-color-grid { display: flex; gap: 10px; flex-wrap: wrap; }
.komo-color-dot { width: 28px; height: 28px; border-radius: 50%; cursor: pointer; border: 2px solid transparent; transition: all 0.15s; }
.komo-color-dot:hover { transform: scale(1.1); }
.komo-color-dot.active { border-color: var(--komo-text); box-shadow: 0 0 8px rgba(255,255,255,0.2); }

/* ── RIGHT COLUMN — CALENDAR ── */
.komo-col-right { display: flex; flex-direction: column; gap: var(--komo-gap); }
.komo-cal-card .komo-label { margin-bottom: 8px; }
.komo-cal-container { user-select: none; }
.komo-cal-nav { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.komo-cal-nav-btn { cursor: pointer; color: var(--komo-muted); font-size: 1rem; padding: 0 6px; transition: color 0.15s; line-height: 1; }
.komo-cal-nav-btn:hover { color: var(--komo-sakura); }
.komo-cal-month-label { font-size: 0.66rem; color: var(--komo-sub); letter-spacing: 0.04em; font-family: var(--komo-font-jp); }
.komo-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; margin-bottom: 2px; }
.komo-cal-dh { text-align: center; font-size: 0.57rem; color: var(--komo-muted); padding: 2px 0; font-family: var(--komo-font-jp); }
.komo-cal-grid .komo-cal-dh:first-child,
.komo-cal-grid .komo-cal-cell:nth-child(7n+1) { color: var(--komo-red); }
.komo-cal-grid .komo-cal-dh:last-child,
.komo-cal-grid .komo-cal-cell:nth-child(7n) { color: var(--komo-lavender); }
.komo-cal-cell {
  text-align: center;
  font-size: 0.63rem;
  color: var(--komo-sub);
  padding: 4px 2px;
  border-radius: 2px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.12s;
  line-height: 1;
  position: relative;
  min-height: 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
}
.komo-cal-cell:hover { border-color: var(--komo-border-hover); color: var(--komo-text); }
.komo-cal-cell.empty { cursor: default; pointer-events: none; }
.komo-cal-cell.today {
  background: rgba(245, 194, 231, 0.12);
  border-color: rgba(245, 194, 231, 0.35);
  color: var(--komo-sakura);
  font-weight: 600;
}
.komo-cal-day-num { margin-bottom: 2px; }
.komo-cal-dots { display: flex; gap: 2px; justify-content: center; flex-wrap: wrap; max-width: 24px; }
.komo-cal-dot { width: 4px; height: 4px; border-radius: 50%; background: var(--komo-sakura); flex-shrink: 0; }

.komo-cal-popup {
  position: fixed;
  z-index: 9999;
  background: var(--komo-surface);
  border: 1px solid var(--komo-border-hover);
  border-radius: var(--komo-radius);
  box-shadow: var(--komo-shadow);
  min-width: 180px;
  max-width: 240px;
  animation: komo-fade-in 0.15s ease;
}
.komo-cal-popup-header {
  padding: 10px 12px;
  font-size: 0.7rem;
  color: var(--komo-sakura);
  border-bottom: 1px solid var(--komo-border);
  font-weight: 600;
  letter-spacing: 0.06em;
}
.komo-cal-popup-list { max-height: 150px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--komo-faint) transparent; }
.komo-cal-popup-list::-webkit-scrollbar { width: 3px; }
.komo-cal-popup-list::-webkit-scrollbar-thumb { background: var(--komo-faint); border-radius: 2px; }
.komo-cal-popup-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  font-size: 0.72rem;
  color: var(--komo-sub);
  cursor: pointer;
  border-bottom: 1px solid var(--komo-border);
  transition: all 0.1s;
}
.komo-cal-popup-item:last-child { border-bottom: none; }
.komo-cal-popup-item:hover { background: var(--komo-overlay); color: var(--komo-text); }
.komo-cal-popup-dot { width: 4px; height: 4px; border-radius: 50%; background: var(--komo-sakura); flex-shrink: 0; }
.komo-cal-popup-name { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ── POMODORO ── */
.komo-pomodoro-card { flex: 1; height: 100%; }
.komo-pomodoro { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 10px 0; }
.komo-pomo-timer {
  font-size: 2.8rem;
  font-weight: 700;
  color: var(--komo-text);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.05em;
  line-height: 1;
}
.komo-pomo-progress { width: 100%; height: 4px; background: var(--komo-faint); border-radius: 2px; overflow: hidden; }
.komo-pomo-progress-fill { height: 100%; border-radius: 2px; transition: width 1s linear; }
.komo-pomo-status { font-size: 0.7rem; color: var(--komo-muted); text-transform: uppercase; letter-spacing: 0.08em; }
.komo-pomo-controls { display: flex; gap: 10px; margin-top: 4px; }
.komo-pomo-btn {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  background: var(--komo-overlay);
  color: var(--komo-sub);
  cursor: pointer;
  font-size: 1rem;
  transition: all 0.15s;
}
.komo-pomo-btn:hover { border-color: var(--komo-border-hover); color: var(--komo-text); background: var(--komo-raised); }
.komo-pomo-btn-primary { background: rgba(245, 194, 231, 0.1); border-color: var(--komo-border-sakura); color: var(--komo-sakura); }
.komo-pomo-btn-primary:hover { background: rgba(245, 194, 231, 0.2); border-color: var(--komo-sakura); }
.komo-pomo-count { font-size: 0.65rem; color: var(--komo-muted); margin-top: 4px; }

/* ── BOTTOM — HABITS ── */
.komo-bottom-row { display: grid; grid-template-columns: 1fr 300px; gap: var(--komo-gap); }
.komo-habit-hdr { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.komo-habit-hdr .komo-label { margin-bottom: 0; }
.komo-add-habit-btn {
  font-size: 0.6rem;
  color: var(--komo-muted);
  cursor: pointer;
  padding: 3px 8px;
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  transition: all 0.15s;
}
.komo-add-habit-btn:hover { color: var(--komo-sakura); border-color: var(--komo-border-sakura); }
.komo-habit-card { container-type: inline-size; container-name: komohabit; }
.komo-habit-grid { display: flex; flex-direction: column; gap: 2px; }
.komo-habit-grid-two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; align-items: start; }
.komo-habit-col { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
/* column widths are fluid: the name takes the flexible space, the 7 day cells share the rest */
.komo-week-hdr, .komo-habit-row {
  display: grid;
  grid-template-columns: minmax(64px, 1.6fr) repeat(7, minmax(0, 1fr)) 36px;
  align-items: center;
  gap: 4px;
}
.komo-week-hdr { padding: 0 4px 6px; border-bottom: 1px solid var(--komo-border); margin-bottom: 4px; }
.komo-week-hdr-day, .komo-week-hdr-pct { font-size: 0.58rem; color: var(--komo-muted); text-align: center; font-family: var(--komo-font-jp); }
.komo-d-short { display: none; }
.komo-habit-row { padding: 3px 4px; border-radius: var(--komo-radius); transition: background 0.12s; }
.komo-habit-row:hover { background: var(--komo-overlay); }
.komo-habit-name {
  font-size: 0.73rem;
  color: var(--komo-sub);
  cursor: default;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--komo-font-jp);
  min-width: 0;
}
.komo-dot {
  width: min(22px, 100%);
  aspect-ratio: 1 / 1;
  justify-self: center;
  border: 1px solid var(--komo-border);
  border-radius: 2px;
  cursor: pointer;
  transition: background 0.12s ease, border-color 0.12s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  box-sizing: border-box;
}
.komo-dot:hover { border-color: var(--komo-sakura); background: rgba(245, 194, 231, 0.06); }
.komo-dot.on { background: var(--komo-sakura); border-color: var(--komo-sakura); box-shadow: 0 0 8px rgba(245, 194, 231, 0.3); }
.komo-dot.on::after { content: '·'; color: rgba(13, 14, 20, 0.8); font-size: 0.9rem; line-height: 1; }
.komo-habit-pct { font-size: 0.63rem; color: var(--komo-muted); text-align: right; font-variant-numeric: tabular-nums; }
/* two-column mode (more than 4 habits) */
.komo-habit-grid-two .komo-week-hdr, .komo-habit-grid-two .komo-habit-row { gap: 2px; grid-template-columns: minmax(56px, 1.4fr) repeat(7, minmax(0, 1fr)) 30px; }
.komo-habit-grid-two .komo-habit-name { font-size: 0.65rem; }
.komo-habit-grid-two .komo-habit-pct { font-size: 0.58rem; }
.komo-habit-grid-two .komo-week-hdr-day { font-size: 0.52rem; }
.komo-habit-grid-two .komo-d-full { display: none; }
.komo-habit-grid-two .komo-d-short { display: inline; }
@container komohabit (max-width: 520px) { .komo-habit-grid-two { grid-template-columns: 1fr; } }
@container komohabit (max-width: 400px) {
  .komo-d-full { display: none; }
  .komo-d-short { display: inline; }
  .komo-habit-name { font-size: 0.7rem; }
}

.komo-bio-row { display: flex; align-items: center; gap: 10px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--komo-border); }
.komo-bio-lbl { font-size: 0.62rem; color: var(--komo-muted); min-width: 100px; letter-spacing: 0.06em; }
.komo-bio-bar-wrap { flex: 1; height: 3px; background: var(--komo-faint); border-radius: 2px; overflow: hidden; }
.komo-bio-bar {
  height: 100%;
  background: linear-gradient(to right, var(--komo-sakura), var(--komo-lavender));
  border-radius: 2px;
  transition: width 0.5s ease;
  box-shadow: 0 0 8px rgba(245, 194, 231, 0.4);
}
.komo-bio-pct { font-size: 0.65rem; color: var(--komo-sakura); font-variant-numeric: tabular-nums; min-width: 32px; text-align: right; }

/* ── MODAL ── */
.komo-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.6);
  backdrop-filter: blur(4px);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
}
.komo-modal {
  background: var(--komo-surface);
  border: 1px solid var(--komo-border-hover);
  border-radius: 4px;
  padding: 20px;
  min-width: min(320px, 92vw);
  max-width: 420px;
  max-height: 88vh;
  overflow-y: auto;
  width: 90%;
  box-shadow: var(--komo-shadow);
}
.komo-modal-title { font-size: 0.7rem; color: var(--komo-sakura); letter-spacing: 0.1em; margin-bottom: 14px; opacity: 0.85; }
.komo-modal-title::before { content: '// '; color: var(--komo-muted); }
.komo-modal-search {
  width: 100%;
  background: var(--komo-overlay);
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  color: var(--komo-text);
  font-family: var(--komo-font);
  font-size: 0.8rem;
  padding: 8px 12px;
  outline: none;
  margin-bottom: 0;
  box-sizing: border-box;
  caret-color: var(--komo-sakura);
  transition: border-color 0.15s;
}
.komo-modal-search:focus { border-color: var(--komo-border-sakura); }
.komo-modal-list {
  max-height: 260px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--komo-faint) transparent;
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
}
.komo-modal-item {
  padding: 8px 12px;
  font-size: 0.75rem;
  color: var(--komo-sub);
  cursor: pointer;
  border-bottom: 1px solid var(--komo-border);
  transition: all 0.1s;
  font-family: var(--komo-font);
}
.komo-modal-item:last-child { border-bottom: none; }
.komo-modal-item:hover { background: var(--komo-overlay); color: var(--komo-text); }
.komo-modal-item.active { color: var(--komo-teal); background: rgba(137, 220, 235, 0.05); }
.komo-modal-btns { display: flex; gap: 8px; margin-top: 16px; }
.komo-modal-btn {
  flex: 1;
  padding: 5px 12px;
  font-size: 0.7rem;
  font-family: var(--komo-font);
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  cursor: pointer;
  transition: all 0.15s;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.komo-btn-cancel { background: transparent; color: var(--komo-muted); }
.komo-btn-cancel:hover { border-color: var(--komo-border-hover); color: var(--komo-text); }
.komo-btn-save { background: rgba(245, 194, 231, 0.1); border-color: var(--komo-border-sakura); color: var(--komo-sakura); }
.komo-btn-save:hover { background: rgba(245, 194, 231, 0.2); border-color: var(--komo-sakura); }
.komo-btn-delete { background: rgba(243, 139, 168, 0.1); border-color: rgba(243, 139, 168, 0.3); color: var(--komo-red); }
.komo-btn-delete:hover { background: rgba(243, 139, 168, 0.2); border-color: var(--komo-red); }

.komo-confirm-modal { text-align: center; padding: 28px 24px; }
.komo-confirm-content { display: flex; flex-direction: column; align-items: center; gap: 12px; margin-bottom: 20px; }
.komo-confirm-icon { font-size: 2.2rem; line-height: 1; opacity: 0.9; }
.komo-confirm-title { font-size: 0.75rem; color: var(--komo-sakura); letter-spacing: 0.1em; text-transform: lowercase; }
.komo-confirm-title::before { content: '// '; color: var(--komo-muted); }
.komo-confirm-message { font-size: 0.85rem; color: var(--komo-text); line-height: 1.5; }

/* ── CONTEXT MENU ── */
.komo-ctx-menu {
  position: fixed;
  z-index: 9999;
  background: var(--komo-surface);
  border: 1px solid var(--komo-border-hover);
  border-radius: var(--komo-radius);
  box-shadow: var(--komo-shadow);
  min-width: 120px;
  overflow: hidden;
}
.komo-ctx-item { padding: 8px 14px; font-size: 0.72rem; color: var(--komo-sub); cursor: pointer; font-family: var(--komo-font); letter-spacing: 0.04em; transition: background 0.1s; }
.komo-ctx-item:hover { background: var(--komo-overlay); color: var(--komo-text); }
.komo-ctx-del:hover { color: var(--komo-red) !important; }

/* ── MUSIC PLACEHOLDER ── */
.komo-music-ph { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 16px; }
.komo-music-ph-icon { font-size: 2.8rem; line-height: 1; opacity: 0.55; filter: grayscale(0.3); }
.komo-music-ph-hint { font-size: 0.7rem; color: var(--komo-muted); letter-spacing: 0.06em; filter: blur(3px); user-select: none; transition: filter 0.3s; }
.komo-music-ph:hover .komo-music-ph-hint { filter: blur(0); }

/* ── LOCAL MUSIC PLAYER ── */
.komo-local-player { display: flex; flex-direction: column; gap: 10px; flex: 1; padding: 4px 10px; justify-content: center; }
.komo-local-info { display: flex; align-items: center; justify-content: center; gap: 10px; text-align: center; }
.komo-local-icon { font-size: 1.6rem; color: var(--komo-sakura); opacity: 0.7; flex-shrink: 0; line-height: 1; }
.komo-local-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.komo-local-name { font-size: 0.78rem; font-weight: 500; color: var(--komo-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.komo-local-time { font-size: 0.6rem; color: var(--komo-muted); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
.komo-local-progress { width: 100%; height: 3px; background: var(--komo-faint); border-radius: 2px; overflow: hidden; cursor: pointer; flex-shrink: 0; }
.komo-local-progress:hover { height: 5px; margin: -1px 0; }
.komo-local-progress-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(to right, var(--komo-sakura), var(--komo-lavender));
  border-radius: 2px;
  transition: width 0.25s linear;
}
.komo-local-controls { display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; position: relative; }
.komo-local-counter { position: absolute; right: 0; bottom: -16px; font-size: 0.6rem; color: var(--komo-muted); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
.komo-local-ctrl {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--komo-border);
  border-radius: var(--komo-radius);
  background: var(--komo-overlay);
  color: var(--komo-sub);
  cursor: pointer;
  font-size: 0.85rem;
  transition: all 0.15s;
  flex-shrink: 0;
}
.komo-local-ctrl:hover { border-color: var(--komo-border-hover); color: var(--komo-text); background: var(--komo-raised); }
.komo-local-ctrl-main {
  width: 40px;
  height: 40px;
  font-size: 1rem;
  background: rgba(245, 194, 231, 0.1);
  border-color: var(--komo-border-sakura);
  color: var(--komo-sakura);
}
.komo-local-ctrl-main:hover { background: rgba(245, 194, 231, 0.2); border-color: var(--komo-sakura); color: var(--komo-sakura); }
.komo-local-spacer { flex: 1; }
.komo-local-empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 20px; }
.komo-local-empty-icon { font-size: 2rem; opacity: 0.4; line-height: 1; }
.komo-local-empty-text { font-size: 0.7rem; color: var(--komo-muted); letter-spacing: 0.04em; text-align: center; }

/* ── ANIMATIONS ── */
@keyframes komo-fade-in {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: translateY(0); }
}
.komo-header-block { animation: komo-fade-in 0.35s ease; }
.komo-grid-block   { animation: komo-fade-in 0.4s ease 0.05s both; }
.komo-bottom-block { animation: komo-fade-in 0.45s ease 0.1s both; }

/* ── LAYOUT ADAPTS TO THE WIDTH OF THE NOTE ITSELF (container queries), not just the screen ── */
.komo-header-block, .komo-grid-block, .komo-bottom-block { container-type: inline-size; container-name: komo; }
.komo-header > *, .komo-grid > *, .komo-bottom-row > * { min-width: 0; }
.komo-music-card { position: relative; }
.komo-stats-row { flex-wrap: wrap; }
.komo-title, .komo-mantra { overflow-wrap: anywhere; }

@container komo (max-width: 900px) {
  .komo-header { grid-template-columns: 1fr 1fr; }
  .komo-clock-block { grid-column: 1 / -1; order: -1; }
  .komo-grid { grid-template-columns: minmax(200px, 240px) minmax(0, 1fr); }
  .komo-col-right { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); align-items: start; }
  .komo-bottom-row { grid-template-columns: 1fr; }
}
@container komo (max-width: 600px) {
  .komo-header { grid-template-columns: 1fr; justify-items: center; text-align: center; padding: 16px; gap: 12px; }
  .komo-brand, .komo-header-right, .komo-greeting { align-items: center; }
  .komo-stats-row { justify-content: center; }
  .komo-time { font-size: 2rem; }
  .komo-grid { grid-template-columns: 1fr; }
  .komo-col-left { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); align-items: start; }
  .komo-card { padding: 14px; }
  .komo-cards-container { max-height: none; gap: 10px; }
  .komo-cards-big { grid-template-columns: repeat(auto-fill, minmax(min(140px, 100%), 1fr)); }
  .komo-card-img-wrap-big { height: 80px; }
  .komo-modal-search { font-size: 16px; }
}
@container komo (max-width: 380px) {
  .komo-time { font-size: 1.7rem; }
  .komo-col-left { grid-template-columns: 1fr; }
  .komo-act-grid { grid-template-columns: 1fr 1fr; }
  .komo-cal-cell { padding: 3px 0; }
}
/* fallback for webviews without container queries: use the screen width instead */
@supports not (container-type: inline-size) {
  @media (max-width: 900px) {
  .komo-header { grid-template-columns: 1fr 1fr; }
  .komo-clock-block { grid-column: 1 / -1; order: -1; }
  .komo-grid { grid-template-columns: minmax(200px, 240px) minmax(0, 1fr); }
  .komo-col-right { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); align-items: start; }
  .komo-bottom-row { grid-template-columns: 1fr; }
  }
  @media (max-width: 600px) {
  .komo-header { grid-template-columns: 1fr; justify-items: center; text-align: center; padding: 16px; gap: 12px; }
  .komo-brand, .komo-header-right, .komo-greeting { align-items: center; }
  .komo-stats-row { justify-content: center; }
  .komo-time { font-size: 2rem; }
  .komo-grid { grid-template-columns: 1fr; }
  .komo-col-left { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); align-items: start; }
  .komo-card { padding: 14px; }
  .komo-cards-container { max-height: none; gap: 10px; }
  .komo-cards-big { grid-template-columns: repeat(auto-fill, minmax(min(140px, 100%), 1fr)); }
  .komo-card-img-wrap-big { height: 80px; }
  .komo-modal-search { font-size: 16px; }
  }
  @media (max-width: 380px) {
  .komo-time { font-size: 1.7rem; }
  .komo-col-left { grid-template-columns: 1fr; }
  .komo-act-grid { grid-template-columns: 1fr 1fr; }
  .komo-cal-cell { padding: 3px 0; }
  }
}

/* ── YOUTUBE PLAYER: controls above a static video banner; the real player runs hidden behind it ── */
.komo-music-card.komo-music-yt { height: auto !important; min-height: 0 !important; max-height: none !important; }
.komo-music-yt .komo-music-player { flex: 0 0 auto !important; overflow: visible !important; gap: 8px !important; }
.komo-yt-controls { display: flex; align-items: center; justify-content: center; gap: 6px; position: relative; flex-shrink: 0; }
.komo-yt-count { position: absolute; right: 0; top: 50%; transform: translateY(-50%); font-size: 0.6rem; color: var(--komo-muted); font-variant-numeric: tabular-nums; letter-spacing: 0.04em; }
.komo-yt-banner { position: relative; width: 100%; aspect-ratio: 16 / 9; max-height: 380px; border-radius: 4px; overflow: hidden; background: var(--komo-overlay); flex-shrink: 0; }
.komo-yt-engine { position: fixed; right: 0; bottom: 0; width: 220px; height: 220px; opacity: 0; pointer-events: none; z-index: -1; overflow: hidden; }
.komo-yt-engine iframe { width: 100%; height: 100%; border: 0; display: block; }
.komo-yt-bg { position: absolute; inset: 0; z-index: 1; background-size: cover; background-position: center; background-repeat: no-repeat; }
.komo-yt-bg::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, rgba(13, 14, 20, 0.88), rgba(13, 14, 20, 0) 60%); }
.komo-yt-caption { position: absolute; left: 10px; right: 10px; bottom: 8px; z-index: 2; display: flex; justify-content: space-between; align-items: baseline; gap: 8px; pointer-events: none; }
.komo-yt-title { font-size: 0.75rem; font-weight: 500; color: var(--komo-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.komo-yt-time { font-size: 0.6rem; color: var(--komo-sub); font-variant-numeric: tabular-nums; flex-shrink: 0; }
.komo-yt-hint { font-size: 0.6rem; color: var(--komo-muted); line-height: 1.4; }
textarea.komo-modal-search { font-family: var(--komo-font); resize: vertical; min-height: 90px; }
@container komo (min-width: 901px) {
  .komo-bottom-row:has(.komo-music-yt) { grid-template-columns: minmax(0, 1fr) minmax(300px, 420px); }
}

/* ── NOTE PICKER (type-ahead) ── */
.komo-picker { position: relative; }
.komo-picker .komo-picker-input { padding-left: 30px; padding-right: 30px; }
.komo-picker-icon { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--komo-muted); font-size: 0.85rem; line-height: 1; pointer-events: none; transition: color 0.15s; }
.komo-picker:focus-within .komo-picker-icon { color: var(--komo-sakura); }
.komo-picker-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; display: none; align-items: center; justify-content: center; color: var(--komo-muted); font-size: 0.65rem; cursor: pointer; border-radius: 2px; transition: all 0.12s; }
.komo-picker-clear:hover { color: var(--komo-red); background: rgba(243, 139, 168, 0.1); }
.komo-picker-list {
  position: fixed;
  z-index: 10000;
  background: var(--komo-surface);
  border: 1px solid var(--komo-border-hover);
  border-radius: var(--komo-radius);
  box-shadow: var(--komo-shadow);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--komo-faint) transparent;
  font-family: var(--komo-font);
  animation: komo-fade-in 0.12s ease;
}
.komo-picker-list::-webkit-scrollbar { width: 4px; }
.komo-picker-list::-webkit-scrollbar-thumb { background: var(--komo-faint); border-radius: 2px; }
.komo-picker-head { position: sticky; top: 0; z-index: 1; padding: 7px 12px; background: var(--komo-surface); border-bottom: 1px solid var(--komo-border); font-size: 0.55rem; letter-spacing: 0.18em; text-transform: uppercase; color: var(--komo-sakura); opacity: 0.85; }
.komo-picker-head::before { content: '// '; color: var(--komo-muted); }
.komo-picker-item { display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; cursor: pointer; border-bottom: 1px solid var(--komo-border); border-left: 2px solid transparent; transition: background 0.1s; }
.komo-picker-item:last-child { border-bottom: none; }
.komo-picker-item.active { background: rgba(245, 194, 231, 0.07); border-left-color: var(--komo-sakura); }
.komo-picker-name { font-size: 0.76rem; color: var(--komo-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.komo-picker-item.active .komo-picker-name { color: var(--komo-sakura); }
.komo-picker-item.selected .komo-picker-name::after { content: '  ✓'; color: var(--komo-green); }
.komo-picker-path { font-size: 0.58rem; color: var(--komo-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.komo-picker-name mark, .komo-picker-path mark { background: transparent; color: var(--komo-teal); font-weight: 600; }
.komo-picker-empty { padding: 16px 12px; font-size: 0.7rem; color: var(--komo-muted); text-align: center; }
.komo-yt-refresh { align-self: flex-start; font-size: 0.6rem; color: var(--komo-muted); cursor: pointer; padding: 4px 10px; border: 1px solid var(--komo-border); border-radius: var(--komo-radius); background: var(--komo-overlay); transition: all 0.15s; }
.komo-yt-refresh:hover { color: var(--komo-sakura); border-color: var(--komo-border-sakura); background: rgba(245, 194, 231, 0.08); }
@media (hover: none) {
  .komo-picker-item { padding: 12px 14px; }
  .komo-yt-refresh { padding: 8px 14px; font-size: 0.7rem; }
}

/* ── SWITCH (settings toggles) ── */
.komo-form-row .komo-switch { display: flex; align-items: center; gap: 10px; cursor: pointer; text-transform: none; letter-spacing: 0.02em; font-size: 0.75rem; color: var(--komo-sub); position: relative; }
.komo-switch input { position: absolute; opacity: 0; width: 0; height: 0; pointer-events: none; }
.komo-switch-track { position: relative; width: 34px; height: 18px; border-radius: 9px; background: var(--komo-faint); border: 1px solid var(--komo-border); transition: all 0.15s; flex-shrink: 0; }
.komo-switch-track::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--komo-muted); transition: all 0.15s; }
.komo-switch input:checked + .komo-switch-track { background: rgba(245, 194, 231, 0.16); border-color: var(--komo-sakura); }
.komo-switch input:checked + .komo-switch-track::after { left: 18px; background: var(--komo-sakura); box-shadow: 0 0 8px rgba(245, 194, 231, 0.5); }
.komo-switch input:focus-visible + .komo-switch-track { outline: 1px solid var(--komo-border-sakura); outline-offset: 2px; }
.komo-switch:hover .komo-switch-text { color: var(--komo-text); }

/* ── CARD: emoji as a small badge when a banner is shown ── */
.komo-card-img-wrap-big { position: relative; }
.komo-card-emoji-badge { position: absolute; left: 50%; bottom: 6px; transform: translateX(-50%); min-width: 28px; height: 28px; padding: 0 6px; display: flex; align-items: center; justify-content: center; font-size: 1rem; line-height: 1; background: rgba(13, 14, 20, 0.55); border: 1px solid var(--komo-border); border-radius: 14px; backdrop-filter: blur(4px); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); pointer-events: none; }

/* ── TOUCH DEVICES (no hover) ── */
@media (hover: none) {
  .komo-card-actions { opacity: 1; }
  .komo-card-action { width: 30px; height: 30px; font-size: 0.85rem; }
  .komo-music-ph-hint { filter: none; }
  .komo-act-btn:hover { transform: none; }
  .komo-habit-name { cursor: pointer; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
  .komo-dot, .komo-act-btn, .komo-cal-cell, .komo-pomo-btn, .komo-local-ctrl,
  .komo-add-card-btn, .komo-add-habit-btn, .komo-playlist-btn, .komo-cal-nav-btn { touch-action: manipulation; }
  .komo-add-card-btn, .komo-add-habit-btn { padding: 8px 14px; font-size: 0.7rem; }
  .komo-cal-nav-btn { padding: 4px 14px; font-size: 1.3rem; }
  .komo-cal-cell { min-height: 38px; }
  .komo-act-btn { padding: 14px 4px; }
  .komo-local-progress, .komo-local-progress:hover { height: 8px; margin: 0; }
  .komo-ctx-item { padding: 13px 20px; font-size: 0.85rem; }
  .komo-cal-popup-item { padding: 12px 14px; }
  .komo-modal-btn { padding: 11px 12px; }
  .komo-modal-search { font-size: 16px; }
}
`;
let komoStyle = document.getElementById(KOMO_STYLE_ID);
if (!komoStyle) {
    komoStyle = document.createElement('style');
    komoStyle.id = KOMO_STYLE_ID;
    document.head.appendChild(komoStyle);
}
if (komoStyle.textContent !== komoCss) komoStyle.textContent = komoCss;   // only touched when the CSS changed

// ── WIDE LAYOUT + HIDDEN PROPERTIES (applied to this note only, from JS) ──
function komoApplyLayout() {
    const sizer = dv.container.closest('.markdown-preview-sizer, .cm-sizer');
    if (sizer) {
        sizer.style.setProperty('max-width', '1460px', 'important');
        sizer.style.setProperty('width', '100%', 'important');
    }
}
komoApplyLayout();
setTimeout(komoApplyLayout, 150);
setTimeout(komoApplyLayout, 800);

// ── EMBEDDED STORAGE ─────────────────────────
// All dashboard data is kept in a hidden comment at the end of this note
// (same technique as the Kanban). No localStorage, no external files.
const KOMO_START = "<!-- KOMOREBI" + "_DATA_START";
const KOMO_END   = "KOMOREBI_DATA" + "_END -->";

// dv.current() can be briefly empty right after a save (index updating) → that used to leave a blank dashboard
const komoPath = dv.currentFilePath || dv.current()?.file?.path || app.workspace.getActiveFile()?.path;
if (!komoPath) {
    dv.container.createDiv({ text: '⚠ Komorebi: could not find this note, reopen it' });
    return;
}

window.__komoStore = window.__komoStore || {};
if (!window.__komoStore[komoPath]) {
    window.__komoStore[komoPath] = {
        data: {}, loaded: false, loading: null,
        lastSaved: "", saving: false, pending: false, timer: null
    };
}
const mem = window.__komoStore[komoPath];

function komoParse(content) {
    const s = content.lastIndexOf(KOMO_START);
    const e = content.lastIndexOf(KOMO_END);
    if (s === -1 || e === -1 || e <= s) return null;
    try {
        const parsed = JSON.parse(content.slice(s + KOMO_START.length, e).trim());
        return parsed && typeof parsed.data === 'object' ? parsed.data : null;
    } catch { return null; }
}

function komoBlock(data) {
    // one key per line, so long lists (e.g. playlist tracks) stay on a single readable line
    const lines = Object.keys(data).map(k => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(data[k]));
    // "-->" would close the HTML comment early, so it is escaped inside the JSON
    const json = ('{\n  "version": 1,\n  "data": {\n' + lines.join(',\n') + '\n  }\n}').replace(/-->/g, '--\\u003e');
    return `${KOMO_START}\n${json}\n${KOMO_END}`;
}

function komoWrite(content, block) {
    const s = content.lastIndexOf(KOMO_START);
    const e = content.lastIndexOf(KOMO_END);
    if (s !== -1 && e !== -1 && e > s) {
        const before = content.slice(0, s).trimEnd();
        const after  = content.slice(e + KOMO_END.length).replace(/^\s+/, '');
        return `${before}\n\n${block}\n${after ? '\n' + after : ''}`;
    }
    return `${content.trimEnd()}\n\n${block}\n`;
}

async function komoInit() {
    if (mem.loaded) return;
    if (!mem.loading) {
        mem.loading = (async () => {
            const file = app.vault.getAbstractFileByPath(komoPath);
            if (file) {
                const data = komoParse(await app.vault.read(file));
                if (data) mem.data = data;
            }
            mem.lastSaved = JSON.stringify(mem.data);
            mem.loaded = true;
        })();
    }
    await mem.loading;
}

async function komoPersist() {
    if (!mem.loaded) return;
    if (mem.saving) { mem.pending = true; return; }
    const ser = JSON.stringify(mem.data);
    if (ser === mem.lastSaved) return;
    const file = app.vault.getAbstractFileByPath(komoPath);
    if (!file) return;

    mem.saving = true;
    try {
        const block = komoBlock(JSON.parse(ser));
        await app.vault.process(file, (content) => komoWrite(content, block));
        mem.lastSaved = ser;
    } catch (err) {
        console.error('Komorebi: save failed', err);
    } finally {
        mem.saving = false;
        if (mem.pending) { mem.pending = false; komoSchedule(); }
    }
}

function komoSchedule() {
    clearTimeout(mem.timer);
    mem.timer = setTimeout(komoPersist, 700);
}
mem.persist = komoPersist;


// Drop-in replacement for localStorage (same getItem / setItem / removeItem)
const store = {
    getItem:    (k)    => Object.prototype.hasOwnProperty.call(mem.data, k) ? mem.data[k] : null,
    setItem:    (k, v) => { mem.data[k] = String(v); komoSchedule(); },
    removeItem: (k)    => { delete mem.data[k]; komoSchedule(); },
    // arrays / objects are kept as real JSON in the block (not as an escaped string)
    getJSON:    (k)    => Object.prototype.hasOwnProperty.call(mem.data, k) ? mem.data[k] : null,
    setJSON:    (k, v) => { mem.data[k] = v; komoSchedule(); },
    keys:       ()     => Object.keys(mem.data)
};

// One interval per widget: a re-render replaces the old one instead of stacking
window.__komoTimers = window.__komoTimers || {};
function komoInterval(key, fn, ms) {
    const id = komoPath + '::' + key;
    clearInterval(window.__komoTimers[id]);
    window.__komoTimers[id] = setInterval(fn, ms);
}

// Flush pending changes when leaving the note / closing Obsidian
if (!window.__komoHooksBound2) {
    window.__komoHooksBound2 = true;
    const flush = () => Object.values(window.__komoStore).forEach(m => {
        clearTimeout(m.timer);
        if (m.persist) m.persist();
    });
    app.workspace.on('active-leaf-change', flush);
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}


// ── RENDER CACHE ─────────────────────────────
// Dataview re-runs every block whenever *anything* in the vault changes. Instead of
// rebuilding the whole dashboard each time, the finished DOM is kept and simply
// re-attached. The music keeps playing, timers keep running, and it costs ~nothing.
// It is rebuilt automatically when the code of this note changes.
window.__komoDom = window.__komoDom || {};
window.__komoSeq = window.__komoSeq || {};      // run counter per block: only the newest run may draw

function komoSig(content) {
    const s = content.lastIndexOf(KOMO_START);
    const code = (s === -1 ? content : content.slice(0, s)).trimEnd();
    let h = 0;
    for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0;
    return code.length + ':' + h;
}

async function komoReuse(key) {
    const k = komoPath + '::' + key;
    const seq = window.__komoSeq[k] = (window.__komoSeq[k] || 0) + 1;
    const hit = window.__komoDom[k];
    if (hit) {                                   // show the finished dashboard immediately (no empty flash)
        hit.el.style.animation = 'none';
        dv.container.replaceChildren(hit.el);
    }
    let sig = '';
    try {
        const file = app.vault.getAbstractFileByPath(komoPath);
        if (file) sig = komoSig(await app.vault.cachedRead(file));
    } catch (e) { console.error('Komorebi: could not read note', e); }
    mem.sig = sig;
    // Dataview can start a second run while this one is still waiting. Only the newest run
    // may draw, otherwise both would build and the block would appear twice.
    if (seq !== window.__komoSeq[k]) return { stale: true };
    if (hit && hit.sig === sig) return hit;
    dv.container.replaceChildren();              // never build on top of an old copy
    return null;
}

function komoCache(key, el, extra) {
    window.__komoDom[komoPath + '::' + key] = Object.assign({ el, sig: mem.sig }, extra);
}

// Never leave an empty dashboard: show what went wrong, with a retry button
function komoFail(err) {
    window.__komoDom = {};                       // don't keep a half-built cache
    dv.container.replaceChildren();
    const box = dv.container.createDiv({ cls: 'komo-card' });
    box.style.cssText = 'padding:14px;color:var(--komo-red);font-family:var(--komo-font);font-size:0.75rem;';
    box.createDiv({ text: '⚠ Komorebi could not render: ' + (err && err.message ? err.message : err) });
    const btn = box.createEl('button', { text: 'retry' });
    btn.style.marginTop = '8px';
    btn.addEventListener('click', () => { window.__komoDom = {}; app.workspace.trigger('dataview:refresh-views'); });
}

try {
await komoInit();
{
    const hit = await komoReuse('header');
    if (hit) { komoApplyLayout(); setTimeout(komoApplyLayout, 150); try { hit.refresh?.(); } catch (e) { console.error('Komorebi: refresh failed', e); } return; }
}

// Dashboard-Komorebi
// more dashboards → https://github.com/InlitX/Obsidian-Dashboard-Gallery

const wrap = dv.container.createDiv({ cls: 'komo-header-block' });
const hdr  = wrap.createDiv({ cls: 'komo-header' });

// ── BRAND (left) ─────────────────────────────
const brand = hdr.createDiv({ cls: 'komo-brand' });

const savedTitle  = store.getItem('komo-title')  || 'KOMOREBI';
const savedMantra = store.getItem('komo-mantra') || 'notes, thoughts & things that matter';

const titleEl = brand.createEl('div', {
    cls: 'komo-title',
    attr: { contenteditable: 'true', spellcheck: 'false', 'data-placeholder': 'KOMOREBI' }
});
titleEl.textContent = savedTitle;
titleEl.addEventListener('blur', () => {
    const v = titleEl.textContent.trim();
    if (v) store.setItem('komo-title', v);
});

const mantraEl = brand.createEl('div', {
    cls: 'komo-mantra',
    attr: { contenteditable: 'true', spellcheck: 'false' }
});
mantraEl.textContent = savedMantra;
mantraEl.addEventListener('blur', () => {
    const v = mantraEl.textContent.trim();
    if (v) store.setItem('komo-mantra', v);
});

// ── CLOCK (center) ────────────────────────────
const clk    = hdr.createDiv({ cls: 'komo-clock-block' });
const timeEl = clk.createDiv({ cls: 'komo-time' });
const dateEl = clk.createDiv({ cls: 'komo-date' });

let lastDateKey = '';
function tick() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    timeEl.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const key = now.toDateString();            // the date text only changes once a day
    if (key === lastDateKey) return;
    lastDateKey = key;
    const jpDate = now.toLocaleDateString('ja-JP', {
        year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
    });
    const enDate = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    dateEl.innerHTML = `<span>${jpDate}</span><span class="komo-sep"> · </span><span class="komo-date-en">${enDate}</span>`;
}
tick();
komoInterval('clock', () => {
    if (!timeEl.isConnected) return;           // nothing to update while the note isn't on screen
    tick();
    if (new Date().getSeconds() === 0) updateGreeting();
}, 1000);

// ── RIGHT — GREETING + STATS ──────────────────
const rightHdr = hdr.createDiv({ cls: 'komo-header-right' });

const GREETS = [
    { h: [0,5],  jp: 'late',    en: 'Still going?' },
    { h: [5,9],  jp: 'dawn',    en: 'New day, new flow.' },
    { h: [9,13], jp: 'morning', en: 'Peak focus. Engage.' },
    { h: [13,18],jp: 'noon',    en: 'Stay in the flow.' },
    { h: [18,21],jp: 'dusk',    en: 'Review your progress.' },
    { h: [21,24],jp: 'night',   en: 'Wind down. Reflect.' }
];
const gEl  = rightHdr.createDiv({ cls: 'komo-greeting' });
const gJp  = gEl.createEl('span', { cls: 'komo-greet-jp' });
const gEn  = gEl.createEl('span', { cls: 'komo-greet-en' });
function updateGreeting() {
    const H = new Date().getHours();
    const G = GREETS.find(g => H >= g.h[0] && H < g.h[1]) || GREETS[5];
    gJp.textContent = G.jp;
    gEn.textContent = G.en;
}
updateGreeting();

// Vault stats — recounted at most once a minute (scanning every task in the vault is the slow part)
const statsRow = rightHdr.createDiv({ cls: 'komo-stats-row' });
const pillNums = {};
['notes', 'open', 'done'].forEach(l => {
    const p = statsRow.createDiv({ cls: 'komo-pill' });
    pillNums[l] = p.createDiv({ cls: 'komo-pill-num', text: '…' });
    p.createDiv({ cls: 'komo-pill-lbl', text: l });
});
let statsAt = 0;
function refreshStats(force) {
    if (!force && Date.now() - statsAt < 60000) return;
    statsAt = Date.now();
    const pages = dv.pages();
    const tasks = pages.file.tasks;
    pillNums.notes.textContent = String(pages.length);
    pillNums.open.textContent  = String(tasks.where(t => !t.completed).length);
    pillNums.done.textContent  = String(tasks.where(t => t.completed).length);
}
(window.requestIdleCallback || setTimeout)(() => refreshStats(true));   // let the page appear first

// Thin sakura divider
wrap.createDiv({ cls: 'komo-divider' });

komoCache('header', wrap, { refresh: () => { updateGreeting(); refreshStats(false); } });
} catch (err) {
    console.error('Komorebi: render failed', err);
    komoFail(err);
}
```

```dataviewjs
// ── EMBEDDED STORAGE ─────────────────────────
// All dashboard data is kept in a hidden comment at the end of this note
// (same technique as the Kanban). No localStorage, no external files.
const KOMO_START = "<!-- KOMOREBI" + "_DATA_START";
const KOMO_END   = "KOMOREBI_DATA" + "_END -->";

// dv.current() can be briefly empty right after a save (index updating) → that used to leave a blank dashboard
const komoPath = dv.currentFilePath || dv.current()?.file?.path || app.workspace.getActiveFile()?.path;
if (!komoPath) {
    dv.container.createDiv({ text: '⚠ Komorebi: could not find this note, reopen it' });
    return;
}

window.__komoStore = window.__komoStore || {};
if (!window.__komoStore[komoPath]) {
    window.__komoStore[komoPath] = {
        data: {}, loaded: false, loading: null,
        lastSaved: "", saving: false, pending: false, timer: null
    };
}
const mem = window.__komoStore[komoPath];

function komoParse(content) {
    const s = content.lastIndexOf(KOMO_START);
    const e = content.lastIndexOf(KOMO_END);
    if (s === -1 || e === -1 || e <= s) return null;
    try {
        const parsed = JSON.parse(content.slice(s + KOMO_START.length, e).trim());
        return parsed && typeof parsed.data === 'object' ? parsed.data : null;
    } catch { return null; }
}

function komoBlock(data) {
    // one key per line, so long lists (e.g. playlist tracks) stay on a single readable line
    const lines = Object.keys(data).map(k => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(data[k]));
    // "-->" would close the HTML comment early, so it is escaped inside the JSON
    const json = ('{\n  "version": 1,\n  "data": {\n' + lines.join(',\n') + '\n  }\n}').replace(/-->/g, '--\\u003e');
    return `${KOMO_START}\n${json}\n${KOMO_END}`;
}

function komoWrite(content, block) {
    const s = content.lastIndexOf(KOMO_START);
    const e = content.lastIndexOf(KOMO_END);
    if (s !== -1 && e !== -1 && e > s) {
        const before = content.slice(0, s).trimEnd();
        const after  = content.slice(e + KOMO_END.length).replace(/^\s+/, '');
        return `${before}\n\n${block}\n${after ? '\n' + after : ''}`;
    }
    return `${content.trimEnd()}\n\n${block}\n`;
}

async function komoInit() {
    if (mem.loaded) return;
    if (!mem.loading) {
        mem.loading = (async () => {
            const file = app.vault.getAbstractFileByPath(komoPath);
            if (file) {
                const data = komoParse(await app.vault.read(file));
                if (data) mem.data = data;
            }
            mem.lastSaved = JSON.stringify(mem.data);
            mem.loaded = true;
        })();
    }
    await mem.loading;
}

async function komoPersist() {
    if (!mem.loaded) return;
    if (mem.saving) { mem.pending = true; return; }
    const ser = JSON.stringify(mem.data);
    if (ser === mem.lastSaved) return;
    const file = app.vault.getAbstractFileByPath(komoPath);
    if (!file) return;

    mem.saving = true;
    try {
        const block = komoBlock(JSON.parse(ser));
        await app.vault.process(file, (content) => komoWrite(content, block));
        mem.lastSaved = ser;
    } catch (err) {
        console.error('Komorebi: save failed', err);
    } finally {
        mem.saving = false;
        if (mem.pending) { mem.pending = false; komoSchedule(); }
    }
}

function komoSchedule() {
    clearTimeout(mem.timer);
    mem.timer = setTimeout(komoPersist, 700);
}
mem.persist = komoPersist;


// Drop-in replacement for localStorage (same getItem / setItem / removeItem)
const store = {
    getItem:    (k)    => Object.prototype.hasOwnProperty.call(mem.data, k) ? mem.data[k] : null,
    setItem:    (k, v) => { mem.data[k] = String(v); komoSchedule(); },
    removeItem: (k)    => { delete mem.data[k]; komoSchedule(); },
    // arrays / objects are kept as real JSON in the block (not as an escaped string)
    getJSON:    (k)    => Object.prototype.hasOwnProperty.call(mem.data, k) ? mem.data[k] : null,
    setJSON:    (k, v) => { mem.data[k] = v; komoSchedule(); },
    keys:       ()     => Object.keys(mem.data)
};

// One interval per widget: a re-render replaces the old one instead of stacking
window.__komoTimers = window.__komoTimers || {};
function komoInterval(key, fn, ms) {
    const id = komoPath + '::' + key;
    clearInterval(window.__komoTimers[id]);
    window.__komoTimers[id] = setInterval(fn, ms);
}

// Flush pending changes when leaving the note / closing Obsidian
if (!window.__komoHooksBound2) {
    window.__komoHooksBound2 = true;
    const flush = () => Object.values(window.__komoStore).forEach(m => {
        clearTimeout(m.timer);
        if (m.persist) m.persist();
    });
    app.workspace.on('active-leaf-change', flush);
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}


// ── RENDER CACHE ─────────────────────────────
// Dataview re-runs every block whenever *anything* in the vault changes. Instead of
// rebuilding the whole dashboard each time, the finished DOM is kept and simply
// re-attached. The music keeps playing, timers keep running, and it costs ~nothing.
// It is rebuilt automatically when the code of this note changes.
window.__komoDom = window.__komoDom || {};
window.__komoSeq = window.__komoSeq || {};      // run counter per block: only the newest run may draw

function komoSig(content) {
    const s = content.lastIndexOf(KOMO_START);
    const code = (s === -1 ? content : content.slice(0, s)).trimEnd();
    let h = 0;
    for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0;
    return code.length + ':' + h;
}

async function komoReuse(key) {
    const k = komoPath + '::' + key;
    const seq = window.__komoSeq[k] = (window.__komoSeq[k] || 0) + 1;
    const hit = window.__komoDom[k];
    if (hit) {                                   // show the finished dashboard immediately (no empty flash)
        hit.el.style.animation = 'none';
        dv.container.replaceChildren(hit.el);
    }
    let sig = '';
    try {
        const file = app.vault.getAbstractFileByPath(komoPath);
        if (file) sig = komoSig(await app.vault.cachedRead(file));
    } catch (e) { console.error('Komorebi: could not read note', e); }
    mem.sig = sig;
    // Dataview can start a second run while this one is still waiting. Only the newest run
    // may draw, otherwise both would build and the block would appear twice.
    if (seq !== window.__komoSeq[k]) return { stale: true };
    if (hit && hit.sig === sig) return hit;
    dv.container.replaceChildren();              // never build on top of an old copy
    return null;
}

function komoCache(key, el, extra) {
    window.__komoDom[komoPath + '::' + key] = Object.assign({ el, sig: mem.sig }, extra);
}

// Never leave an empty dashboard: show what went wrong, with a retry button
function komoFail(err) {
    window.__komoDom = {};                       // don't keep a half-built cache
    dv.container.replaceChildren();
    const box = dv.container.createDiv({ cls: 'komo-card' });
    box.style.cssText = 'padding:14px;color:var(--komo-red);font-family:var(--komo-font);font-size:0.75rem;';
    box.createDiv({ text: '⚠ Komorebi could not render: ' + (err && err.message ? err.message : err) });
    const btn = box.createEl('button', { text: 'retry' });
    btn.style.marginTop = '8px';
    btn.addEventListener('click', () => { window.__komoDom = {}; app.workspace.trigger('dataview:refresh-views'); });
}

try {
await komoInit();
{
    const hit = await komoReuse('grid');
    if (hit) { try { hit.refresh?.(); } catch (e) { console.error('Komorebi: refresh failed', e); } return; }
}

// Dashboard-Komorebi
// more dashboards → https://github.com/InlitX/Obsidian-Dashboard-Gallery

const wrap  = dv.container.createDiv({ cls: 'komo-grid-block' });
const grid  = wrap.createDiv({ cls: 'komo-grid' });

// ══════════════════════════════════════════════
//  LEFT COLUMN
// ══════════════════════════════════════════════
const colL = grid.createDiv({ cls: 'komo-col-left' });

// ── FOCUS CARD ───────────────────────────────
const focusCard = colL.createDiv({ cls: 'komo-card' });
focusCard.createDiv({ cls: 'komo-label', text: "today's goal" });

const focusEl = focusCard.createEl('div', {
    cls: 'komo-focus',
    attr: { contenteditable: 'true', spellcheck: 'false', placeholder: 'define your focus...' }
});
focusEl.textContent = store.getItem('komo-focus') || 'do the work. trust the process.';
focusEl.addEventListener('blur', () => {
    store.setItem('komo-focus', focusEl.textContent.trim());
});

// ── SYSTEM CARD ──────────────────────────────
const sysCard = colL.createDiv({ cls: 'komo-card komo-sys-card' });
sysCard.createDiv({ cls: 'komo-label', text: 'system' });

const ACTIONS = [
    { icon: 'calendar',    lbl: 'daily',   cmd: 'Islamic-times:create-islamic-note', em: '◰' },
    { icon: 'search',      lbl: 'search',  cmd: 'global-search:open',        em: '⌕' },
    { icon: 'share-2',     lbl: 'graph',   cmd: 'graph:open',                em: '☍' },
    { icon: 'file-plus',   lbl: 'new',     cmd: 'file-explorer:new-file',    em: '＋' },
    { icon: 'cycle',    lbl: 'reload',    cmd: 'app:reload',      em: '⟳' },
    { icon: 'terminal',    lbl: 'cmds',    cmd: 'command-palette:open',      em: '⌘' },
];

const actGrid = sysCard.createDiv({ cls: 'komo-act-grid' });
ACTIONS.forEach(a => {
    const btn = actGrid.createDiv({ cls: 'komo-act-btn' });
    const ico = btn.createDiv({ cls: 'komo-act-icon' });
    try { setIcon(ico, a.icon); } catch(e) { ico.textContent = a.em; }
    btn.createDiv({ cls: 'komo-act-lbl', text: a.lbl });
    btn.addEventListener('click', () => {
        try {
            app.commands.executeCommandById(a.cmd);
        } catch(e) {
            new Notice(`Failed to run: ${a.lbl}`);
        }
    });
});

// ══════════════════════════════════════════════
//  CENTER — RELATED CARDS (BIG)
// ══════════════════════════════════════════════
const colC    = grid.createDiv({ cls: 'komo-col-center' });
const cardsCard = colC.createDiv({ cls: 'komo-card komo-cards-card' });

// Header with add button
const cardsHdr = cardsCard.createDiv({ cls: 'komo-cards-hdr' });
cardsHdr.createDiv({ cls: 'komo-label', text: 'collection' });

const addCardBtn = cardsHdr.createDiv({ cls: 'komo-add-card-btn', text: '+ add' });
addCardBtn.addEventListener('click', showAddCardModal);

// Cards container
const cardsContainer = cardsCard.createDiv({ cls: 'komo-cards-container komo-cards-big' });

// Load cards from store
let cards = JSON.parse(store.getItem('komo-cards') || '[]');

// Get all available files for dropdown
function getAllFiles() {
    return app.vault.getMarkdownFiles()
        .map(f => ({ name: f.name, path: f.path }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

// ── NOTE PICKER: type-ahead instead of a giant list ──────────────────────
function noteIndex() {
    return app.vault.getMarkdownFiles().map(f => ({
        name: f.basename,
        path: f.path,
        value: f.path,
        folder: f.parent && f.parent.path && f.parent.path !== '/' ? f.parent.path : '',
        mtime: f.stat ? f.stat.mtime : 0
    }));
}
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function isSubseq(q, s) {
    let i = 0;
    for (const c of s) { if (c === q[i]) i++; if (i === q.length) return true; }
    return q.length === 0;
}
// No query → most recently edited notes. Query → starts-with > contains > in path > fuzzy
function rankNotes(all, query) {
    const q = query.trim().toLowerCase();
    if (!q) return all.slice().sort((a, b) => b.mtime - a.mtime).slice(0, 40);
    const terms = q.split(/\s+/);
    const out = [];
    all.forEach(n => {
        const name = n.name.toLowerCase(), path = n.path.toLowerCase();
        let score = 0;
        for (const t of terms) {
            if (name.startsWith(t)) score += 100;
            else if (name.includes(t)) score += 60;
            else if (path.includes(t)) score += 30;
            else if (isSubseq(t, name)) score += 10;
            else return;
        }
        out.push({ n, score: score - name.length * 0.01 });
    });
    out.sort((a, b) => b.score - a.score || b.n.mtime - a.n.mtime);
    return out.slice(0, 50).map(x => x.n);
}
function fillHighlighted(el, text, terms) {
    const parts = terms.length ? text.split(new RegExp('(' + terms.map(escRe).join('|') + ')', 'ig')) : [text];
    parts.forEach((p, i) => {
        if (!p) return;
        if (i % 2 === 1) el.createEl('mark', { text: p });
        else el.appendChild(document.createTextNode(p));
    });
}

// Typed a link or "workspaces: …"? Offer that instead of notes (null = normal note search)
function suggestLinks(query) {
    const q = query.trim();
    if (/^https?:\/\//i.test(q)) return [{ kind: 'url', name: q, folder: 'open this web page', value: q }];
    const m = q.match(/^workspaces?\s*:\s*(.*)$/i);
    if (!m) return null;
    const rest = m[1].trim(), low = rest.toLowerCase();
    const names = workspaceNames();
    const out = names.filter(n => !low || n.toLowerCase().includes(low))
        .map(n => ({ kind: 'ws', name: 'workspaces: ' + n, folder: 'activate workspace', value: 'workspaces: ' + n }));
    if (rest && !names.some(n => n.toLowerCase() === low)) {
        out.push({ kind: 'ws', name: 'workspaces: ' + rest, folder: names.length ? 'activate workspace (no match yet)' : 'activate workspace', value: 'workspaces: ' + rest });
    }
    return out;
}

// Returns { value } — a note path, a web address or "workspaces: name" ('' = no link) — so it can replace a <select>
function makeNotePicker(parent, initialPath) {
    let selected = initialPath || '';
    let typed = false, items = [], active = 0, list = null, all = [], guard = null;
    const nameOf = p => !p ? '' : (/^https?:\/\//i.test(p) || /^workspaces?\s*:/i.test(p)) ? p : p.split('/').pop().replace(/\.md$/i, '');

    const wrap = parent.createDiv({ cls: 'komo-picker' });
    wrap.createDiv({ cls: 'komo-picker-icon', text: '⌕' });
    const input = wrap.createEl('input', {
        cls: 'komo-modal-search komo-picker-input',
        attr: { type: 'text', placeholder: 'search a note · paste a link · workspaces: name', autocomplete: 'off', spellcheck: 'false' }
    });
    const clearBtn = wrap.createDiv({ cls: 'komo-picker-clear', text: '✕' });

    function refreshField() {
        input.value = nameOf(selected);
        clearBtn.style.display = selected ? 'flex' : 'none';
    }
    refreshField();

    // The list is a fixed-position element in <body>, so the modal can't clip it
    function position() {
        if (!list) return;
        const r = input.getBoundingClientRect();
        const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        const below = vh - r.bottom - 8, above = r.top - 8;
        const down = below >= 160 || below >= above;
        list.style.left = `${r.left}px`;
        list.style.width = `${r.width}px`;
        list.style.maxHeight = `${Math.max(100, Math.min(280, (down ? below : above) - 4))}px`;
        if (down) { list.style.top = `${r.bottom + 4}px`; list.style.bottom = ''; }
        else      { list.style.top = ''; list.style.bottom = `${window.innerHeight - r.top + 4}px`; }
    }

    function setActive(i, scroll) {
        const rows = list ? list.querySelectorAll('.komo-picker-item') : [];
        if (rows[active]) rows[active].classList.remove('active');
        active = i;
        if (rows[active]) {
            rows[active].classList.add('active');
            if (scroll) rows[active].scrollIntoView({ block: 'nearest' });
        }
    }

    function render() {
        if (!list) return;
        const q = typed ? input.value : '';
        items = suggestLinks(q) || rankNotes(all, q);
        if (active >= items.length) active = Math.max(0, items.length - 1);
        list.innerHTML = '';
        list.createDiv({
            cls: 'komo-picker-head',
            text: q.trim() ? `${items.length} match${items.length === 1 ? '' : 'es'}` : 'recent notes — or paste a link, or workspaces: name'
        });
        if (!items.length) { list.createDiv({ cls: 'komo-picker-empty', text: 'no notes found' }); return; }
        const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        items.forEach((n, i) => {
            const row = list.createDiv({ cls: 'komo-picker-item' + (i === active ? ' active' : '') + (n.value === selected ? ' selected' : '') });
            const tm = n.kind ? [] : terms;
            fillHighlighted(row.createDiv({ cls: 'komo-picker-name' }), n.name, tm);
            if (n.folder) fillHighlighted(row.createDiv({ cls: 'komo-picker-path' }), n.folder, tm);
            row.addEventListener('mouseenter', () => setActive(i, false));
            row.addEventListener('click', () => choose(n));
        });
    }

    function openList() {
        if (list) return;
        all = noteIndex();
        list = document.body.createDiv({ cls: 'komo-picker-list' });
        list.addEventListener('mousedown', e => e.preventDefault());      // keep the focus in the input
        active = 0;
        render();
        position();
        window.addEventListener('resize', position);
        window.addEventListener('scroll', position, true);
        if (window.visualViewport) window.visualViewport.addEventListener('resize', position);
        guard = setInterval(() => { if (!input.isConnected) closeList(); }, 400);   // modal closed while open
    }

    function closeList() {
        if (!list) return;
        list.remove();
        list = null;
        clearInterval(guard);
        window.removeEventListener('resize', position);
        window.removeEventListener('scroll', position, true);
        if (window.visualViewport) window.visualViewport.removeEventListener('resize', position);
    }

    function choose(n) {
        selected = n.value;
        typed = false;
        refreshField();
        closeList();
        input.blur();
    }

    input.addEventListener('focus', () => { typed = false; openList(); input.select(); });
    input.addEventListener('input', () => { typed = true; active = 0; openList(); render(); position(); });
    input.addEventListener('blur', () => {
        closeList();
        typed = false;
        const v = input.value.trim();
        if (!v) selected = '';                                              // emptied the field → no link
        else if (/^https?:\/\/\S+$/i.test(v)) selected = v;                  // a web address
        else { const w = v.match(/^workspaces?\s*:\s*(.+)$/i); if (w) selected = 'workspaces: ' + w[1].trim(); }
        refreshField();                                  // unfinished text goes back to the chosen note
    });
    input.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') {
            e.preventDefault(); openList();
            if (items.length) setActive((active + 1) % items.length, true);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault(); openList();
            if (items.length) setActive((active - 1 + items.length) % items.length, true);
        } else if (e.key === 'Enter') {
            if (list && items[active]) { e.preventDefault(); choose(items[active]); }
        } else if (e.key === 'Escape') {
            if (list) { e.preventDefault(); e.stopPropagation(); closeList(); }
        }
    });
    clearBtn.addEventListener('mousedown', e => e.preventDefault());
    clearBtn.addEventListener('click', () => {
        selected = '';
        typed = false;
        refreshField();
        if (document.activeElement === input) { render(); position(); }
        else input.focus();
    });

    return { get value() { return selected; }, destroy: closeList };
}


// ── AUTO BANNER (used when a card has no banner of its own) ──────────────
// 1) the card's own banner field   2) the linked note's `banner` property
// 3) the first image found inside the linked note   4) otherwise the emoji, as before
window.__komoBanners = window.__komoBanners || new Map();
const komoBanners = window.__komoBanners;
const KOMO_IMG_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

// Turns "[[img.png]]", "![[img.png|300]]", "![](path)", "folder/img.png" or "https://..." into a usable src
function bannerSrcFromRef(ref, fromPath) {
    if (ref === undefined || ref === null) return '';
    let r = String(ref).trim();
    let m;
    if ((m = r.match(/^!?\[\[([^\]]+)\]\]$/))) r = m[1].split('|')[0].trim();
    else if ((m = r.match(/^!\[[^\]]*\]\((.+)\)$/))) r = m[1].trim();
    r = r.replace(/^<|>$/g, '').replace(/^["']|["']$/g, '').trim();
    if (!r) return '';
    if (/^https?:\/\//i.test(r)) return r;
    r = r.split('#')[0].split('?')[0];
    try { r = decodeURIComponent(r); } catch (e) {}
    const dest = app.metadataCache.getFirstLinkpathDest(r, fromPath) || app.vault.getAbstractFileByPath(r);
    if (!dest || !dest.extension || !KOMO_IMG_EXT.test('.' + dest.extension)) return '';
    return app.vault.getResourcePath(dest);
}

async function findCardBanner(file) {
    // 2) "banner" property of the note
    const fc = app.metadataCache.getFileCache(file);
    const fm = fc && fc.frontmatter;
    if (fm) {
        const key = Object.keys(fm).find(k => k.toLowerCase() === 'banner');
        if (key) {
            let v = fm[key];
            if (Array.isArray(v)) v = v.flat(Infinity)[0];
            const src = bannerSrcFromRef(v, file.path);
            if (src) return src;
        }
    }
    // 3) first image inside the note (![[img]], ![](img), <img src="...">)
    let content = '';
    try { content = await app.vault.cachedRead(file); } catch (e) { return ''; }
    const re = /!\[\[([^\]]+)\]\]|!\[[^\]]*\]\((<[^>]+>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\)|<img[^>]+src=["']([^"']+)["']/gi;
    let mm;
    while ((mm = re.exec(content))) {
        const ref = mm[1] ? mm[1].split('|')[0] : (mm[2] || mm[3]);   // ![[img.png|300]] → img.png
        const src = bannerSrcFromRef(ref, file.path);
        if (src) return src;
    }
    return '';
}

// Result is cached per note and only recomputed when the note changes
async function resolveCardBanner(card) {
    if (card.image || !card.link) return '';
    const file = app.vault.getAbstractFileByPath(card.link);
    if (!file || !file.stat) return '';
    const hit = komoBanners.get(file.path);
    if (hit && hit.mtime === file.stat.mtime) return hit.src;
    const src = await findCardBanner(file);
    if (app.metadataCache.getFileCache(file)) komoBanners.set(file.path, { mtime: file.stat.mtime, src });
    return src;
}

// With a banner the emoji is no longer the picture: it becomes a small badge at the bottom centre
function addEmojiBadge(imgWrap, card) {
    if (card.emoji) imgWrap.createDiv({ cls: 'komo-card-emoji-badge', text: card.emoji });
}

function setCardBanner(imgWrap, src, card) {
    imgWrap.textContent = '';
    const img = document.createElement('img');
    img.className = 'komo-card-img-big';
    img.src = src;
    img.onerror = () => { imgWrap.innerHTML = ''; imgWrap.textContent = card.emoji || '◻'; };
    imgWrap.appendChild(img);
    addEmojiBadge(imgWrap, card);
}

// Re-checks the cards when the dashboard is shown again (a note may have got a banner meanwhile)
function refreshBanners() {
    cards.forEach((card, i) => {
        if (card.image || !card.link) return;
        const el = cardsContainer.querySelector(`[data-card-idx="${i}"]`);
        const wrap = el && el.querySelector('.komo-card-img-wrap-big');
        if (!wrap) return;
        resolveCardBanner(card).then(src => {
            const cur = wrap.querySelector('img');
            if (src && (!cur || cur.getAttribute('src') !== src)) setCardBanner(wrap, src, card);
            else if (!src && cur) wrap.textContent = card.emoji || '◻';
        });
    });
}

// ── CARD LINKS: a note, a web page, or a core-plugin workspace ───────────
//   note path            → opens the note
//   https://…            → opens the page in the browser
//   workspaces: Name     → activates that workspace (core Workspaces plugin)
function workspacesPlugin() {
    const p = app.internalPlugins && app.internalPlugins.plugins && app.internalPlugins.plugins.workspaces;
    return p && p.enabled && p.instance ? p.instance : null;
}
function workspaceNames() {
    const ws = workspacesPlugin();
    return ws && ws.workspaces ? Object.keys(ws.workspaces) : [];
}
function openCardLink(link) {
    if (/^https?:\/\//i.test(link)) { window.open(link, '_blank'); return; }
    const m = link.match(/^workspaces?\s*:\s*(.+)$/i);
    if (m) {
        const ws = workspacesPlugin();
        if (!ws) { new Notice('Workspaces plugin is not enabled'); return; }
        const want = m[1].trim();
        const names = Object.keys(ws.workspaces || {});
        const name = names.find(n => n === want) || names.find(n => n.toLowerCase() === want.toLowerCase());
        if (!name) { new Notice(`Workspace "${want}" not found`); return; }
        ws.loadWorkspace(name);
        return;
    }
    app.workspace.openLinkText(link, '', false);
}

// Build a single card DOM element
function buildCardEl(card, idx) {
    const cardEl = document.createElement('div');
    cardEl.className = 'komo-related-card komo-card-big';
    cardEl.style.borderColor = card.color || 'var(--komo-border)';
    cardEl.dataset.cardIdx = idx;

    const imgWrap = document.createElement('div');
    imgWrap.className = 'komo-card-img-wrap-big';
    if (card.image) {
        const img = document.createElement('img');
        img.className = 'komo-card-img-big';
        if (card.image.startsWith('http://') || card.image.startsWith('https://')) {
            img.src = card.image;
        } else {
            try { img.src = app.vault.adapter.getResourcePath(card.image); }
            catch(e) { img.src = card.image; }
        }
        img.onerror = () => { imgWrap.innerHTML = ''; imgWrap.textContent = card.emoji || '◻'; };
        imgWrap.appendChild(img);
        addEmojiBadge(imgWrap, card);
    } else {
        imgWrap.textContent = card.emoji || '◻';
    }
    // No banner given → try the linked note's banner property, then its first image
    if (!card.image && card.link) {
        const f = app.vault.getAbstractFileByPath(card.link);
        const hit = f && f.stat && komoBanners.get(f.path);
        if (hit && hit.mtime === f.stat.mtime) { if (hit.src) setCardBanner(imgWrap, hit.src, card); }
        else resolveCardBanner(card).then(src => { if (src) setCardBanner(imgWrap, src, card); });
    }
    cardEl.appendChild(imgWrap);

    const content = document.createElement('div');
    content.className = 'komo-card-content-big';
    const titleEl2 = document.createElement('div');
    titleEl2.className = 'komo-card-title-big';
    titleEl2.textContent = card.title;
    content.appendChild(titleEl2);
    if (card.subtitle) {
        const subEl = document.createElement('div');
        subEl.className = 'komo-card-subtitle-big';
        subEl.textContent = card.subtitle;
        content.appendChild(subEl);
    }
    cardEl.appendChild(content);

    const actions = document.createElement('div');
    actions.className = 'komo-card-actions';
    const editBtn = document.createElement('div');
    editBtn.className = 'komo-card-action';
    editBtn.textContent = '✎';
    const delBtn2 = document.createElement('div');
    delBtn2.className = 'komo-card-action komo-card-del';
    delBtn2.textContent = '✕';
    actions.appendChild(editBtn);
    actions.appendChild(delBtn2);
    cardEl.appendChild(actions);

    editBtn.addEventListener('click', (e) => { e.stopPropagation(); editCard(idx); });
    delBtn2.addEventListener('click', (e) => { e.stopPropagation(); deleteCard(idx); });

    if (card.link) {
        cardEl.addEventListener('click', () => openCardLink(card.link));
        cardEl.style.cursor = 'pointer';
    }
    return cardEl;
}

// Full render — only called on first load
function renderCards() {
    cardsContainer.innerHTML = '';
    if (cards.length === 0) {
        const empty = cardsContainer.createDiv({ cls: 'komo-cards-empty' });
        empty.createEl('span', { cls: 'komo-empty-icon', text: '◻' });
        empty.createEl('span', { text: 'no cards yet — click +add to create one' });
        return;
    }
    cards.forEach((card, idx) => cardsContainer.appendChild(buildCardEl(card, idx)));
}

// Surgical update — replaces only ONE card node, never touches others
function patchCard(idx) {
    cards = JSON.parse(store.getItem('komo-cards') || '[]');
    if (!cardsContainer.isConnected) { renderCards(); return; }

    const existing = cardsContainer.querySelector(`[data-card-idx="${idx}"]`);
    if (existing) {
        const newEl = buildCardEl(cards[idx], idx);
        cardsContainer.replaceChild(newEl, existing);
    } else {
        // Card is new — append it and remove empty placeholder if present
        const empty = cardsContainer.querySelector('.komo-cards-empty');
        if (empty) empty.remove();
        cardsContainer.appendChild(buildCardEl(cards[idx], idx));
    }
    // Re-index all cards so their idx stays correct after any reorder
    Array.from(cardsContainer.children).forEach((el, i) => { el.dataset.cardIdx = i; });
}

function showAddCardModal() {
    const overlay = document.body.createDiv({ cls: 'komo-modal-overlay' });
    const modal = overlay.createDiv({ cls: 'komo-modal komo-card-modal' });

    modal.createDiv({ cls: 'komo-modal-title', text: 'create card' });

    const form = modal.createDiv({ cls: 'komo-card-form' });

    const titleRow = form.createDiv({ cls: 'komo-form-row' });
    titleRow.createEl('label', { text: 'title' });
    const titleInput = titleRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: 'card name...', type: 'text' }
    });

    const subRow = form.createDiv({ cls: 'komo-form-row' });
    subRow.createEl('label', { text: 'subtitle (optional)' });
    const subInput = subRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: 'description...', type: 'text' }
    });

    const emojiRow = form.createDiv({ cls: 'komo-form-row' });
    emojiRow.createEl('label', { text: 'emoji' });
    const emojiInput = emojiRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: '🌸', type: 'text', maxlength: '2' }
    });

    const imgRow = form.createDiv({ cls: 'komo-form-row' });
    imgRow.createEl('label', { text: 'banner (optional — empty = note banner, else first image)' });
    const imgInput = imgRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: 'banner url..', type: 'text' }
    });

    const linkRow = form.createDiv({ cls: 'komo-form-row' });
    linkRow.createEl('label', { text: 'link to note' });
    const linkSelect = makeNotePicker(linkRow, '');

    const colorRow = form.createDiv({ cls: 'komo-form-row' });
    colorRow.createEl('label', { text: 'accent color' });
    const colorGrid = colorRow.createDiv({ cls: 'komo-color-grid' });
    const colors = ['#f5c2e7', '#cba6f7', '#89dceb', '#f9e2af', '#f38ba8', '#a6e3a1', '#fab387'];
    let selectedColor = colors[0];
    colors.forEach(c => {
        const colorDot = colorGrid.createDiv({ cls: 'komo-color-dot' });
        colorDot.style.background = c;
        if (c === selectedColor) colorDot.classList.add('active');
        colorDot.addEventListener('click', () => {
            colorGrid.querySelectorAll('.komo-color-dot').forEach(d => d.classList.remove('active'));
            colorDot.classList.add('active');
            selectedColor = c;
        });
    });

    const btns = modal.createDiv({ cls: 'komo-modal-btns' });
    const cancelBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-cancel', text: 'cancel' });
    const saveBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-save', text: 'create' });

    cancelBtn.addEventListener('click', () => overlay.remove());
    saveBtn.addEventListener('click', () => {
        const newCard = {
            id: Date.now(),
            title: titleInput.value.trim() || 'untitled',
            subtitle: subInput.value.trim(),
            emoji: emojiInput.value.trim(),
            image: imgInput.value.trim(),
            link: linkSelect.value,
            color: selectedColor
        };
        cards.push(newCard);
        store.setItem('komo-cards', JSON.stringify(cards));
        overlay.remove();
        patchCard(cards.length - 1);
    });

    titleInput.focus();
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

function editCard(idx) {
    const card = cards[idx];
    const overlay = document.body.createDiv({ cls: 'komo-modal-overlay' });
    const modal = overlay.createDiv({ cls: 'komo-modal komo-card-modal' });

    modal.createDiv({ cls: 'komo-modal-title', text: 'edit card' });

    const form = modal.createDiv({ cls: 'komo-card-form' });

    const titleRow = form.createDiv({ cls: 'komo-form-row' });
    titleRow.createEl('label', { text: 'title' });
    const titleInput = titleRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: 'card name...', type: 'text', value: card.title }
    });

    const subRow = form.createDiv({ cls: 'komo-form-row' });
    subRow.createEl('label', { text: 'subtitle (optional)' });
    const subInput = subRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: 'description...', type: 'text', value: card.subtitle || '' }
    });

    const emojiRow = form.createDiv({ cls: 'komo-form-row' });
    emojiRow.createEl('label', { text: 'emoji' });
    const emojiInput = emojiRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: '🌸', type: 'text', maxlength: '2', value: card.emoji || '' }
    });

    const imgRow = form.createDiv({ cls: 'komo-form-row' });
    imgRow.createEl('label', { text: 'banner (optional — empty = note banner, else first image)' });
    const imgInput = imgRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: 'banner url..', type: 'text', value: card.image || '' }
    });

    // File selector dropdown
    const linkRow = form.createDiv({ cls: 'komo-form-row' });
    linkRow.createEl('label', { text: 'link to note' });

    const linkSelect = makeNotePicker(linkRow, card.link || '');

    const colorRow = form.createDiv({ cls: 'komo-form-row' });
    colorRow.createEl('label', { text: 'accent color' });
    const colorGrid = colorRow.createDiv({ cls: 'komo-color-grid' });
    const colors = ['#f5c2e7', '#cba6f7', '#89dceb', '#f9e2af', '#f38ba8', '#a6e3a1', '#fab387'];
    let selectedColor = card.color || colors[0];

    colors.forEach(c => {
        const colorDot = colorGrid.createDiv({ cls: 'komo-color-dot' });
        colorDot.style.background = c;
        if (c === selectedColor) colorDot.classList.add('active');
        colorDot.addEventListener('click', () => {
            colorGrid.querySelectorAll('.komo-color-dot').forEach(d => d.classList.remove('active'));
            colorDot.classList.add('active');
            selectedColor = c;
        });
    });

    const btns = modal.createDiv({ cls: 'komo-modal-btns' });
    const cancelBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-cancel', text: 'cancel' });
    const saveBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-save', text: 'save' });
    const delBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-delete', text: 'delete' });

    cancelBtn.addEventListener('click', () => overlay.remove());
    saveBtn.addEventListener('click', () => {
        cards[idx] = {
            ...card,
            title: titleInput.value.trim() || 'untitled',
            subtitle: subInput.value.trim(),
            emoji: emojiInput.value.trim(),
            image: imgInput.value.trim(),
            link: linkSelect.value,
            color: selectedColor
        };
        store.setItem('komo-cards', JSON.stringify(cards));
        overlay.remove();
        patchCard(idx);
    });
    delBtn.addEventListener('click', () => {
        // Remove the DOM node directly — no full re-render needed
        const el = cardsContainer.querySelector(`[data-card-idx="${idx}"]`);
        if (el) el.remove();
        cards.splice(idx, 1);
        store.setItem('komo-cards', JSON.stringify(cards));
        overlay.remove();
        // Re-index remaining cards
        Array.from(cardsContainer.children).forEach((e, i) => { e.dataset.cardIdx = i; });
        if (cards.length === 0) {
            const empty = cardsContainer.createDiv({ cls: 'komo-cards-empty' });
            empty.createEl('span', { cls: 'komo-empty-icon', text: '◻' });
            empty.createEl('span', { text: 'no cards yet — click +add to create one' });
        }
    });

    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

function showConfirmModal(message, onConfirm, onCancel) {
    const overlay = document.body.createDiv({ cls: 'komo-modal-overlay' });
    const modal = overlay.createDiv({ cls: 'komo-modal komo-confirm-modal' });

    const content = modal.createDiv({ cls: 'komo-confirm-content' });
    content.createDiv({ cls: 'komo-confirm-icon', text: '⚠' });
    content.createDiv({ cls: 'komo-confirm-title', text: 'confirm deletion' });
    content.createDiv({ cls: 'komo-confirm-message', text: message });

    const btns = modal.createDiv({ cls: 'komo-modal-btns' });
    const cancelBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-cancel', text: 'cancel' });
    const confirmBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-delete', text: 'delete' });

    cancelBtn.addEventListener('click', () => {
        overlay.remove();
        if (onCancel) onCancel();
    });

    confirmBtn.addEventListener('click', () => {
        overlay.remove();
        if (onConfirm) onConfirm();
    });

    overlay.addEventListener('click', e => {
        if (e.target === overlay) {
            overlay.remove();
            if (onCancel) onCancel();
        }
    });
}

function deleteCard(idx) {
    const card = cards[idx];
    showConfirmModal(`delete "${card.title}"?`, () => {
        const el = cardsContainer.querySelector(`[data-card-idx="${idx}"]`);
        if (el) el.remove();
        cards.splice(idx, 1);
        store.setItem('komo-cards', JSON.stringify(cards));
        Array.from(cardsContainer.children).forEach((e, i) => { e.dataset.cardIdx = i; });
        if (cards.length === 0) {
            const empty = cardsContainer.createDiv({ cls: 'komo-cards-empty' });
            empty.createEl('span', { cls: 'komo-empty-icon', text: '◻' });
            empty.createEl('span', { text: 'no cards yet — click +add to create one' });
        }
    });
}

renderCards();

// ══════════════════════════════════════════════
//  RIGHT COLUMN — CALENDAR ONLY
// ══════════════════════════════════════════════
const colR = grid.createDiv({ cls: 'komo-col-right' });

// ── MINI CALENDAR (daily notes only) ─────
const calCard = colR.createDiv({ cls: 'komo-card komo-cal-card' });
calCard.createDiv({ cls: 'komo-label', text: 'calendar' });

let calY = new Date().getFullYear();
let calM = new Date().getMonth();
const calContainer = calCard.createDiv({ cls: 'komo-cal-container' });

// Daily notes are indexed once per calendar render (instead of scanning the vault for every day)
let dailyIndex = null;
function buildDailyIndex() {
    dailyIndex = new Map();
    app.vault.getMarkdownFiles().forEach(f => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(f.basename)) return;
        if (!dailyIndex.has(f.basename)) dailyIndex.set(f.basename, []);
        dailyIndex.get(f.basename).push({ name: f.basename, path: f.path, type: 'daily' });
    });
}
function getDailyNotesForDate(year, month, day) {
    if (!dailyIndex) buildDailyIndex();
    return dailyIndex.get(`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`) || [];
}

function renderCal() {
    dailyIndex = null;
    calContainer.innerHTML = '';

    // Navigation
    const nav  = calContainer.createDiv({ cls: 'komo-cal-nav' });
    const prev = nav.createDiv({ cls: 'komo-cal-nav-btn', text: '‹' });
    nav.createDiv({
        cls: 'komo-cal-month-label',
        text: new Date(calY, calM).toLocaleDateString('en-US', { year: 'numeric', month: 'long' })
    });
    const next = nav.createDiv({ cls: 'komo-cal-nav-btn', text: '›' });

    prev.addEventListener('click', () => { if(calM===0){calM=11;calY--;}else calM--; renderCal(); });
    next.addEventListener('click', () => { if(calM===11){calM=0;calY++;}else calM++; renderCal(); });

    // Day headers (English, Sun–Sat)
    const hdrG = calContainer.createDiv({ cls: 'komo-cal-grid' });
    ['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(d => hdrG.createDiv({ cls: 'komo-cal-dh', text: d }));

    // Day cells
    const dayG     = calContainer.createDiv({ cls: 'komo-cal-grid' });
    const firstDay = new Date(calY, calM, 1).getDay();   // 0=Sun
    const dim      = new Date(calY, calM + 1, 0).getDate();
    const now      = new Date();

    for (let i = 0; i < firstDay; i++) {
        dayG.createDiv({ cls: 'komo-cal-cell empty' });
    }
    for (let d = 1; d <= dim; d++) {
        const isToday = d === now.getDate() && calM === now.getMonth() && calY === now.getFullYear();
        const cell    = dayG.createDiv({ cls: `komo-cal-cell ${isToday ? 'today' : ''}` });

        // Day number
        const dayNum = cell.createDiv({ cls: 'komo-cal-day-num', text: String(d) });

        // Check for daily notes on this day
        const notes = getDailyNotesForDate(calY, calM, d);

        // Add pink dot if there are daily notes
        if (notes.length > 0) {
            const dotContainer = cell.createDiv({ cls: 'komo-cal-dots' });
            const dotsToShow = Math.min(notes.length, 3);
            for (let i = 0; i < dotsToShow; i++) {
                dotContainer.createDiv({ cls: 'komo-cal-dot' });
            }
        }

        // Click handler - show notes popup
        cell.addEventListener('click', (e) => {
            if (notes.length > 0) {
                showNotesPopup(e, notes, d, calY, calM);
            } else {
                // Try to open daily note
                const ds = `${calY}-${String(calM+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
                const file = app.vault.getMarkdownFiles().find(f => f.basename === ds);
                if (file) {
                    app.workspace.openLinkText(file.path, '', false);
                } else if (isToday) {
                    try { app.commands.executeCommandById('daily-notes:goto-today'); }
                    catch(e) { new Notice(`No note for ${ds}`); }
                } else {
                    new Notice(`No daily note for ${ds}`);
                }
            }
        });
    }
}

function showNotesPopup(e, notes, day, year, month) {
    document.querySelector('.komo-cal-popup')?.remove();

    const popup = document.body.createDiv({ cls: 'komo-cal-popup' });
    popup.style.left = `${e.clientX}px`;
    popup.style.top = `${e.clientY + 20}px`;

    const header = popup.createDiv({ cls: 'komo-cal-popup-header' });
    const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    header.textContent = dateStr;

    const list = popup.createDiv({ cls: 'komo-cal-popup-list' });
    if (notes.length > 3) {
        list.style.maxHeight = '120px';
        list.style.overflowY = 'auto';
    }

    notes.forEach(note => {
        const item = list.createDiv({ cls: 'komo-cal-popup-item' });
        item.createDiv({ cls: 'komo-cal-popup-dot' });
        item.createDiv({ cls: 'komo-cal-popup-name', text: note.name });
        item.addEventListener('click', () => {
            app.workspace.openLinkText(note.path, '', false);
            popup.remove();
        });
    });

    // keep the popup on screen (phones are narrow)
    const pr = popup.getBoundingClientRect();
    popup.style.left = `${Math.max(8, Math.min(e.clientX, window.innerWidth - pr.width - 8))}px`;
    let py = e.clientY + 20;
    if (py + pr.height > window.innerHeight - 8) py = Math.max(8, e.clientY - pr.height - 10);
    popup.style.top = `${py}px`;

    setTimeout(() => {
        document.addEventListener('click', function closePopup(e) {
            if (!popup.contains(e.target)) {
                popup.remove();
                document.removeEventListener('click', closePopup);
            }
        });
    }, 10);
}

renderCal();

// ── POMODORO TIMER ──────────────────────────
// Saved to the note only when something changes (start / pause / reset / finish).
// While running, the end time is stored, so the countdown survives re-renders.
const pomodoroCard = colR.createDiv({ cls: 'komo-card komo-pomodoro-card' });
pomodoroCard.createDiv({ cls: 'komo-label', text: 'pomodoro' });

const pomodoroContainer = pomodoroCard.createDiv({ cls: 'komo-pomodoro' });

const todayKey = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD (local)

let pomoTime  = parseInt(store.getItem('komo-pomo-time')  || '25');
let pomoBreak = parseInt(store.getItem('komo-pomo-break') || '5');
let pomoMode  = store.getItem('komo-pomo-mode') || 'focus';                 // focus | break
let pomoEndAt = parseInt(store.getItem('komo-pomo-endat') || '0');          // end timestamp while running, else 0
let pomoCount = store.getItem('komo-pomo-date') === todayKey
    ? parseInt(store.getItem('komo-pomo-count') || '0')
    : 0;

const pomoTotal   = () => (pomoMode === 'break' ? pomoBreak : pomoTime) * 60;
let   pomoLeft    = parseInt(store.getItem('komo-pomo-remaining'));          // seconds left while not running
if (!(pomoLeft > 0)) pomoLeft = pomoTotal();
const pomoRunning = () => pomoEndAt > 0;
const pomoRemaining = () => pomoRunning()
    ? Math.max(0, Math.ceil((pomoEndAt - Date.now()) / 1000))
    : pomoLeft;

function pomoSave() {
    store.setItem('komo-pomo-mode', pomoMode);
    store.setItem('komo-pomo-endat', pomoEndAt);
    store.setItem('komo-pomo-remaining', pomoLeft);
    store.setItem('komo-pomo-count', pomoCount);
    store.setItem('komo-pomo-date', todayKey);
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function startPomodoro() {
    pomoEndAt = Date.now() + pomoLeft * 1000;
    pomoSave();
}

function pausePomodoro() {
    pomoLeft = pomoRemaining();
    pomoEndAt = 0;
    pomoSave();
}

function resetPomodoro() {
    pomoEndAt = 0;
    pomoMode = 'focus';
    pomoLeft = pomoTotal();
    pomoSave();
}

function completePomodoro() {
    if (pomoMode === 'break') {
        pomoMode = 'focus';
        new Notice('Break finished! Ready to focus?');
    } else {
        pomoCount++;
        pomoMode = 'break';
        new Notice('Pomodoro complete! Take a break 🌸');
    }
    pomoEndAt = 0;
    pomoLeft = pomoTotal();
    pomoSave();
}

let pomoEls = {};

function renderPomodoro() {
    pomodoroContainer.innerHTML = '';

    const left  = pomoRemaining();
    const total = pomoTotal();

    // Timer display
    const timerDisplay = pomodoroContainer.createDiv({ cls: 'komo-pomo-timer' });
    timerDisplay.textContent = formatTime(left);

    // Progress bar
    const progress = ((total - left) / total) * 100;
    const progressBar = pomodoroContainer.createDiv({ cls: 'komo-pomo-progress' });
    const progressFill = progressBar.createDiv({ cls: 'komo-pomo-progress-fill' });
    progressFill.style.width = `${progress}%`;
    progressFill.style.background = pomoMode === 'break' ? 'var(--komo-green)' : 'var(--komo-sakura)';

    pomoEls = { timerDisplay, progressFill };

    // Status
    const statusText = pomodoroContainer.createDiv({ cls: 'komo-pomo-status' });
    if (pomoRunning()) statusText.textContent = pomoMode === 'break' ? 'break time' : 'focusing...';
    else if (left === total) statusText.textContent = pomoMode === 'break' ? 'break ready' : 'ready to focus';
    else statusText.textContent = 'paused';

    // Controls
    const controls = pomodoroContainer.createDiv({ cls: 'komo-pomo-controls' });
    const startBtn = controls.createDiv({ cls: 'komo-pomo-btn komo-pomo-btn-primary', text: pomoRunning() ? '| |' : '▶' });
    const resetBtn = controls.createDiv({ cls: 'komo-pomo-btn', text: '↺' });
    const settingsBtn = controls.createDiv({ cls: 'komo-pomo-btn', text: '⚙' });

    // Today's count
    const countDisplay = pomodoroContainer.createDiv({ cls: 'komo-pomo-count' });
    countDisplay.textContent = `today: ${pomoCount} pomodoros`;

    startBtn.addEventListener('click', () => {
        if (pomoRunning()) pausePomodoro();
        else startPomodoro();
        renderPomodoro();
    });

    resetBtn.addEventListener('click', () => {
        resetPomodoro();
        renderPomodoro();
    });

    settingsBtn.addEventListener('click', showPomodoroSettings);
}

// Updates only the numbers/bar while running, so buttons are never replaced mid-tap
function pomodoroTick() {
    if (!pomoRunning()) return;
    const left = pomoRemaining();
    if (left <= 0) { completePomodoro(); renderPomodoro(); return; }
    if (!pomoEls.timerDisplay) return;
    pomoEls.timerDisplay.textContent = formatTime(left);
    pomoEls.progressFill.style.width = `${((pomoTotal() - left) / pomoTotal()) * 100}%`;
}

function showPomodoroSettings() {
    const overlay = document.body.createDiv({ cls: 'komo-modal-overlay' });
    const modal = overlay.createDiv({ cls: 'komo-modal' });

    modal.createDiv({ cls: 'komo-modal-title', text: 'pomodoro settings' });

    const form = modal.createDiv({ cls: 'komo-card-form' });

    const workRow = form.createDiv({ cls: 'komo-form-row' });
    workRow.createEl('label', { text: 'work time (minutes)' });
    const workInput = workRow.createEl('input', {
        cls: 'komo-modal-search',
        type: 'number',
        attr: { value: pomoTime, min: '1', max: '60' }
    });

    const breakRow = form.createDiv({ cls: 'komo-form-row' });
    breakRow.createEl('label', { text: 'break time (minutes)' });
    const breakInput = breakRow.createEl('input', {
        cls: 'komo-modal-search',
        type: 'number',
        attr: { value: pomoBreak, min: '1', max: '30' }
    });

    const btns = modal.createDiv({ cls: 'komo-modal-btns' });
    const cancelBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-cancel', text: 'cancel' });
    const saveBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-save', text: 'save' });

    cancelBtn.addEventListener('click', () => overlay.remove());
    saveBtn.addEventListener('click', () => {
        pomoTime = parseInt(workInput.value) || 25;
        pomoBreak = parseInt(breakInput.value) || 5;
        store.setItem('komo-pomo-time', pomoTime);
        store.setItem('komo-pomo-break', pomoBreak);

        // Reset the display if the timer is not running
        if (!pomoRunning()) pomoLeft = pomoTotal();
        pomoSave();

        renderPomodoro();
        overlay.remove();
    });

    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

komoInterval('pomodoro', pomodoroTick, 1000);
pomodoroTick();
renderPomodoro();

komoCache('grid', wrap, { refresh: () => { renderCal(); refreshBanners(); } });
} catch (err) {
    console.error('Komorebi: render failed', err);
    komoFail(err);
}
```

```dataviewjs
// ── EMBEDDED STORAGE ─────────────────────────
// All dashboard data is kept in a hidden comment at the end of this note
// (same technique as the Kanban). No localStorage, no external files.
const KOMO_START = "<!-- KOMOREBI" + "_DATA_START";
const KOMO_END   = "KOMOREBI_DATA" + "_END -->";

// dv.current() can be briefly empty right after a save (index updating) → that used to leave a blank dashboard
const komoPath = dv.currentFilePath || dv.current()?.file?.path || app.workspace.getActiveFile()?.path;
if (!komoPath) {
    dv.container.createDiv({ text: '⚠ Komorebi: could not find this note, reopen it' });
    return;
}

window.__komoStore = window.__komoStore || {};
if (!window.__komoStore[komoPath]) {
    window.__komoStore[komoPath] = {
        data: {}, loaded: false, loading: null,
        lastSaved: "", saving: false, pending: false, timer: null
    };
}
const mem = window.__komoStore[komoPath];

function komoParse(content) {
    const s = content.lastIndexOf(KOMO_START);
    const e = content.lastIndexOf(KOMO_END);
    if (s === -1 || e === -1 || e <= s) return null;
    try {
        const parsed = JSON.parse(content.slice(s + KOMO_START.length, e).trim());
        return parsed && typeof parsed.data === 'object' ? parsed.data : null;
    } catch { return null; }
}

function komoBlock(data) {
    // one key per line, so long lists (e.g. playlist tracks) stay on a single readable line
    const lines = Object.keys(data).map(k => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(data[k]));
    // "-->" would close the HTML comment early, so it is escaped inside the JSON
    const json = ('{\n  "version": 1,\n  "data": {\n' + lines.join(',\n') + '\n  }\n}').replace(/-->/g, '--\\u003e');
    return `${KOMO_START}\n${json}\n${KOMO_END}`;
}

function komoWrite(content, block) {
    const s = content.lastIndexOf(KOMO_START);
    const e = content.lastIndexOf(KOMO_END);
    if (s !== -1 && e !== -1 && e > s) {
        const before = content.slice(0, s).trimEnd();
        const after  = content.slice(e + KOMO_END.length).replace(/^\s+/, '');
        return `${before}\n\n${block}\n${after ? '\n' + after : ''}`;
    }
    return `${content.trimEnd()}\n\n${block}\n`;
}

async function komoInit() {
    if (mem.loaded) return;
    if (!mem.loading) {
        mem.loading = (async () => {
            const file = app.vault.getAbstractFileByPath(komoPath);
            if (file) {
                const data = komoParse(await app.vault.read(file));
                if (data) mem.data = data;
            }
            mem.lastSaved = JSON.stringify(mem.data);
            mem.loaded = true;
        })();
    }
    await mem.loading;
}

async function komoPersist() {
    if (!mem.loaded) return;
    if (mem.saving) { mem.pending = true; return; }
    const ser = JSON.stringify(mem.data);
    if (ser === mem.lastSaved) return;
    const file = app.vault.getAbstractFileByPath(komoPath);
    if (!file) return;

    mem.saving = true;
    try {
        const block = komoBlock(JSON.parse(ser));
        await app.vault.process(file, (content) => komoWrite(content, block));
        mem.lastSaved = ser;
    } catch (err) {
        console.error('Komorebi: save failed', err);
    } finally {
        mem.saving = false;
        if (mem.pending) { mem.pending = false; komoSchedule(); }
    }
}

function komoSchedule() {
    clearTimeout(mem.timer);
    mem.timer = setTimeout(komoPersist, 700);
}
mem.persist = komoPersist;


// Drop-in replacement for localStorage (same getItem / setItem / removeItem)
const store = {
    getItem:    (k)    => Object.prototype.hasOwnProperty.call(mem.data, k) ? mem.data[k] : null,
    setItem:    (k, v) => { mem.data[k] = String(v); komoSchedule(); },
    removeItem: (k)    => { delete mem.data[k]; komoSchedule(); },
    // arrays / objects are kept as real JSON in the block (not as an escaped string)
    getJSON:    (k)    => Object.prototype.hasOwnProperty.call(mem.data, k) ? mem.data[k] : null,
    setJSON:    (k, v) => { mem.data[k] = v; komoSchedule(); },
    keys:       ()     => Object.keys(mem.data)
};

// One interval per widget: a re-render replaces the old one instead of stacking
window.__komoTimers = window.__komoTimers || {};
function komoInterval(key, fn, ms) {
    const id = komoPath + '::' + key;
    clearInterval(window.__komoTimers[id]);
    window.__komoTimers[id] = setInterval(fn, ms);
}

// Flush pending changes when leaving the note / closing Obsidian
if (!window.__komoHooksBound2) {
    window.__komoHooksBound2 = true;
    const flush = () => Object.values(window.__komoStore).forEach(m => {
        clearTimeout(m.timer);
        if (m.persist) m.persist();
    });
    app.workspace.on('active-leaf-change', flush);
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}


// ── RENDER CACHE ─────────────────────────────
// Dataview re-runs every block whenever *anything* in the vault changes. Instead of
// rebuilding the whole dashboard each time, the finished DOM is kept and simply
// re-attached. The music keeps playing, timers keep running, and it costs ~nothing.
// It is rebuilt automatically when the code of this note changes.
window.__komoDom = window.__komoDom || {};
window.__komoSeq = window.__komoSeq || {};      // run counter per block: only the newest run may draw

function komoSig(content) {
    const s = content.lastIndexOf(KOMO_START);
    const code = (s === -1 ? content : content.slice(0, s)).trimEnd();
    let h = 0;
    for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0;
    return code.length + ':' + h;
}

async function komoReuse(key) {
    const k = komoPath + '::' + key;
    const seq = window.__komoSeq[k] = (window.__komoSeq[k] || 0) + 1;
    const hit = window.__komoDom[k];
    if (hit) {                                   // show the finished dashboard immediately (no empty flash)
        hit.el.style.animation = 'none';
        dv.container.replaceChildren(hit.el);
    }
    let sig = '';
    try {
        const file = app.vault.getAbstractFileByPath(komoPath);
        if (file) sig = komoSig(await app.vault.cachedRead(file));
    } catch (e) { console.error('Komorebi: could not read note', e); }
    mem.sig = sig;
    // Dataview can start a second run while this one is still waiting. Only the newest run
    // may draw, otherwise both would build and the block would appear twice.
    if (seq !== window.__komoSeq[k]) return { stale: true };
    if (hit && hit.sig === sig) return hit;
    dv.container.replaceChildren();              // never build on top of an old copy
    return null;
}

function komoCache(key, el, extra) {
    window.__komoDom[komoPath + '::' + key] = Object.assign({ el, sig: mem.sig }, extra);
}

// Never leave an empty dashboard: show what went wrong, with a retry button
function komoFail(err) {
    window.__komoDom = {};                       // don't keep a half-built cache
    dv.container.replaceChildren();
    const box = dv.container.createDiv({ cls: 'komo-card' });
    box.style.cssText = 'padding:14px;color:var(--komo-red);font-family:var(--komo-font);font-size:0.75rem;';
    box.createDiv({ text: '⚠ Komorebi could not render: ' + (err && err.message ? err.message : err) });
    const btn = box.createEl('button', { text: 'retry' });
    btn.style.marginTop = '8px';
    btn.addEventListener('click', () => { window.__komoDom = {}; app.workspace.trigger('dataview:refresh-views'); });
}

try {
await komoInit();
{
    const hit = await komoReuse('bottom');
    if (hit) { return; }
}

// Dashboard-Komorebi
// more dashboards → https://github.com/InlitX/Obsidian-Dashboard-Gallery

const wrap = dv.container.createDiv({ cls: 'komo-bottom-block' });

const komoTouch = () => window.matchMedia('(hover: none)').matches;

// Create bottom row with 2 columns
const bottomRow = wrap.createDiv({ cls: 'komo-bottom-row' });

// ══════════════════════════════════════════════
//  LEFT: HABIT TRACKER
// ══════════════════════════════════════════════
const habitCard = bottomRow.createDiv({ cls: 'komo-card komo-habit-card' });

// Header
const habitHdr = habitCard.createDiv({ cls: 'komo-habit-hdr' });
habitHdr.createDiv({ cls: 'komo-label', text: 'habits' });
const addBtn   = habitHdr.createDiv({ cls: 'komo-add-habit-btn', text: '+ add' });

let habits = JSON.parse(store.getItem('komo-habits') || '[]');

const habitGrid = habitCard.createDiv({ cls: 'komo-habit-grid' });

// Week header row — rendered inside each column by renderHabits()

// Bio bar elements
const bioRow     = habitCard.createDiv({ cls: 'komo-bio-row' });
const bioLbl     = bioRow.createDiv({ cls: 'komo-bio-lbl', text: '○ starting' });
const bioBarWrap = bioRow.createDiv({ cls: 'komo-bio-bar-wrap' });
const bioBar     = bioBarWrap.createDiv({ cls: 'komo-bio-bar' });
const bioPct     = bioRow.createDiv({ cls: 'komo-bio-pct', text: '0%' });

function calcPct(habitName) {
    let cnt = 0;
    for (let d = 1; d <= 7; d++) {
        if (store.getItem(`komo-h-${habitName}-d${d}`)) cnt++;
    }
    return { cnt, pct: Math.round((cnt / 7) * 100) };
}

function updateBioBar() {
    const total = habits.length * 7;
    let done = 0;
    habits.forEach(h => {
        for (let d = 1; d <= 7; d++) {
            if (store.getItem(`komo-h-${h}-d${d}`)) done++;
        }
    });
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    bioBar.style.width = `${pct}%`;
    bioPct.textContent = `${pct}%`;
    bioLbl.textContent = pct >= 80 ? '🌸 consistent' : pct >= 50 ? '⚡ building' : '○ starting';
}

function buildHabitColumn(container, habitSubset, globalIdxOffset) {
    // Header — column widths come from CSS, so rows reflow with the available width
    const hdr = container.createDiv({ cls: 'komo-week-hdr' });
    hdr.createDiv({ cls: 'komo-week-hdr-name' });
    [['Sun','S'],['Mon','M'],['Tue','T'],['Wed','W'],['Thu','T'],['Fri','F'],['Sat','S']].forEach(([full, short]) => {
        const dh = hdr.createDiv({ cls: 'komo-week-hdr-day' });
        dh.createEl('span', { cls: 'komo-d-full',  text: full });
        dh.createEl('span', { cls: 'komo-d-short', text: short });
    });
    hdr.createDiv({ cls: 'komo-week-hdr-pct', text: '%' });

    habitSubset.forEach((habit, localIdx) => {
        const idx = globalIdxOffset + localIdx;
        const row = container.createDiv({ cls: 'komo-habit-row' });

        const nameEl = row.createEl('div', { cls: 'komo-habit-name', text: habit });
        nameEl.title = 'right-click (or tap on touch screens) to rename / delete';
        nameEl.addEventListener('contextmenu', e => { e.preventDefault(); showCtxMenu(e, idx); });
        if (komoTouch()) nameEl.addEventListener('click', e => showCtxMenu(e, idx));

        for (let d = 1; d <= 7; d++) {
            const key = `komo-h-${habit}-d${d}`;
            const dot = row.createDiv({ cls: `komo-dot ${store.getItem(key) ? 'on' : ''}` });
            dot.addEventListener('click', () => {
                dot.classList.toggle('on');
                if (dot.classList.contains('on')) store.setItem(key, '1');
                else store.removeItem(key);
                const { pct: np } = calcPct(habit);
                const rowPct = row.querySelector('.komo-habit-pct');
                if (rowPct) rowPct.textContent = `${np}%`;
                updateBioBar();
            });
        }

        const { pct: initPct } = calcPct(habit);
        row.createDiv({ cls: 'komo-habit-pct', text: `${initPct}%` });
    });
}

function renderHabits() {
    habitGrid.innerHTML = '';

    // More than 4 habits → two columns; CSS stacks them again when the card is narrow
    const twoCol = habits.length > 4;
    habitGrid.classList.toggle('komo-habit-grid-two', twoCol);

    if (twoCol) {
        const mid  = Math.ceil(habits.length / 2);
        const colA = habitGrid.createDiv({ cls: 'komo-habit-col' });
        const colB = habitGrid.createDiv({ cls: 'komo-habit-col' });
        buildHabitColumn(colA, habits.slice(0, mid), 0);
        buildHabitColumn(colB, habits.slice(mid), mid);
    } else {
        buildHabitColumn(habitGrid, habits, 0);
    }

    updateBioBar();
}

function showHabitModal({ title, defaultValue = '', confirmText, onConfirm }) {
    const overlay = document.body.createDiv({ cls: 'komo-modal-overlay' });
    const modal = overlay.createDiv({ cls: 'komo-modal' });
    modal.createDiv({ cls: 'komo-modal-title', text: title });
    const form = modal.createDiv({ cls: 'komo-card-form' });
    const row = form.createDiv({ cls: 'komo-form-row' });
    row.createEl('label', { text: 'name' });
    const input = row.createEl('input', {
        cls: 'komo-modal-search',
        attr: { placeholder: 'habit name...', type: 'text', value: defaultValue }
    });
    const btns = modal.createDiv({ cls: 'komo-modal-btns' });
    const cancelBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-cancel', text: 'cancel' });
    const saveBtn   = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-save', text: confirmText });
    const doSave = () => { const v = input.value.trim(); if (v) { onConfirm(v); } overlay.remove(); };
    cancelBtn.addEventListener('click', () => overlay.remove());
    saveBtn.addEventListener('click', doSave);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') doSave(); });
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    setTimeout(() => input.focus(), 30);
}

function showCtxMenu(e, idx) {
    document.querySelector('.komo-ctx-menu')?.remove();
    const menu = document.body.createDiv({ cls: 'komo-ctx-menu' });
    menu.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;`;

    const rename = menu.createDiv({ cls: 'komo-ctx-item', text: '✎  rename' });
    rename.addEventListener('click', () => {
        menu.remove();
        showHabitModal({
            title: 'rename habit',
            defaultValue: habits[idx],
            confirmText: 'rename',
            onConfirm: (newName) => {
                for (let d = 1; d <= 7; d++) {
                    const oldKey = `komo-h-${habits[idx]}-d${d}`;
                    const newKey = `komo-h-${newName}-d${d}`;
                    const val = store.getItem(oldKey);
                    if (val) { store.setItem(newKey, val); store.removeItem(oldKey); }
                }
                habits[idx] = newName;
                store.setItem('komo-habits', JSON.stringify(habits));
                renderHabits();
            }
        });
    });

    const del = menu.createDiv({ cls: 'komo-ctx-item komo-ctx-del', text: '✕  remove' });
    del.addEventListener('click', () => {
        for (let d = 1; d <= 7; d++) store.removeItem(`komo-h-${habits[idx]}-d${d}`);
        habits.splice(idx, 1);
        store.setItem('komo-habits', JSON.stringify(habits));
        renderHabits();
        menu.remove();
    });

    // keep the menu on screen
    const mr = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(e.clientX, window.innerWidth - mr.width - 8))}px`;
    menu.style.top  = `${Math.max(8, Math.min(e.clientY, window.innerHeight - mr.height - 8))}px`;

    // registered on the next tick so the tap that opened the menu doesn't close it
    setTimeout(() => document.addEventListener('click', () => menu.remove(), { once: true }), 0);
}

addBtn.addEventListener('click', () => {
    showHabitModal({
        title: 'add habit',
        confirmText: 'add',
        onConfirm: (name) => {
            habits.push(name);
            store.setItem('komo-habits', JSON.stringify(habits));
            renderHabits();
        }
    });
});

renderHabits();

// ══════════════════════════════════════════════
//  RIGHT: MUSIC PLAYER
// ══════════════════════════════════════════════
const musicCard = bottomRow.createDiv({ cls: 'komo-card komo-music-card' });
musicCard.createDiv({ cls: 'komo-label', text: 'music' });

const musicPlayer = musicCard.createDiv({ cls: 'komo-music-player' });

// Settings button
const settingsBtn = musicCard.createDiv({ cls: 'komo-music-settings' });
try { setIcon(settingsBtn, 'settings'); } catch(e) { settingsBtn.textContent = '⚙'; }
settingsBtn.style.position = 'absolute';
settingsBtn.style.top = '14px';
settingsBtn.style.right = '14px';
settingsBtn.style.zIndex = '100';
settingsBtn.style.padding = '2px 5px';
settingsBtn.style.background = 'var(--komo-overlay)';
settingsBtn.style.border = '1px solid var(--komo-border)';
settingsBtn.style.borderRadius = '4px';
settingsBtn.style.cursor = 'pointer';
settingsBtn.style.opacity = '0.5';
settingsBtn.style.fontSize = '11px';
settingsBtn.addEventListener('click', showMusicSettings);

// Card height
musicCard.style.height = '260px';

// Load music settings
let musicMode = store.getItem('komo-music-mode') || 'none';
let musicSource = store.getItem('komo-music-source') || '';
let ytPlayer = null;      // YouTube player instance
let ytToken = 0;          // invalidates callbacks of a player that was replaced
let ytCleanup = null;     // removes the "first tap starts the music" listeners
let ytEngine = null;      // hidden element holding the real player (lives in <body>, never re-attached)
let activeAudio = null;   // local-music <audio>, so it can be stopped when the source changes

// ── YOUTUBE ──────────────────────────────────
function komoLoadYT() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (window.__komoYTPromise) return window.__komoYTPromise;
    window.__komoYTPromise = new Promise((resolve, reject) => {
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            if (typeof prev === 'function') { try { prev(); } catch (e) {} }
            resolve(window.YT);
        };
        const s = document.createElement('script');
        s.src = 'https://www.youtube.com/iframe_api';
        s.onerror = () => { window.__komoYTPromise = null; reject(new Error('blocked')); };
        document.head.appendChild(s);
        setTimeout(() => {
            if (!(window.YT && window.YT.Player)) { window.__komoYTPromise = null; reject(new Error('timeout')); }
        }, 12000);
    });
    return window.__komoYTPromise;
}

// One link per line (or space/comma separated). Playlists and single videos can be mixed.
function parseYouTubeLinks(text) {
    const toks = (text || '').split(/[\s,]+/).filter(Boolean).map(tok => {
        const lm = tok.match(/[?&]list=([\w-]+)/);
        const vm = tok.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/|\/v\/)([\w-]{11})/);
        return { tok, list: lm ? lm[1] : null, vid: vm ? vm[1] : null };
    });
    // a playlist id that shows up on several "watch?v=…&list=…" lines means the songs were picked one by one
    const perList = {};
    toks.forEach(x => { if (x.list && x.vid) perList[x.list] = (perList[x.list] || 0) + 1; });

    const items = [], seen = new Set();
    toks.forEach(({ tok, list, vid }) => {
        const realList = list && !list.startsWith('RD') ? list : null;     // "RD…" mixes can't be embedded
        if (realList && !(vid && perList[realList] >= 2)) {
            if (!seen.has(realList)) { seen.add(realList); items.push({ type: 'playlist', id: realList }); }
        } else if (vid) {
            items.push({ type: 'video', id: vid });
        } else if (/^[\w-]{11}$/.test(tok)) {
            items.push({ type: 'video', id: tok });
        } else if (/^(PL|UU|OL|FL|LL)[\w-]{10,}$/.test(tok) && !seen.has(tok)) {
            seen.add(tok); items.push({ type: 'playlist', id: tok });
        }
    });
    return items;
}

// Mix mode: picks a random position, avoiding the tracks played most recently
function komoPickRandom(n, recent) {
    if (n < 2) return 0;
    const k = Math.min(n - 1, Math.max(1, Math.floor(n / 2)));
    const avoid = new Set(recent.slice(-k));
    const pool = [];
    for (let i = 0; i < n; i++) if (!avoid.has(i)) pool.push(i);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : Math.floor(Math.random() * n);
}

// "Autoplay on open" (music settings): on unless it was switched off
function komoAutoplay() { return store.getItem('komo-music-autoplay') !== '0'; }

// Stops everything this dashboard may be playing (also used when a newer build replaces this one)
function stopMedia() {
    ytToken++;
    if (ytCleanup) { ytCleanup(); ytCleanup = null; }
    clearInterval(window.__komoTimers[komoPath + '::yt-progress']);
    if (ytPlayer) { try { ytPlayer.destroy(); } catch (e) {} ytPlayer = null; }
    if (ytEngine) { ytEngine.remove(); ytEngine = null; }
    if (activeAudio) { try { activeAudio.pause(); } catch (e) {} activeAudio = null; }
}

// Playlists are read once and kept in the KOMOREBI_DATA block of this note, one entry per playlist:
//   "komo-youtube-item-<position in the links list>-<playlist id>": ["video 1", "video 2", ...]
const YT_CACHE_PREFIX = 'komo-youtube-item-';

function ytCacheGet(n, id) {
    let ids = store.getJSON(YT_CACHE_PREFIX + n);
    if (Array.isArray(ids) && ids.length) return ids;
    const legacy = `${YT_CACHE_PREFIX}${n}-${id}`;                 // older versions put the playlist id in the key
    const old = store.getJSON(legacy);
    if (Array.isArray(old) && old.length) {
        store.setJSON(YT_CACHE_PREFIX + n, old);
        store.removeItem(legacy);
        return old;
    }
    return null;
}
function ytPrune(used) {
    store.keys().filter(k => k.startsWith(YT_CACHE_PREFIX) && !used.has(k)).forEach(k => store.removeItem(k));
}
// After the links were edited: keep the saved tracks of playlists that are still at the same position
function ytKeepCacheFor(oldText, newText) {
    const a = parseYouTubeLinks(oldText), b = parseYouTubeLinks(newText);
    store.keys().filter(k => k.startsWith(YT_CACHE_PREFIX)).forEach(k => {
        const n = parseInt(k.slice(YT_CACHE_PREFIX.length), 10);
        const x = a[n - 1], y = b[n - 1];
        if (!x || !y || x.type !== 'playlist' || y.type !== 'playlist' || x.id !== y.id) store.removeItem(k);
    });
}

function renderYouTube() {
    const items = parseYouTubeLinks(store.getItem('komo-youtube-links') || '');
    if (!items.length) {
        musicPlayer.createDiv({ cls: 'komo-music-error', text: '⚠ add YouTube links in the music settings' });
        return;
    }
    const myToken = ytToken;
    const PLAYING = 1, BUFFERING = 3, CUED = 5;       // YT.PlayerState values

    // ── controls: above the banner, same look as the local player ──
    const controls = musicPlayer.createDiv({ cls: 'komo-yt-controls' });
    const prevBtn  = controls.createDiv({ cls: 'komo-local-ctrl', text: '⏮' });
    const playBtn  = controls.createDiv({ cls: 'komo-local-ctrl komo-local-ctrl-main', text: '▶' });
    const nextBtn  = controls.createDiv({ cls: 'komo-local-ctrl', text: '⏭' });
    const count    = controls.createDiv({ cls: 'komo-yt-count', text: '…' });

    const progress = musicPlayer.createDiv({ cls: 'komo-local-progress' });
    const fill     = progress.createDiv({ cls: 'komo-local-progress-fill' });

    // ── banner: static thumbnail as background ──
    const banner  = musicPlayer.createDiv({ cls: 'komo-yt-banner' });
    const bg      = banner.createDiv({ cls: 'komo-yt-bg' });
    const caption = banner.createDiv({ cls: 'komo-yt-caption' });
    const titleEl = caption.createDiv({ cls: 'komo-yt-title', text: '' });
    const timeEl  = caption.createDiv({ cls: 'komo-yt-time' });

    // The real player lives in <body>: re-attaching the dashboard never reloads it
    ytEngine = document.body.createDiv({ cls: 'komo-yt-engine' });
    const host = ytEngine.createDiv();

    let queue = [], cur = 0, ready = false, errors = 0, wantPlay = true, thumbId = '';
    const mixOn = () => store.getItem('komo-music-mix') === '1';   // mix mode (settings), read live
    const history = [];                                            // positions played so far (last = current)
    let expanding = false, expandFailed = false, cuedFlag = false;

    const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const isPlaying = () => {
        try { const s = ytPlayer.getPlayerState(); return s === PLAYING || s === BUFFERING; }
        catch (e) { return false; }
    };
    const syncBtn = () => {
        const txt = isPlaying() ? '| |' : '▶';
        if (playBtn.textContent !== txt) playBtn.textContent = txt;
    };

    function showThumb(id) {
        if (!id || id === thumbId) return;
        thumbId = id;
        const hq = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
        const probe = new Image();                      // maxres doesn't exist for every video
        probe.onload  = () => { if (thumbId === id) bg.style.backgroundImage = `url('${probe.naturalWidth > 200 ? probe.src : hq}')`; };
        probe.onerror = () => { if (thumbId === id) bg.style.backgroundImage = `url('${hq}')`; };
        probe.src = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
    }

    function syncUI() {
        syncBtn();
        if (expanding) return;
        let vd = {};
        try { vd = ytPlayer.getVideoData() || {}; } catch (e) {}
        if (vd.video_id) showThumb(vd.video_id);
        if (vd.title) { titleEl.textContent = vd.title; titleEl.title = vd.title; }
        count.textContent = queue.length ? `${mixOn() ? '⤮ ' : ''}${cur + 1} / ${queue.length}` : '…';
    }

    // Mix mode keeps the list exactly as it is and only makes the *transitions* random:
    // the next track is a random one (not one of the last few played)
    function nextPos() {
        if (mixOn() && queue.length > 1) return komoPickRandom(queue.length, history);
        return cur + 1;
    }

    // Plays position i of the list; wraps around at both ends
    function startAt(i, autoplay, back) {
        if (!queue.length) return;
        cur = ((i % queue.length) + queue.length) % queue.length;
        if (!back) { history.push(cur); if (history.length > 300) history.shift(); }
        const id = queue[cur];
        showThumb(id);
        if (autoplay) ytPlayer.loadVideoById(id); else ytPlayer.cueVideoById(id);
        syncUI();
    }

    // ⏮ goes back to the track that was really played before (in mix mode), else to the previous one in the list
    function goPrev() {
        if (mixOn() && history.length > 1) { history.pop(); startAt(history[history.length - 1], true, true); }
        else startAt(cur - 1, true);
    }

    function step(dir) {
        if (!ready || !queue.length) return;
        wantPlay = true;
        if (dir > 0) startAt(nextPos(), true); else goPrev();
    }

    // Reads every video id of a playlist (YouTube itself reports them once the playlist is cued)
    function expandPlaylist(listId) {
        return new Promise(resolve => {
            expanding = true; expandFailed = false; cuedFlag = false;
            let tries = 0;
            try { ytPlayer.cuePlaylist({ list: listId, listType: 'playlist', index: 0 }); }
            catch (e) { expanding = false; resolve([]); return; }
            const iv = setInterval(() => {
                let pl = null;
                try { pl = ytPlayer.getPlaylist(); } catch (e) {}
                const ok = pl && pl.length && (cuedFlag || tries >= 8);
                if (myToken !== ytToken || ok || expandFailed || ++tries > 50) {
                    clearInterval(iv);
                    expanding = false;
                    resolve((ok && myToken === ytToken) ? pl.slice() : []);
                }
            }, 200);
        });
    }

    // Every playlist is read from YouTube only once; later it comes from the KOMOREBI_DATA block
    function cachedQueue() {
        const q = [], used = new Set();
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (it.type === 'video') { q.push(it.id); continue; }
            const ids = ytCacheGet(i + 1, it.id);
            if (!ids) return null;                                  // something isn't saved yet
            used.add(YT_CACHE_PREFIX + (i + 1));
            q.push(...ids);
        }
        ytPrune(used);
        return q;
    }

    async function buildQueue() {
        const q = [], used = new Set();
        let failed = 0;
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (myToken !== ytToken) return null;
            if (it.type === 'video') { q.push(it.id); continue; }

            let ids = ytCacheGet(i + 1, it.id);
            if (!ids) {                                             // first time: read it from YouTube
                titleEl.textContent = 'reading playlist…';
                ids = await expandPlaylist(it.id);
                if (ids.length) store.setJSON(YT_CACHE_PREFIX + (i + 1), ids);
            }
            if (ids.length) { used.add(YT_CACHE_PREFIX + (i + 1)); q.push(...ids); } else failed++;
            count.textContent = `${q.length} tracks…`;
        }
        ytPrune(used);
        if (failed) console.warn(`Komorebi: ${failed} playlist(s) could not be read`);
        return q;
    }

    // Title without waiting for the player (YouTube's public oEmbed, through Obsidian's own request function)
    const titles = (window.__komoYTTitles = window.__komoYTTitles || {});
    async function quickTitle(id) {
        if (id in titles) return titles[id];
        try {
            if (typeof requestUrl !== 'function') return '';
            const r = await requestUrl({ url: `https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json` });
            titles[id] = (r.json && r.json.title) || '';
        } catch (e) { titles[id] = ''; }
        return titles[id];
    }

    prevBtn.addEventListener('click', () => step(-1));
    nextBtn.addEventListener('click', () => step(1));
    playBtn.addEventListener('click', () => {
        if (!ready || !queue.length) return;
        if (isPlaying()) { wantPlay = false; ytPlayer.pauseVideo(); }
        else             { wantPlay = true;  ytPlayer.playVideo(); }
        setTimeout(syncBtn, 150);
    });
    progress.addEventListener('click', (e) => {
        if (!ready) return;
        let d = 0;
        try { d = ytPlayer.getDuration(); } catch (err) {}
        if (d > 0) {
            const r = progress.getBoundingClientRect();
            ytPlayer.seekTo(((e.clientX - r.left) / r.width) * d, true);
        }
    });

    // Everything needed for the first picture is known before the player exists:
    // the saved list gives the queue, so the banner and the title are there immediately
    const pre = cachedQueue();
    if (pre && pre.length) {
        queue = pre;
        cur = mixOn() ? komoPickRandom(queue.length, []) : 0;       // mix mode: random starting point too
        showThumb(queue[cur]);
        count.textContent = `${mixOn() ? '⤮ ' : ''}${cur + 1} / ${queue.length}`;
        const first = queue[cur];
        quickTitle(first).then(tt => { if (tt && thumbId === first && !titleEl.title) { titleEl.textContent = tt; titleEl.title = tt; } });
    } else if (items[0].type === 'video') {
        showThumb(items[0].id);
    }

    // Progress, time and the play/pause icon are read straight from the player twice a second,
    // so the button can never get out of step with what is actually playing
    komoInterval('yt-progress', () => {
        if (!ready || myToken !== ytToken || !banner.isConnected) return;
        syncBtn();
        let t = 0, d = 0;
        try { t = ytPlayer.getCurrentTime(); d = ytPlayer.getDuration(); } catch (e) { return; }
        if (d > 0 && !expanding) {
            fill.style.width = `${(t / d) * 100}%`;
            timeEl.textContent = `${fmt(t)} / ${fmt(d)}`;
        }
        if (queue.length && !titleEl.title) syncUI();
    }, 500);

    komoLoadYT().then(YT => {
        if (myToken !== ytToken) return;
        ytPlayer = new YT.Player(host, {
            width: '100%',
            height: '100%',
            playerVars: { controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, playsinline: 1, rel: 0 },
            events: {
                onReady: async () => {
                    ready = true;
                    if (!queue.length) {                                     // playlists not saved yet (first time only)
                        const q = await buildQueue();
                        if (!q || myToken !== ytToken) return;
                        if (!q.length) { titleEl.textContent = '⚠ no playable tracks found in these links'; return; }
                        queue = q;
                        cur = mixOn() ? komoPickRandom(queue.length, []) : 0;
                    }
                    const auto = komoAutoplay();
                    wantPlay = auto;
                    startAt(cur, auto);                                      // autoplay off → only cued, waits for the play button
                    if (!auto) return;

                    // If the browser blocks autoplay, the first tap/key anywhere starts the music
                    const onGesture = (e) => {
                        stopGesture();
                        if (controls.contains(e.target) || !wantPlay || myToken !== ytToken) return;
                        if (!isPlaying()) { try { ytPlayer.playVideo(); } catch (err) {} }
                    };
                    const stopGesture = () => {
                        document.removeEventListener('pointerdown', onGesture, true);
                        document.removeEventListener('keydown', onGesture, true);
                    };
                    document.addEventListener('pointerdown', onGesture, true);
                    document.addEventListener('keydown', onGesture, true);
                    ytCleanup = stopGesture;

                    setTimeout(() => {
                        if (myToken === ytToken && wantPlay && !isPlaying() && !timeEl.textContent) timeEl.textContent = 'tap to start';
                    }, 2000);
                },
                onStateChange: (e) => {
                    if (myToken !== ytToken) return;
                    if (e.data === CUED && expanding) cuedFlag = true;
                    if (e.data === PLAYING) errors = 0;
                    if (e.data === YT.PlayerState.ENDED && queue.length) startAt(nextPos(), true);   // next track (random in mix mode)
                    syncUI();
                },
                onError: (e) => {
                    if (myToken !== ytToken) return;
                    if (expanding) { expandFailed = true; return; }
                    if (e.data === 153) { titleEl.textContent = '⚠ YouTube refused to embed the player here (error 153)'; return; }
                    if (++errors > 30) { titleEl.textContent = '⚠ none of these videos can be played'; return; }
                    titleEl.textContent = '⚠ skipping an unavailable video…';
                    setTimeout(() => { if (myToken === ytToken) startAt(nextPos(), true); }, 800);
                }
            }
        });
    }).catch(() => { if (myToken === ytToken) titleEl.textContent = '⚠ could not load the YouTube player (offline?)'; });
}

function renderMusicPlayer() {
    stopMedia();
    musicCard.classList.toggle('komo-music-yt', musicMode === 'youtube');
    musicPlayer.innerHTML = '';
    musicPlayer.classList.remove('komo-music-img-mode');

    if (musicMode === 'none') {
        musicPlayer.classList.add('komo-music-img-mode');
        if (musicSource) {
            const bgImage = musicPlayer.createDiv({ cls: 'komo-music-bg-image' });
            bgImage.style.cssText = 'width: 100%; height: 100%; background-size: cover; background-position: center; background-repeat: no-repeat; overflow: hidden; border-radius: 0;';
            
            if (musicSource.startsWith('http')) {
                bgImage.style.backgroundImage = `url('${musicSource}')`;
            } else {
                try {
                    const file = app.vault.getAbstractFileByPath(musicSource);
                    if (file) {
                        const url = app.vault.adapter.getResourcePath(musicSource);
                        bgImage.style.backgroundImage = `url('${url}')`;
                    }
                } catch(e) {}
            }
        } else {
            // No image configured — show placeholder
            const ph = musicPlayer.createDiv({ cls: 'komo-music-ph' });
            ph.createDiv({ cls: 'komo-music-ph-icon', text: '🎵' });
            ph.createDiv({ cls: 'komo-music-ph-hint', text: 'configure your music' });
        }
        return;
    }

    if (musicMode === 'spotify') {
        const savedPlaylists = JSON.parse(store.getItem('komo-spotify-playlists') || '[]');
        
        if (musicSource) {
            const match = musicSource.match(/(playlist|album)\/([a-zA-Z0-9]+)/);
            const spotifyType = match ? match[1] : 'playlist';
            const spotifyId   = match ? match[2] : musicSource;

            const spotifyContainer = musicPlayer.createDiv({ cls: 'komo-spotify-container' });
            
            const iframe = spotifyContainer.createEl('iframe', {
                attr: {
                    src: `https://open.spotify.com/embed/${spotifyType}/${spotifyId}?theme=0`,
                    width: '100%',
                    height: '100%',
                    frameborder: '0',
                    allowtransparency: 'true',
                    allow: 'encrypted-media'
                }
            });
        } else {
            musicPlayer.createDiv({ cls: 'komo-music-error', text: '⚠ no playlist selected' });
        }
        
        if (savedPlaylists.length > 0) {
            const playlistWrap = musicPlayer.createDiv({ cls: 'komo-playlist-wrap' });
            
            savedPlaylists.slice(0, 4).forEach((pl, idx) => {
                const plBtn = playlistWrap.createDiv({ cls: 'komo-playlist-btn' });
                plBtn.textContent = pl.name.slice(0, 10);
                plBtn.title = pl.name;
                plBtn.addEventListener('click', () => {
                    musicSource = pl.url;
                    store.setItem('komo-music-source', musicSource);
                    renderMusicPlayer();
                    new Notice('✅ Playing: ' + pl.name);
                });
            });
        }
    } else if (musicMode === 'youtube') {
        renderYouTube();
    } else if (musicMode === 'local') {
        const localPlayer = musicPlayer.createDiv({ cls: 'komo-local-player' });

        if (musicSource) {
            try {
                const folder = app.vault.getAbstractFileByPath(musicSource);
                if (folder && folder.children) {
                    const audioFiles = folder.children.filter(f => 
                        f.name.toLowerCase().endsWith('.mp3') || 
                        f.name.toLowerCase().endsWith('.wav') ||
                        f.name.toLowerCase().endsWith('.ogg') ||
                        f.name.toLowerCase().endsWith('.m4a')
                    );
                    
                    if (audioFiles.length > 0) {
                        let currentIndex = 0;
                        let isPlaying = false;

                        // mix mode: jumps to a random track, the list itself keeps its order
                        const mixOn = () => store.getItem('komo-music-mix') === '1';
                        const played = [];                                   // positions played so far
                        const nextIdx = () => (mixOn() && audioFiles.length > 1)
                            ? komoPickRandom(audioFiles.length, played)
                            : (currentIndex + 1) % audioFiles.length;

                        const audio = localPlayer.createEl('audio');
                        activeAudio = audio;
                        audio.style.display = 'none';
                        
                        // Track info
                        const infoRow = localPlayer.createDiv({ cls: 'komo-local-info' });
                        infoRow.createDiv({ cls: 'komo-local-icon', text: '♪' });
                        const trackMeta = infoRow.createDiv({ cls: 'komo-local-meta' });
                        const trackName = trackMeta.createDiv({ cls: 'komo-local-name' });
                        const trackTime = trackMeta.createDiv({ cls: 'komo-local-time', text: '0:00 / --:--' });
                        
                        // Progress bar
                        const progressBar = localPlayer.createDiv({ cls: 'komo-local-progress' });
                        const progressFill = progressBar.createDiv({ cls: 'komo-local-progress-fill' });
                        progressBar.addEventListener('click', (e) => {
                            if (audio.duration) {
                                const rect = progressBar.getBoundingClientRect();
                                audio.currentTime = ((e.clientX - rect.left) / rect.width) * audio.duration;
                            }
                        });
                        
                        // Controls
                        const controls = localPlayer.createDiv({ cls: 'komo-local-controls' });
                        const prevBtn = controls.createDiv({ cls: 'komo-local-ctrl', text: '⏮' });
                        const playBtn = controls.createDiv({ cls: 'komo-local-ctrl komo-local-ctrl-main', text: '▶' });
                        const nextBtn = controls.createDiv({ cls: 'komo-local-ctrl', text: '⏭' });
                        const counter = controls.createDiv({ cls: 'komo-local-counter', text: `1 / ${audioFiles.length}` });
                        
                        function fmtTime(s) {
                            const m = Math.floor(s / 60);
                            return `${m}:${String(Math.floor(s % 60)).padStart(2,'0')}`;
                        }
                        
                        audio.addEventListener('timeupdate', () => {
                            if (audio.duration) {
                                progressFill.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
                                trackTime.textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(audio.duration)}`;
                            }
                        });
                        
                        audio.addEventListener('ended', () => playTrack(nextIdx()));
                        
                        const playTrack = (index, fromBack, noPlay) => {
                            currentIndex = index;
                            if (!fromBack) played.push(index);
                            const file = audioFiles[index];
                            audio.src = app.vault.adapter.getResourcePath(file.path);
                            trackName.textContent = file.name.replace(/\.[^/.]+$/, '');
                            trackName.title = trackName.textContent;
                            trackTime.textContent = '0:00 / --:--';
                            progressFill.style.width = '0%';
                            counter.textContent = `${index + 1} / ${audioFiles.length}`;
                            if (noPlay) { playBtn.textContent = '▶'; isPlaying = false; return; }   // loaded, waiting for the play button
                            audio.play()
                                .then(() => { playBtn.textContent = '| |'; isPlaying = true; })
                                .catch(() => { playBtn.textContent = '▶'; isPlaying = false; });
                        };
                        
                        prevBtn.addEventListener('click', () => {
                            if (mixOn() && played.length > 1) { played.pop(); playTrack(played[played.length - 1], true); }
                            else playTrack((currentIndex - 1 + audioFiles.length) % audioFiles.length);
                        });
                        nextBtn.addEventListener('click', () => playTrack(nextIdx()));
                        playBtn.addEventListener('click', () => {
                            if (isPlaying) { audio.pause(); playBtn.textContent = '▶'; isPlaying = false; }
                            else { audio.play().then(() => { playBtn.textContent = '| |'; isPlaying = true; }).catch(() => {}); }
                        });
                        
                        playTrack(mixOn() ? Math.floor(Math.random() * audioFiles.length) : 0, false, !komoAutoplay());   // random starting point in mix mode
                    } else {
                        const err = localPlayer.createDiv({ cls: 'komo-local-empty' });
                        err.createDiv({ cls: 'komo-local-empty-icon', text: '⚠' });
                        err.createDiv({ cls: 'komo-local-empty-text', text: 'no audio files found' });
                    }
                } else {
                    const err = localPlayer.createDiv({ cls: 'komo-local-empty' });
                    err.createDiv({ cls: 'komo-local-empty-icon', text: '⚠' });
                    err.createDiv({ cls: 'komo-local-empty-text', text: 'folder not found' });
                }
            } catch(e) {
                const err = localPlayer.createDiv({ cls: 'komo-local-empty' });
                err.createDiv({ cls: 'komo-local-empty-text', text: '⚠ ' + e.message });
            }
        } else {
            const empty = localPlayer.createDiv({ cls: 'komo-local-empty' });
            empty.createDiv({ cls: 'komo-local-empty-icon', text: '🎧' });
            empty.createDiv({ cls: 'komo-local-empty-text', text: 'select a folder' });
        }
    }
}

function showMusicSettings() {
    const overlay = document.body.createDiv({ cls: 'komo-modal-overlay' });
    const modal = overlay.createDiv({ cls: 'komo-modal' });

    modal.createDiv({ cls: 'komo-modal-title', text: 'music settings' });
    const initialMusicSig = JSON.stringify([musicMode, musicSource, store.getItem('komo-youtube-links') || '']);

    const form = modal.createDiv({ cls: 'komo-card-form' });

    const modeRow = form.createDiv({ cls: 'komo-form-row' });
    modeRow.createEl('label', { text: 'source' });
    const modeSelect = modeRow.createEl('select', { cls: 'komo-modal-search' });
    [
        { value: 'none', label: 'disabled (image/gif)' },
        { value: 'spotify', label: 'spotify' },
        { value: 'youtube', label: 'youtube' },
        { value: 'local', label: 'local music' }
    ].forEach(opt => {
        const option = modeSelect.createEl('option', { text: opt.label, value: opt.value });
        if (opt.value === musicMode) option.selected = true;
    });

    // Source input row - label changes based on mode
    const sourceLabel = form.createDiv({ cls: 'komo-form-row' });
    const sourceLabelText = sourceLabel.createEl('label');
    
    const sourceInputRow = form.createDiv({ cls: 'komo-form-row' });
    sourceInputRow.style.display = 'flex';
    sourceInputRow.style.gap = '10px';
    
    // Inicializar con valor vacío - se llenará según el modo
    let initialSource = '';
    if (musicMode === 'spotify' || musicMode === 'local') {
        initialSource = musicSource;
    }
    
    const sourceInput = sourceInputRow.createEl('input', {
        cls: 'komo-modal-search',
        attr: {
            placeholder: '...',
            value: initialSource,
            style: 'flex: 1;'
        }
    });

    // Folder picker button - ONLY for local mode
    const folderPickerBtn = sourceInputRow.createEl('button', {
        cls: 'komo-modal-btn',
        text: '📁',
        attr: { style: 'padding: 8px 12px; cursor: pointer; display: none;' }
    });
    
    // Spotify playlists section
    const playlistsSection = form.createDiv({ cls: 'komo-playlists-section' });
    const addPlaylistSection = form.createDiv({ cls: 'komo-add-playlist-section' });

    // YouTube links (playlists and single videos can be mixed)
    const ytSection = form.createDiv({ cls: 'komo-form-row' });
    ytSection.createEl('label', { text: 'youtube links — one per line' });
    const ytArea = ytSection.createEl('textarea', {
        cls: 'komo-modal-search',
        attr: { rows: '6', placeholder: 'https://www.youtube.com/playlist?list=...\nhttps://youtu.be/...\nhttps://www.youtube.com/watch?v=...' }
    });
    ytArea.value = store.getItem('komo-youtube-links') || '';
    ytSection.createDiv({ cls: 'komo-yt-hint', text: 'Playlists and single videos can be mixed. They play one after another in this order, then loop. Playlists are read once and remembered in this note.' });
    const ytRefresh = ytSection.createDiv({ cls: 'komo-yt-refresh', text: '↻ re-read playlists' });
    ytRefresh.addEventListener('click', () => {
        store.keys().filter(k => k.startsWith('komo-youtube-item-')).forEach(k => store.removeItem(k));
        new Notice('↻ Playlist cache cleared — they will be read again');
        if (musicMode === 'youtube') renderMusicPlayer();
    });
    ytSection.style.display = 'none';

    // Mix mode (YouTube + local music): random order instead of the list order
    const mixRow = form.createDiv({ cls: 'komo-form-row' });
    const mixLabel = mixRow.createEl('label', { cls: 'komo-switch' });
    const mixInput = mixLabel.createEl('input', { attr: { type: 'checkbox' } });
    mixInput.checked = store.getItem('komo-music-mix') === '1';
    mixLabel.createDiv({ cls: 'komo-switch-track' });
    mixLabel.createEl('span', { cls: 'komo-switch-text', text: 'MIX order' });
    mixRow.createDiv({ cls: 'komo-yt-hint', text: 'Keeps your list as it is, but jumps to a random track each time — the starting track is random too.' });
    mixRow.style.display = 'none';

    // Autoplay on open (YouTube + local music)
    const autoRow = form.createDiv({ cls: 'komo-form-row' });
    const autoLabel = autoRow.createEl('label', { cls: 'komo-switch' });
    const autoInput = autoLabel.createEl('input', { attr: { type: 'checkbox' } });
    autoInput.checked = komoAutoplay();
    autoLabel.createDiv({ cls: 'komo-switch-track' });
    autoLabel.createEl('span', { cls: 'komo-switch-text', text: 'autoplay on open' });
    autoRow.createDiv({ cls: 'komo-yt-hint', text: 'Starts the music as soon as the dashboard opens. Off: it waits until you press play.' });
    autoRow.style.display = 'none';
    
    // Saved playlists data
    let savedPlaylists = JSON.parse(store.getItem('komo-spotify-playlists') || '[]');
    
    // Function to update UI based on selected mode
    function updateModeUI() {
        const currentMode = modeSelect.value;
        const isYT = currentMode === 'youtube';
        sourceLabel.style.display    = isYT ? 'none' : '';
        sourceInputRow.style.display = isYT ? 'none' : 'flex';
        ytSection.style.display      = isYT ? 'flex' : 'none';
        mixRow.style.display         = (isYT || currentMode === 'local') ? 'flex' : 'none';
        autoRow.style.display        = (isYT || currentMode === 'local') ? 'flex' : 'none';

        sourceInput.value = '';

        if (currentMode === 'spotify') {
            sourceLabelText.textContent = 'spotify url:';
            sourceInput.placeholder = 'https://open.spotify.com/playlist/ or /album/...';
            folderPickerBtn.style.display = 'none';
            playlistsSection.style.display = 'block';
            addPlaylistSection.style.display = 'block';
        } else if (currentMode === 'local') {
            sourceLabelText.textContent = 'music folder:';
            sourceInput.placeholder = 'Select a folder...';
            folderPickerBtn.style.display = 'block';
            playlistsSection.style.display = 'none';
            addPlaylistSection.style.display = 'none';
        } else {
            sourceLabelText.textContent = 'image/gif url:';
            sourceInput.placeholder = 'https://example.com/anim.gif or path/to/image.gif';
            folderPickerBtn.style.display = 'none';
            playlistsSection.style.display = 'none';
            addPlaylistSection.style.display = 'none';
        }
        
        renderSavedPlaylists();
    }
    
    // Initial setup
    updateModeUI();
    
    // Listen for mode changes - saves immediately
    modeSelect.addEventListener('change', () => {
        musicMode = modeSelect.value;
        store.setItem('komo-music-mode', musicMode);
        updateModeUI();
    });
    
    // Function to render saved playlists
    function renderSavedPlaylists() {
        playlistsSection.innerHTML = '';
        addPlaylistSection.innerHTML = '';
        
        if (modeSelect.value !== 'spotify') return;
        
        // Saved playlists list
        if (savedPlaylists.length > 0) {
            const plLabel = playlistsSection.createEl('label', { text: 'saved playlists' });
            plLabel.style.display = 'block';
            plLabel.style.marginBottom = '8px';
            
            const playlistsContainer = playlistsSection.createDiv({ cls: 'komo-playlists-container' });
            playlistsContainer.style.cssText = 'max-height: 150px; overflow-y: auto; border: 1px solid var(--komo-border); border-radius: 4px; padding: 8px; margin-bottom: 15px;';
            
            savedPlaylists.forEach((pl, idx) => {
                const plItem = playlistsContainer.createDiv({ cls: 'komo-playlist-item' });
                plItem.style.cssText = 'display: flex; justify-content: space-between; align-items: center; padding: 2px 6px; margin-bottom: 2px; background: var(--komo-bg); border-radius: 4px; cursor: pointer; font-size: 0.7rem;';
                plItem.addEventListener('click', () => {
                    sourceInput.value = pl.url;
                    musicSource = pl.url;
                    store.setItem('komo-music-source', musicSource);
                    new Notice('✅ Playlist loaded: ' + pl.name);
                });
                
                const plName = plItem.createDiv({ text: pl.name });
                plName.style.cssText = 'flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
                
                const plDelete = plItem.createEl('span', { text: '✕' });
                plDelete.style.cssText = 'cursor: pointer; color: #f38ba8; padding: 4px;';
                plDelete.addEventListener('click', (e) => {
                    e.stopPropagation();
                    savedPlaylists.splice(idx, 1);
                    store.setItem('komo-spotify-playlists', JSON.stringify(savedPlaylists));
                    renderSavedPlaylists();
                });
            });
        }
        
        // Add new playlist inputs
        const newPlLabel = addPlaylistSection.createEl('label', { text: 'add new playlist' });
        newPlLabel.style.display = 'block';
        newPlLabel.style.marginBottom = '8px';
        
        const newPlInput = addPlaylistSection.createEl('input', {
            cls: 'komo-modal-search',
            attr: { placeholder: 'Playlist name', style: 'margin-bottom: 8px;' }
        });
        
        const newPlUrl = addPlaylistSection.createEl('input', {
            cls: 'komo-modal-search',
            attr: { placeholder: 'Spotify playlist URL', style: 'margin-bottom: 8px;' }
        });
        
        const addPlBtn = addPlaylistSection.createEl('button', {
            cls: 'komo-modal-btn komo-btn-save',
            text: '+ Add'
        });
        
        addPlBtn.addEventListener('click', () => {
            const name = newPlInput.value.trim();
            const url = newPlUrl.value.trim();
            
            if (!name || !url) {
                new Notice('⚠️ Enter name and URL');
                return;
            }
            
            if (!url.includes('spotify.com/')) {
                new Notice('❌ Invalid Spotify URL');
                return;
            }
            
            if (savedPlaylists.length >= 4) {
                new Notice('⚠️ Max 4 playlists');
                return;
            }
            
            savedPlaylists.push({ name: name.slice(0, 10), url });
            store.setItem('komo-spotify-playlists', JSON.stringify(savedPlaylists));
            new Notice('✅ Playlist saved!');
            newPlInput.value = '';
            newPlUrl.value = '';
            renderSavedPlaylists();
        });
    }

    // Folder picker handler
    folderPickerBtn.addEventListener('click', async () => {
        // Open Obsidian's file picker
        const folders = app.vault.getAllFolders();
        
        // Create a simple folder selection modal
        const folderModal = document.body.createDiv({ cls: 'komo-modal-overlay' });
        const folderContent = folderModal.createDiv({ cls: 'komo-modal' });
        folderContent.style.maxWidth = '400px';
        
        folderContent.createDiv({ cls: 'komo-modal-title', text: 'select music folder' });
        
        const folderList = folderContent.createDiv({ cls: 'komo-folder-list' });
        folderList.style.cssText = 'max-height: 300px; overflow-y: auto; margin: 10px 0;';
        
        // Add root option
        const rootItem = folderList.createDiv({ cls: 'komo-folder-item' });
        rootItem.style.cssText = 'padding: 10px; cursor: pointer; border-bottom: 1px solid var(--komo-border);';
        rootItem.textContent = '📁 Vault Root';
        rootItem.addEventListener('click', () => {
            sourceInput.value = '/';
            folderModal.remove();
        });
        
        // Add all folders
        folders.forEach(folder => {
            const item = folderList.createDiv({ cls: 'komo-folder-item' });
            item.style.cssText = 'padding: 10px; cursor: pointer; border-bottom: 1px solid var(--komo-border);';
            item.textContent = '📁 ' + folder.name;
            item.addEventListener('click', () => {
                sourceInput.value = folder.path;
                folderModal.remove();
            });
            item.addEventListener('mouseover', () => item.style.background = 'var(--komo-hover)');
            item.addEventListener('mouseout', () => item.style.background = 'transparent');
        });
        
        const closeBtn = folderContent.createEl('button', {
            cls: 'komo-modal-btn komo-btn-cancel',
            text: 'cancel'
        });
        closeBtn.style.marginTop = '10px';
        closeBtn.addEventListener('click', () => folderModal.remove());
        
        folderModal.addEventListener('click', e => { if (e.target === folderModal) folderModal.remove(); });
    });

    const btns = modal.createDiv({ cls: 'komo-modal-btns' });
    const cancelBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-cancel', text: 'cancel' });
    const saveBtn = btns.createEl('button', { cls: 'komo-modal-btn komo-btn-save', text: 'save' });

    cancelBtn.addEventListener('click', () => overlay.remove());
    saveBtn.addEventListener('click', () => {
        musicMode = modeSelect.value;
        if (musicMode === 'youtube') {
            const before = store.getItem('komo-youtube-links') || '';
            const after  = ytArea.value.trim();
            if (before !== after) ytKeepCacheFor(before, after);           // saved playlists stay valid where nothing changed
            store.setItem('komo-youtube-links', after);
        } else musicSource = sourceInput.value.trim();
        store.setItem('komo-music-mode', musicMode);
        store.setItem('komo-music-source', musicSource);
        if (mixInput.checked) store.setItem('komo-music-mix', '1'); else store.removeItem('komo-music-mix');
        if (autoInput.checked) store.removeItem('komo-music-autoplay'); else store.setItem('komo-music-autoplay', '0');
        // changing only the mix switch must not restart the music
        const newSig = JSON.stringify([musicMode, musicSource, store.getItem('komo-youtube-links') || '']);
        if (newSig !== initialMusicSig) renderMusicPlayer();
        overlay.remove();
    });

    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

// a previous build of this dashboard (e.g. before the code was edited) may still be playing: stop it first
if (window.__komoStopMedia) { try { window.__komoStopMedia(); } catch (e) {} }
window.__komoStopMedia = stopMedia;

renderMusicPlayer();

komoCache('bottom', wrap);
} catch (err) {
    console.error('Komorebi: render failed', err);
    komoFail(err);
}
```

<!-- KOMOREBI_DATA_START
{
  "version": 1,
  "data": {
    "komo-title": "KOMOREBI",
    "komo-mantra": "notes, thoughts & things that matter",
    "komo-pomo-mode": "focus",
    "komo-pomo-endat": "0",
    "komo-pomo-remaining": "1500",
    "komo-pomo-count": "1",
    "komo-cards": "[{\"id\":1797981560182,\"title\":\"Sports\",\"subtitle\":\"Playing a light exercises\",\"emoji\":\"💪\",\"image\":\"https://bloximages.newyork1.vip.townnews.com/advantagenews.com/content/tncms/assets/v3/editorial/2/43/243f47cf-67d0-468d-acee-479fa5d925bc/6980da4adc338.image.jpg\",\"link\":\"workspaces: Workout\",\"color\":\"#a6e3a1\"},{\"id\":1797981860755,\"title\":\"Quran\",\"subtitle\":\"Reading the Quran\",\"emoji\":\"📔\",\"image\":\"\",\"link\":\"001 Basics/Quran.md\",\"color\":\"#f9e2af\"},{\"id\":1797982066874,\"title\":\"Books\",\"subtitle\":\"Reading and browsing the library\",\"emoji\":\"📚\",\"image\":\"\",\"link\":\"002 Notes/002 Lessons/00-Bases/003 Books.md\",\"color\":\"#89dceb\"},{\"id\":1797982217109,\"title\":\"Learning\",\"subtitle\":\"Focus on learning in a session\",\"emoji\":\"📖\",\"image\":\"https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?q=80&w=1472&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D\",\"link\":\"workspaces: Learn\",\"color\":\"#fab387\"},{\"id\":1797982420595,\"title\":\"Meditation\",\"subtitle\":\"Take your time to resting\",\"emoji\":\"⏳\",\"image\":\"https://chorus.fm/wp-content/uploads/2020/10/time.jpg\",\"link\":\"004 Meta/001 Attach/001 Attach Embedded/Scripts/Timelines.md\",\"color\":\"#f5c2e7\"},{\"id\":1797982923528,\"title\":\"Improving\",\"subtitle\":\"Improve from yourself\",\"emoji\":\"🧗\",\"image\":\"https://images.unsplash.com/photo-1600599067176-1f47e3b6fe47?w=700&auto=format&fit=crop&q=60&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D\",\"link\":\"004 Meta/002 Archive/003 Assets/Categories/Improvement.md\",\"color\":\"#f5c2e7\"}]",
    "komo-habits": "[\"ذكر الله\",\"الرياضة\",\"القراءة\",\"التأمل\"]",
    "komo-music-mode": "youtube",
    "komo-music-source": "",
    "komo-focus": "do the tasks. ------ read azkar.",
    "komo-music-mix": "1",
    "komo-youtube-links": "https://youtube.com/playlist?list=PLnfe4X9-fXnheN2S6RLtgy3fgjyFuf0G4\nhttps://youtu.be/mYojCyS_9UE\nhttps://youtu.be/k7kiftEqqYk\nhttps://youtu.be/1GeF9LxhOpw\nhttps://youtu.be/Hd9pJttm8B0\nhttps://youtu.be/KFViGVvGgrI\nhttps://youtu.be/k2DwCTUgAt4\nhttps://youtu.be/N7aNjTC6gsg\nhttps://youtu.be/301qKonDc4A\nhttps://youtu.be/k2DwCTUgAt4\nhttps://youtu.be/_8LjWDDeSIk\nhttps://youtu.be/er4etgqkZjI",
    "komo-youtube-item-1": ["Js-__CTJ2Qk","2tVl7y_rRBI","aHv6DteTkoI","YSNyYQj8dzU","er4etgqkZjI","4y3o3aN8ilI","ekO7kU8SrVc","3Xvu9jCxj4Y","Whx9h8weG2Y","-ZDG3d4Xs5M","53YFg6rUmoQ","pRJqEeyD1Mg","tVV26npji58","D8K0-lYtL7o","wTK9UmNa1Cg","qdbp-5p7e9Y","gm04ZJqv2XY","AsssXguxY_Y","zygDT-YFrq4","WysZLu5TerA","Cb0lB7FA_Ig","PLish7wDyKU","Ynra5YW9q9w","KFViGVvGgrI","_mXlO2mbNcc","VqbGedIcf1c","WAvyZPEFPGs","f8twDWK8Y8g","dlhIQMWQMwM","gWpPGWVWcQQ","5SYtcKXt2eo","RrH-5PBmo2A","NDhlps_uMwo","mYojCyS_9UE","JiqPYP_betE","BDjSphscwYs"],
    "komo-music-autoplay": "0"
  }
}
KOMOREBI_DATA_END -->
