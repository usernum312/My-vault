---
icon: lucide-search
cssclasses:
  - rtl-everything
  - metadata-clean
  - center-everything
---
###### <span style="display:none; height:-10px;"></span>
```dataviewjs
const {MarkdownRenderer} = require("obsidian"); 
const surahNames = ["الفاتحة","البقرة","آل عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس","هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه","الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم","لقمان","السجدة","الأحزاب","سبأ","فاطر","يس","الصافات","ص","الزمر","غافر","فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق","الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة","الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج","نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبأ","النازعات","عبس","التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد","الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات","القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر","المسد","الإخلاص","الفلق","الناس"]; 
const DATA_PATH = ".obsidian/quran.json"; 

// 1. إعداد الواجهة فوراً لتظهر للمستخدم بدون أي تأخير 
const container = dv.container; 
container.style.direction = "rtl"; 

const bar = document.createElement("div"); 
bar.style.display = "flex"; 
bar.style.gap = "8px"; 
bar.style.marginBottom = "10px"; 
bar.style.flexDirection = "row-reverse"; 

const input = document.createElement("input"); 
input.placeholder = "ابحث في القرآن"; 
input.style.flex = "1"; 
input.style.backgroundColor = "var(--background-secondary)"; 
input.style.border = "1px solid var(--background-modifier-border)"; 
input.style.borderRadius = "0"; 
input.style.padding = "8px 12px"; 
input.style.outline = "none"; 
input.style.setProperty("text-align", "right", "important"); 
input.style.height = "50px";

const btn = document.createElement("button"); 
btn.textContent = "بحث"; 
btn.style.borderRadius = "5px"; 
btn.style.padding = "8px 16px"; 
btn.style.backgroundColor = "var(--interactive-accent)"; 
btn.style.color = "var(--text-normal)"; 
btn.style.border = "1px solid var(--background-modifier-border)"; 
btn.style.cursor = "pointer"; 
btn.style.fontFamily = "inherit"; 
btn.style.fontSize = "inherit"; 
btn.style.transition = "background-color 0.2s"; 
btn.style.height = "50px";

btn.addEventListener("mouseenter", () => { btn.style.backgroundColor = "var(--interactive-hover)"; }); 
btn.addEventListener("mouseleave", () => { btn.style.backgroundColor = "var(--interactive-normal)"; }); 

bar.appendChild(input); 
bar.appendChild(btn); 

const info = document.createElement("div"); 
info.style.marginBottom = "10px"; 
info.style.fontSize = "13px"; 

const results = document.createElement("div"); 

// ربط العناصر بالحاوية مباشرة 
container.appendChild(bar); 
container.appendChild(info); 
container.appendChild(results); 

// 2. دوال تحميل البيانات 
async function fetchQuran(){ 
  const verses = []; 
  const totalPages = 604; 
  for(let p=1; p<=totalPages; p++){ 
    const url = `https://api.quran.com/api/v4/verses/by_page/${p}?words=false&translations=false&fields=text_uthmani,text_imlaei_simple,page_number,verse_key`; 
    const r = await fetch(url); 
    const j = await r.json(); 
    j.verses.forEach(v=>{ 
      const [s,a] = v.verse_key.split(":"); 
      verses.push({ sura: Number(s), ayah: Number(a), page: v.page_number, text: v.text_uthmani, text_simple: v.text_imlaei_simple }); 
    }); 
  } 
  return verses; 
} 

async function loadQuran(){ 
  const exists = await app.vault.adapter.exists(DATA_PATH); 
  if(!exists){ 
    info.textContent = "جاري تحميل القرآن لأول مرة ..."; 
    const data = await fetchQuran(); 
    await app.vault.adapter.write(DATA_PATH, JSON.stringify(data)); 
    info.textContent = ""; 
    return data; 
  } 
  const content = await app.vault.adapter.read(DATA_PATH); 
  return JSON.parse(content); 
} 

