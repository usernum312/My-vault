---
icon: lucide-message-square-quote
cssclasses:
  - Amiri-Font
---
```dataviewjs
const quotes = [
  // آيات قرآنية
  { type: "قرآني", text: "إِنَّ اللَّهَ مَعَ الصَّابِرِينَ", reference: "56 الذاريات" },
  { type: "قرآني", text: "وَمَا خَلَقْتُ ٱلْجِنَّ وَٱلْإِنسَ إِلَّا لِيَعْبُدُونِ", reference: "البقرة 153" },
  { type: "قرآني", text: "وَمَنْ يَتَّقِ اللَّهَ يَجْعَلْ لَهُ مَخْرَجًا", reference: "الطلاق 2" },
  { type: "قرآني", text: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ", reference: "البقرة 201" },
  { type: "قرآني", text: "إِنَّ عَذَابَ رَبِّهِمْ غَيْرُ مَأْمُونٍ", reference: "المعارج 28" },
  { type: "قرآني", text: "مَن كَانَ يُرِيدُ ٱلْحَيَوٰةَ ٱلدُّنْيَا وَزِينَتَهَا نُوفِّ إِلَيْهِمْ أَعْمَـٰلَهُمْ فِيهَا وَهُمْ فِيهَا لَا يُبْخَسُونَ ۝ أُو۟لَـٰٓئِكَ ٱلَّذِينَ لَيْسَ لَهُمْ فِى ٱلْـَٔاخِرَةِ إِلَّا ٱلنَّارُ ۖ وَحَبِطَ مَا صَنَعُوا۟ فِيهَا وَبَـٰطِلٌ مَّا كَانُوا۟ يَعْمَلُونَ", reference: "الذاريات 15-16"  },
  { type: "قرآني", text: "أَفَبِهَذَا الْحَدِيثِ أَنْتُمْ مُدْهِنُونَ", reference: "الواقعة 84" },
  { type: "قرآني", text: "فَأَمَّا مَن طَغَىٰ فَإِنَّ ٱلْجَحِيمَ هِىَ ٱلْمَأْوَىٰ وَأَمَّا مَنْ خَافَ مَقَامَ رَبِّهِۦ وَنَهَى ٱالنَّفْسَ عَنِ ٱلْهَوَىٰ فَإِنَّ ٱلْجَنَّةَ هِىَ ٱلْمَأْوَىٰ", reference: "النازعات 37 - 40" },
  { type: "قرآني", text: "وَٱسْتَغْفِرُوا۟ رَبَّكُمْ ثُمَّ تُوبُوٓا۟ إِلَيْهِ ۚ إِنَّ رَبِّى رَحِيمٌ وَدُودٌ", reference: "هود 90" },
  { type: "قرآني", text: "وَكَذَٰلِكَ أَخْذُ رَبِّكَ إِذَآ أَخَذَ ٱلْقُرَىٰ وَهِىَ ظَـٰلِمَةٌ ۚ إِنَّ أَخْذَهُۥٓ أَلِيمٌ شَدِيدٌ", reference: "هود 102" },
  { type: "قرآني", text: "ءَاخِذِينَ مَآ ءَاتَىٰهُمْ رَبُّهُمْ ۚ إِنَّهُمْ كَانُوا۟ قَبْلَ ذَٰلِكَ مُحْسِنِينَ", reference: "الذاريات 16" },
  { type: "قرآني", text: "فَأَصَابَهُمْ سَيِّـَٔاتُ مَا عَمِلُوا۟ وَحَاقَ بِهِم مَّا كَانُوا۟ بِهِۦ يَسْتَهْزِءُونَ", reference: "النحل 34" },
  { type: "قرآني", text: "أَفَرَءَيْتَ مَنِ ٱتَّخَذَ إِلَـٰهَهُۥ هَوَىٰهُ وَأَضَلَّهُ ٱللَّهُ عَلَىٰ عِلْمٍ وَخَتَمَ عَلَىٰ سَمْعِهِۦ وَقَلْبِهِۦ وَجَعَلَ عَلَىٰ بَصَرِهِۦ غِشَـٰوَةً فَمَن يَهْدِيهِ مِنۢ بَعْدِ ٱللَّهِ ۚ أَفَلَا تَذَكَّرُونَ", reference: "الجاثية 22" },
  { type: "قرآني", text: "وَمَن يَعْشُ عَن ذِكْرِ ٱلرَّحْمَـٰنِ نُقَيِّضْ لَهُۥ شَيْطَـٰنًا فَهُوَ لَهُۥ قَرِينٌ", reference: "الزخرف 35" },
  { type: "قرآني", text: "رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً ۚ إِنَّكَ أَنتَ ٱلْوَهَّابُ", reference: "آل عمران 8" },
  { type: "قرآني", text: "فَكَيْفَ إِذَا جَمَعْنَـٰهُمْ لِيَوْمٍ لَّا رَيْبَ فِيهِ وَوُفِّيَتْ كُلُّ نَفْسٍ مَّا كَسَبَتْ وَهُمْ لَا يُظْلَمُونَ", reference: "آل عمران 25" },
  //{ type: "قرآني", text: "", reference: "" },
  //{ type: "قرآني", text: "", reference: "" },

  // أحاديث نبوية
  { type: "نبوي", text: 'ففزع رسول الله ﷺ، فبدر بين يدي أصحابه مسرعًا حتى انتهى إلى القبر، فجثا على ركبتيه، فاستقبلتُه من بين يديه لأنظر ما يصنع. فبكى حتّى بلّ الثرى من دموعه، ثم أقبل علينا، فقال: "أيْ إخواني، لمثل هذا اليوم فأعِدّوا"', reference: "الترمذي" },
  { type: "نبوي", text: "اتَّقِ اللَّهَ حَيْثُمَا كُنْتَ، وَأَتْبِعِ السَّيئَةَ الْحَسَنَةَ تَمْحُهَا، وَخَالِقِ النَّاسَ بِخُلُقٍ حَسَنٍ", reference: "الترمذي" },
  { type: "نبوي", text: "لا يَزَالُ قَوْمٌ يَتَأَخَّرُونَ حَتَّى يُؤَخِّرَهُمْ اللَّهُ", reference: "مسلم" },
  { type: "نبوي", text: "لو تَعلَمونَ ما أعلَمُ لَضَحِكتُم قَليلًا ولَبَكَيتُم كَثيرًا", reference: "مسلم" },
  { type: "نبوي", text: "أَلَا وإنِّي فَرَطُكم على الحَوْضِ، أَنظُرُكم، وإنِّي مُكاثِرٌ بكم الأُمَمَ، فلا تُسَوِّدوا وَجْهي، أَلَا وقد رَأيْتُموني وسَمِعْتُم مِنِّي، وستُسأَلونَ عنِّي، فمَن كَذَبَ علَيَّ فلْيَتَبوَّأْ مَقعَدَه مِن النَّارِ، أَلَا وإنِّي مُسْتَنقِذٌ رِجالًا أو إناثًا، ومُسْتنقَذٌ منِّي آخَرونَ، فأَقولُ: يا رَبِّ، أصْحابي! فيُقالُ: إنَّك لا تَدْري ما أَحدَثوا بَعْدَك", reference: "الصحيحين" },
  //{ type: "نبوي", text: "", reference: "" },
  //{ type: "نبوي", text: "", reference: "" },

  // آثار الصالحين
  { type: "أثر", text: "مَنْ أَكْثَرَ مِنْ ذِكْرِ اللَّهِ أَحَبَّهُ اللَّهُ", reference: "ابن القيم" },
  { type: "أثر", text: "رِضَا النَّاسِ غَايَةٌ لَا تُدْرَكُ، فَعَلَيْكَ بِمَا يُقَرِّبُكَ إِلَى اللَّهِ", reference: "الحسن البصري" },
  { type: "أثر", text: "يَا ابْنَ آدَمَ، إِنَّمَا أَنْتَ أَيَّامٌ، إِذَا ذَهَبَ يَوْمٌ ذَهَبَ بَعْضُكَ", reference: "الحسن البصري" },
  { type: "أثر", text: "مَا نَدِمْتُ عَلَى شَيْءٍ نَدَمِي عَلَى يَوْمٍ غَرَبَتْ شَمْسُهُ، نَقَصَ فِيهِ أَجَلِي، وَلَمْ يَزْدَدْ فِيهِ عَمَلِي", reference: "الحسن البصري" },
  { type: "أثر", text: "ابْنَ آدَمَ، نَهَارُكَ ضَيْفُكَ فَأَحْسِنْ إِلَيْهِ، فَإِنَّكَ إِنْ أَحْسَنْتَ إِلَيْهِ ارْتَحَلَ بِحَمْدِكَ، وَإِنْ أَسَأْتَ إِلَيْهِ ارْتَحَلَ بِذَمِّكَ، وَكَذَلِكَ لَيْلَتُكَ", reference: "الحسن البصري" },
  //{ type: "أثر", text: "", reference: "" },
  //{ type: "أثر", text: "", reference: "" },
];

function beautifyQuotes(text) { return text.replace(/"([^"]*)"/g, '”$1“'); }

/* Fixed Quotes code:
const sessionKey = "active_quote_index";
let randomIndex;

if (sessionStorage.getItem(sessionKey) !== null) {
  randomIndex = parseInt(sessionStorage.getItem(sessionKey), 10);
} else {
  randomIndex = Math.floor(Math.random() * quotes.length);
  sessionStorage.setItem(sessionKey, randomIndex);
}
*/
let randomIndex = Math.floor(Math.random() * quotes.length);

const selected = quotes[randomIndex] || quotes[0];

let displayText = "";
if (selected.type === "قرآني") {
  displayText = `﴿ ${selected.text} ﴾`;
} else if (selected.type === "نبوي") {
  displayText = `« ${beautifyQuotes(selected.text)} »`;
} else if (selected.type === "أثر") {
  displayText = `” ${selected.text} “`;
} else {
  displayText = selected.text;
}

var fullText = "";
if (selected.type === "نبوي") {
  fullText = selected.reference ? `${displayText}<br><span style="font-size: 0.8em; color: #667eea67;">— <a href="obsidian://open?vault=My-vault&file=002%20Notes%2F003%20Pocket%20Notes%2FQuotes%20as%20images" style="color: inherit; text-decoration: none;">رواه ${selected.reference}</a></span>` : displayText; 
} else if (selected.type === "قرآني") {
  let ref_arr = selected.reference.split(" ");
  let ayy_num = ref_arr[1];
  let showing = selected.reference.replace(ayy_num, `الآية ${ayy_num}`);
  fullText = selected.reference ? `${displayText}<br><span style="font-size: 0.8em; color: #667eea67;">— <a href="obsidian://open?vault=My-vault&file=001%20Basics%2FQuran" style="color: inherit; text-decoration: none;">سورة ${showing}</a></span>` : displayText; 
} else {
  fullText = selected.reference ? `${displayText}<br><span style="font-size: 0.8em; color: #667eea67;">— <a href="obsidian://open?vault=My-vault&file=002%20Notes%2F003%20Pocket%20Notes%2FQuotes%20as%20images" style="color: inherit; text-decoration: none;">${selected.reference}</a></span>` : displayText;
}

const container = dv.container;
container.empty();

// 1. إنشاء البطاقة
const card = document.createElement("div");
card.style.cssText = "direction: rtl; text-align: center; padding: 20px; border-radius: 15px; background: linear-gradient(135deg, rgba(102, 126, 234, 0.12), rgba(118, 75, 162, 0.12)); backdrop-filter: blur(5px); width:100%; box-sizing: border-box !important; margin: 0px !important;";
card.innerHTML = `<span style="font-size: 1.5em; color: #667eea; font-weight: 600; display: inline-block; line-height: 1.5;">${fullText}</span>`;

container.appendChild(card);


// 2. حقن CSS يفرض الارتفاع التلقائي بشكل مباشر ودائم
document.getElementById("fix-dataview-height-style")?.remove();
const styleId = "fix-dataview-height-style-v2";
if (!document.getElementById(styleId)) {
  const styleEl = document.createElement("style");
  styleEl.id = styleId;
  styleEl.innerHTML = `
    .block-language-dataviewjs,
    .cm-embed-block:has(.block-language-dataviewjs),
    .cm-embed-block:has(.block-language-dataviewjs) > div,
    .cm-line:has(.block-language-dataviewjs),
    .markdown-preview-section:has(.block-language-dataviewjs),
    .markdown-preview-section > div:has(.block-language-dataviewjs),
    .el-pre:has(.block-language-dataviewjs) {
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      padding-bottom: 0px !important;
      margin-bottom: 0px !important;
      overflow: visible !important;
    }
  `;
  document.head.appendChild(styleEl);
}

// 3. إعادة ضبط الارتفاع + إجبار CodeMirror على إعادة القياس
const findEmbed = () => container.closest(".cm-embed-block");

const findCM = () => {
  try {
    const leaf = app.workspace.getLeavesOfType("markdown")
      .find(l => l.view?.containerEl?.contains(container));
    return leaf?.view?.editor?.cm ?? null;
  } catch (e) { return null; }
};

let rafId = 0;
let timers = [];
let busy = false;
let lastH = "";

const resetNow = () => {
  if (!container.isConnected || busy) return;
  busy = true;
  const embed = findEmbed();
  const h = Math.ceil(card.getBoundingClientRect().height) + "px";
  lastH = h;
  if (embed && embed.contains(card)) {
    let el = card.parentElement;
    while (el && embed.contains(el)) {
      el.style.setProperty("height", h, "important");
      el.style.setProperty("min-height", "0", "important");
      el.style.setProperty("max-height", "none", "important");
      if (el === embed) break;
      el = el.parentElement;
    }
  }
  const section = container.closest(".markdown-preview-section");
  if (section) {
    let el = container;
    while (el && section.contains(el)) {
      el.style.setProperty("height", "auto", "important");
      el.style.setProperty("min-height", "0", "important");
      if (el === section) break;
      el = el.parentElement;
    }
    try {
      const leaf = app.workspace.getLeavesOfType("markdown")
        .find(l => l.view?.containerEl?.contains(container));
      leaf?.view?.previewMode?.renderer?.onResize?.();
    } catch (e) {}
  }
  const cm = findCM();
  if (cm?.requestMeasure) cm.requestMeasure();
  requestAnimationFrame(() => { busy = false; });
};

const safeResetHeight = () => {
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(resetNow);
  timers.forEach(clearTimeout);
  timers = [120, 400].map(d => setTimeout(resetNow, d));
};

// 4. مراقبة الحجم: البطاقة + الحاوية (الحاوية يتغير عرضها مع عرض اللوح)
const ro = new ResizeObserver(safeResetHeight);
ro.observe(card);
ro.observe(container);

// 5. حارس الـ style: يُربط بشكل متأخر لأن cm-embed-block قد لا يكون موجودًا وقت تنفيذ السكربت
let styleObserver = null;
let tries = 0;
const attachGuard = () => {
  const embed = findEmbed();
  if (!embed) {
    if (container.isConnected !== false && tries++ < 120) requestAnimationFrame(attachGuard);
    return;
  }
  styleObserver = new MutationObserver(() => {
    if (embed.style.height !== lastH) safeResetHeight();
  });
  styleObserver.observe(embed, { attributes: true, attributeFilter: ["style"] });
  safeResetHeight();
};
attachGuard();

// 6. أحداث النافذة والتدوير والانتقالات (مرة واحدة فقط)
const onTransitionEnd = (e) => {
  if (e.target instanceof Element && (e.target.closest(".workspace") || e.target.closest(".mod-sidedock"))) {
    safeResetHeight();
  }
};
window.addEventListener("resize", safeResetHeight);
window.addEventListener("orientationchange", safeResetHeight);
document.addEventListener("transitionend", onTransitionEnd);
window.screen?.orientation?.addEventListener("change", safeResetHeight);

// 7. تنظيف كل شيء عند إعادة رسم البلوك (لمنع تراكم المراقبات)
dv.component.register(() => {
  ro.disconnect();
  styleObserver?.disconnect();
  cancelAnimationFrame(rafId);
  timers.forEach(clearTimeout);
  window.removeEventListener("resize", safeResetHeight);
  window.removeEventListener("orientationchange", safeResetHeight);
  document.removeEventListener("transitionend", onTransitionEnd);
  window.screen?.orientation?.removeEventListener("change", safeResetHeight);
});
```