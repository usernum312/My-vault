---
Main Categories:
  - Programing
Categories:
  - "[[Technical Doc's|Technical Doc's]]"
  - "[[Tool|Tool]]"
icon: lucide-asterisk-square
---
# بناء تطبيق أندرويد (APK) من الهاتف

دليل لمشاريع Cordova، دون كمبيوتر، باستخدام GitHub Actions. البناء يتم على خوادم GitHub، فلا تحتاج إلى تثبيت JDK أو Android SDK.

## قبل البدأ

- حساب على GitHub ومتصفح على الهاتف. إن لم تظهر بعض الأزرار، فعّل خيار «موقع سطح المكتب» في المتصفح.
- مشروع Cordova: ملف `config.xml` وملف `package.json` ومجلد `www` في أعلى المستودع.

## 1. رفع المشروع

1. أنشئ مستودعاً جديداً (New repository)، وفعّل إضافة ملف README.
2. أضف ملفاتك من **Add file** ثم **Upload files**، أو أنشئها من **Create new file**. كتابة `www/index.html` في خانة الاسم تنشئ المجلد تلقائياً.
3. لا ترفع مجلدي `node_modules` و `platforms`.

إذا تعذر رفع المجلدات من الهاتف، ارفع المشروع مضغوطاً (ZIP) داخل Codespaces، ثم فك الضغط واحفظ التغييرات:

```bash
unzip project.zip
rm project.zip
git add .
git commit -m "add project"
git push
```

تأكد بعد فك الضغط أن `config.xml` في أعلى المستودع وليس داخل مجلد فرعي.

## 2. إنشاء ملف البناء

اختر **Add file** ثم **Create new file**، واكتب المسار `.github/workflows/build.yml`، ثم الصق:

```yaml
name: Build APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5

      - uses: actions/setup-java@v5
        with:
          distribution: zulu
          java-version: '17'

      - uses: actions/setup-node@v5
        with:
          node-version: '22'

      - run: npm install -g cordova
      - run: npm install
      - run: npm run build --if-present

      - name: Add Android platform
        run: '[ -d platforms/android ] || cordova platform add android'

      - run: cordova build android --debug

      - uses: actions/upload-artifact@v6
        with:
          name: app-apk
          path: platforms/android/app/build/outputs/apk/debug/app-debug.apk
```

احفظ الملف بزر **Commit changes**.

## 3. تشغيل البناء

يبدأ البناء تلقائياً عند كل حفظ في الفرع `main` أو `master`. ولتشغيله يدوياً: **Actions** ثم **Build APK** ثم **Run workflow**.

## 4. تحميل التطبيق وتثبيته

1. افتح **Actions** واضغط على أحدث تشغيل.
2. بعد ظهور العلامة الخضراء، انزل إلى **Artifacts** وحمّل `app-apk`.
3. فك الضغط لتجد `app-debug.apk`.
4. افتح الملف، واسمح للتطبيق الذي فتحته به (المتصفح أو مدير الملفات) بتثبيت التطبيقات غير المعروفة.

**تحديث التطبيق:** كل بناء بهذا الملف يوقّع التطبيق غالباً بمفتاح تجريبي جديد، فيرفض الهاتف التثبيت فوق النسخة القديمة. احذف القديمة أولاً، وانتبه أن الحذف يمسح بياناتها. الحل الدائم هو التوقيع بمفتاح ثابت.