function normalizeArabic(text){ 
  if (!text) return "";
  return text 
    .replace(/[\u064B-\u065F]/g,"") 
    .replace(/ٱ/g,"ا") 
    .replace(/إ/g,"ا") 
    .replace(/أ/g,"ا") 
    .replace(/ى/g,"ي") 
    .replace(/ة/g,"ه") 
    .replace(/\s+/g," ") 
    .trim(); 
} 

function highlight(text,word){ 
  const r = new RegExp(word,"gi"); 
  return text.replace(r,'<mark>'+word+'</mark>'); 
} 

// 3. تحميل البيانات في الخلفية وتصفيتها (تجاهل العنصر الخاص برقم الصفحة الأخيرة)
let quran = []; 
loadQuran().then(quranRaw => { 
  if (Array.isArray(quranRaw)) {
    quran = quranRaw
      .filter(v => v && v.text_simple && v.sura) // تصفية الآيات الحقيقية فقط
      .map(v => ({ ...v, norm: normalizeArabic(v.text_simple) })); 
  }
}); 

// 4. منطق البحث 
function runSearch(){ 
  const query = input.value.trim(); 
  if(!query) return; 
  if(quran.length === 0){ 
    info.textContent = "جاري إعداد البيانات، يرجى الانتظار لحظة..."; 
    return; 
  } 
  const norm = normalizeArabic(query); 
  const found = quran.filter(v => v.norm && v.norm.includes(norm)); 
  results.innerHTML = ""; 
  info.textContent = `عدد النتائج: ${found.length}`; 
  if(found.length === 0){ 
    results.innerHTML = ` 
      <div style=" padding:12px; border:1px solid var(--background-modifier-border); border-radius:6px; text-align:center; opacity:0.7; margin-top:10px; "> 
        لم يتم العثور على الآية 
      </div> 
    `; 
    return; 
  } 
  found.forEach(v => { 
    const row = document.createElement("div"); 
    row.style.borderBottom = "1px solid var(--background-modifier-border)"; 
    row.style.padding = "8px"; 
    
    const ayah = document.createElement("div"); 
    ayah.style.fontSize = "18px"; 
    ayah.innerHTML = highlight(v.text, query); 
    
    let vsura = surahNames[v.sura - 1] || ""; 
    const meta = document.createElement("div"); 
    meta.style.fontSize = "12px"; 
    meta.textContent = `• سورة ${vsura} • الآية ${v.ayah} • صفحة ${v.page}`; 
    
    const buttons = document.createElement("div"); 
    buttons.style.marginTop = "5px"; 
    
    const copy = document.createElement("button"); 
    copy.textContent = "نسخ"; 
    copy.onclick = () => navigator.clipboard.writeText(v.text); 
    
    const Save = document.createElement("button"); 
    Save.textContent = "حفظ"; 
    Save.onclick = () => { 
      const file = dv.current().file; 
      const link = `[[warsh.pdf#page=${v.page}|${v.text}]]`; 
      app.vault.append(file, "\n" + link + "\n"); 
    }; 
    
    const go = document.createElement("button"); 
    go.textContent = "انتقل"; 
    go.onclick = () => { 
      const link = `[[warsh.pdf#page=${v.page}|انتقل إلى الصفحة ${v.page} الآية رقم ${v.ayah}]]`; 
      const containerModal = document.createElement('div'); 
      containerModal.style.cssText = ` 
        position: fixed; 
        top: 50%; 
        left: 50%; 
        transform: translate(-50%, -50%); 
        background: var(--background-primary); 
        padding: 20px; 
        border-radius: 8px; 
        box-shadow: 0 4px 20px rgba(0,0,0,0.3); 
        z-index: 1000; 
        max-width: 600px; 
        width: 90%; 
        direction: rtl; 
      `; 
      
      const linkContainer = document.createElement('div'); 
      linkContainer.style.cssText = ` 
        display: flex; 
        align-items: center; 
        padding: 0.75rem; 
        background-color: var(--background-secondary); 
        border-radius: 4px; 
        border: 1px solid var(--background-modifier-border); 
        margin: 10px 0; 
        font-size: 16px; 
        line-height: 1.6; 
      `; 
      
      linkContainer.innerHTML = link.replace(/\[\[(.*?)\]\]/g, (match, content) => { 
        const [target, label] = content.split('|'); 
        return `<a href="#" data-href="${target}" style="color: var(--interactive-accent); text-decoration: none; border-bottom: 1px solid var(--interactive-accent);">${label || target}</a>`; 
      }); 
      
      linkContainer.querySelector('a').addEventListener('click', (e) => { 
        e.preventDefault(); 
        const target = e.target.dataset.href; 
        if (target) { 
          setTimeout(() => {
  app.workspace.openLinkText(target, '', false);
}, 100); 
          containerModal.remove(); 
        } 
      }); 
      
      containerModal.appendChild(linkContainer); 
      
      const closeBtn = document.createElement('button'); 
      closeBtn.textContent = '✕'; 
      closeBtn.style.cssText = ` 
        position: absolute; 
        top: 10px; 
        right: 10px; 
        background: none; 
        border: none; 
        font-size: 20px; 
        cursor: pointer; 
        color: var(--text-muted); 
        padding: 5px 10px; 
      `; 
      closeBtn.onclick = () => containerModal.remove(); 
      containerModal.appendChild(closeBtn); 
      
      document.body.appendChild(containerModal); 
    }; 

    buttons.appendChild(copy); 
    buttons.appendChild(Save); 
    buttons.appendChild(go); 
    row.appendChild(ayah); 
    row.appendChild(meta); 
    row.appendChild(buttons); 
    results.appendChild(row); 
  }); 
} 

btn.onclick = runSearch; 
input.addEventListener("keypress", e => { 
  if(e.key === "Enter") runSearch(); 
});

// المنطق المعدل: يبدأ العداد 5 ثوانٍ فور كتابة أول حرف ولا يتأثر بمواصلة الكتابة
const delays = [5000, 3000, 2000, 1000];
let stepIndex = 0;
let searchTimeout = null;
let isTyping = false;

input.addEventListener("input", () => {
  const val = input.value.trim();
  
  if (val === "") {
    resetDebounce();
    return;
  }
  
  isTyping = true;
  
  if (!searchTimeout) {
    scheduleSearch();
  }
});

function scheduleSearch() {
  const currentDelay = delays[stepIndex];
  
  searchTimeout = setTimeout(() => {
    runSearch();
    searchTimeout = null;
    
    if (isTyping) {
      isTyping = false;
      
      if (stepIndex < delays.length - 1) {
        stepIndex++;
        scheduleSearch();
      }
    } else {
      resetDebounce();
    }
  }, currentDelay);
}

function resetDebounce() {
  clearTimeout(searchTimeout);
  searchTimeout = null;
  stepIndex = 0;
  isTyping = false;
}
```
##### [[Quranic Researcher|نتائج البحث]]
***

[[warsh.pdf#page=199|فَأَعْقَبَهُمْ نِفَاقًا فِى قُلُوبِهِمْ إِلَىٰ يَوْمِ يَلْقَوْنَهُۥ بِمَآ أَخْلَفُوا۟ ٱللَّهَ مَا وَعَدُوهُ وَبِمَا كَانُوا۟ يَكْذِبُونَ]]

[[warsh.pdf#page=519|وَلَقَدْ خَلَقْنَا ٱلْإِنسَـٰنَ وَنَعْلَمُ مَا تُوَسْوِسُ بِهِۦ نَفْسُهُۥ ۖ وَنَحْنُ أَقْرَبُ إِلَيْهِ مِنْ حَبْلِ ٱلْوَرِيدِ]]

[[warsh.pdf#page=499|يَسْمَعُ ءَايَـٰتِ ٱللَّهِ تُتْلَىٰ عَلَيْهِ ثُمَّ يُصِرُّ مُسْتَكْبِرًا كَأَن لَّمْ يَسْمَعْهَا ۖ فَبَشِّرْهُ بِعَذَابٍ أَلِيمٍ]]

[[warsh.pdf#page=319|يَوْمَئِذٍ يَتَّبِعُونَ ٱلدَّاعِىَ لَا عِوَجَ لَهُۥ ۖ وَخَشَعَتِ ٱلْأَصْوَاتُ لِلرَّحْمَـٰنِ فَلَا تَسْمَعُ إِلَّا هَمْسًا]]

[[warsh.pdf#page=111|وَقَالَتِ ٱلْيَهُودُ وَٱلنَّصَـٰرَىٰ نَحْنُ أَبْنَـٰٓؤُا۟ ٱللَّهِ وَأَحِبَّـٰٓؤُهُۥ ۚ قُلْ فَلِمَ يُعَذِّبُكُم بِذُنُوبِكُم]]

[[warsh.pdf#page=348|حَتَّىٰٓ إِذَا جَآءَ أَحَدَهُمُ ٱلْمَوْتُ قَالَ رَبِّ ٱرْجِعُونِ]]

[[warsh.pdf#page=441|قِيلَ ٱدْخُلِ ٱلْجَنَّةَ ۖ قَالَ يَـٰلَيْتَ قَوْمِى يَعْلَمُونَ]]

[[warsh.pdf#page=107|ٱلْيَوْمَ يَئِسَ ٱلَّذِينَ كَفَرُوا۟ مِن دِينِكُمْ فَلَا تَخْشَوْهُمْ وَٱخْشَوْنِ ۚ ٱلْيَوْمَ أَكْمَلْتُ لَكُمْ دِينَكُمْ وَأَتْمَمْتُ عَلَيْكُمْ نِعْمَتِى وَرَضِيتُ لَكُمُ ٱلْإِسْلَـٰمَ دِينًا ۚ]]

[[warsh.pdf#page=70|ثُمَّ أَنزَلَ عَلَيْكُم مِّنۢ بَعْدِ ٱلْغَمِّ أَمَنَةً نُّعَاسًا يَغْشَىٰ طَآئِفَةً مِّنكُمْ ۖ وَطَآئِفَةٌ قَدْ أَهَمَّتْهُمْ أَنفُسُهُمْ يَظُنُّونَ بِٱللَّهِ غَيْرَ ٱلْحَقِّ ظَنَّ ٱلْجَـٰهِلِيَّةِ ۖ يَقُولُونَ هَل لَّنَا مِنَ ٱلْأَمْرِ مِن شَىْءٍ ۗ قُلْ إِنَّ ٱلْأَمْرَ كُلَّهُۥ لِلَّهِ ۗ يُخْفُونَ فِىٓ أَنفُسِهِم مَّا لَا يُبْدُونَ لَكَ ۖ يَقُولُونَ لَوْ كَانَ لَنَا مِنَ ٱلْأَمْرِ شَىْءٌ مَّا قُتِلْنَا هَـٰهُنَا ۗ قُل لَّوْ كُنتُمْ فِى بُيُوتِكُمْ لَبَرَزَ ٱلَّذِينَ كُتِبَ عَلَيْهِمُ ٱلْقَتْلُ إِلَىٰ مَضَاجِعِهِمْ ۖ وَلِيَبْتَلِىَ ٱللَّهُ مَا فِى صُدُورِكُمْ وَلِيُمَحِّصَ مَا فِى قُلُوبِكُمْ ۗ وَٱللَّهُ عَلِيمٌۢ بِذَاتِ ٱلصُّدُورِ]]

[[warsh.pdf#page=523|وَمَا خَلَقْتُ ٱلْجِنَّ وَٱلْإِنسَ إِلَّا لِيَعْبُدُونِ]]

[[warsh.pdf#page=322|مَا يَأْتِيهِم مِّن ذِكْرٍ مِّن رَّبِّهِم مُّحْدَثٍ إِلَّا ٱسْتَمَعُوهُ وَهُمْ يَلْعَبُونَ]]

[[warsh.pdf#page=97|أُو۟لَـٰٓئِكَ مَأْوَىٰهُمْ جَهَنَّمُ وَلَا يَجِدُونَ عَنْهَا مَحِيصًا]]

[[warsh.pdf#page=590|إِنَّ بَطْشَ رَبِّكَ لَشَدِيدٌ]]

[[warsh.pdf#page=559|أَعَدَّ ٱللَّهُ لَهُمْ عَذَابًا شَدِيدًا ۖ فَٱتَّقُوا۟ ٱللَّهَ يَـٰٓأُو۟لِى ٱلْأَلْبَـٰبِ ٱلَّذِينَ ءَامَنُوا۟ ۚ قَدْ أَنزَلَ ٱللَّهُ إِلَيْكُمْ ذِكْرًا]]

[[warsh.pdf#page=129|وَهُوَ ٱلْقَاهِرُ فَوْقَ عِبَادِهِۦ ۚ وَهُوَ ٱلْحَكِيمُ ٱلْخَبِيرُ]]

[[warsh.pdf#page=314|إِذْ تَمْشِىٓ أُخْتُكَ فَتَقُولُ هَلْ أَدُلُّكُمْ عَلَىٰ مَن يَكْفُلُهُۥ ۖ فَرَجَعْنَـٰكَ إِلَىٰٓ أُمِّكَ كَىْ تَقَرَّ عَيْنُهَا وَلَا تَحْزَنَ ۚ وَقَتَلْتَ نَفْسًا فَنَجَّيْنَـٰكَ مِنَ ٱلْغَمِّ وَفَتَنَّـٰكَ فُتُونًا ۚ فَلَبِثْتَ سِنِينَ فِىٓ أَهْلِ مَدْيَنَ ثُمَّ جِئْتَ عَلَىٰ قَدَرٍ يَـٰمُوسَىٰ]]

[[warsh.pdf#page=286|ذَٰلِكَ مِمَّآ أَوْحَىٰٓ إِلَيْكَ رَبُّكَ مِنَ ٱلْحِكْمَةِ ۗ وَلَا تَجْعَلْ مَعَ ٱللَّهِ إِلَـٰهًا ءَاخَرَ فَتُلْقَىٰ فِى جَهَنَّمَ مَلُومًا مَّدْحُورًا]]

[[warsh.pdf#page=346|وَٱلَّذِينَ يُؤْتُونَ مَآ ءَاتَوا۟ وَّقُلُوبُهُمْ وَجِلَةٌ أَنَّهُمْ إِلَىٰ رَبِّهِمْ رَٰجِعُونَ]]

[[warsh.pdf#page=17|بَلَىٰ مَنْ أَسْلَمَ وَجْهَهُۥ لِلَّهِ وَهُوَ مُحْسِنٌ فَلَهُۥٓ أَجْرُهُۥ عِندَ رَبِّهِۦ وَلَا خَوْفٌ عَلَيْهِمْ وَلَا هُمْ يَحْزَنُونَ]]

[[warsh.pdf#page=574|وَٱذْكُرِ ٱسْمَ رَبِّكَ وَتَبَتَّلْ إِلَيْهِ تَبْتِيلًا]]

[[warsh.pdf#page=321|قَالَ كَذَٰلِكَ أَتَتْكَ ءَايَـٰتُنَا فَنَسِيتَهَا ۖ وَكَذَٰلِكَ ٱلْيَوْمَ تُنسَىٰ]]
