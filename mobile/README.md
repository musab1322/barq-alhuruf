# تطبيق ألعاب نوى (أندرويد، آيفون، هواوي)

غلاف [Capacitor 9](https://capacitorjs.com) يعرض الموقع الحي ويضيف ما لا يقدر عليه المتصفح: أيقونة وشاشة بداية، زر الرجوع، المشاركة، الاهتزاز، فتح روابط الدعوات داخل التطبيق، وصفحة عند انقطاع الإنترنت. الجزء المقابل في الموقع هو `lib/nawa/native.ts`.

- **تعديل الألعاب أو الصفحات** يصل التطبيق مع نشر الموقع، بدون نسخة جديدة في المتاجر.
- **تعديل مجلد `mobile/`** (الأيقونة، الصلاحيات، النطاق) يحتاج نسخة جديدة.
- هواوي يأخذ نفس APK أندرويد. التطبيق لا يستخدم خدمات Google، فيعمل على أجهزة هواوي التي بدونها. أجهزة HarmonyOS 5 داخل الصين لا تشغّل تطبيقات أندرويد.

## البناء
لا يحتاج جهاز Mac. يبني GitHub Actions (`.github/workflows/mobile.yml`):
- كل طلب دمج يمس التطبيق: بناء واختبار في محاكي أندرويد ومحاكي آيفون، مع صور الشاشة.
- وسم `app-v1.0`: ملف AAB لجوجل، وAPK لهواوي، ورفع نسخة آيفون إلى TestFlight.

| السر في GitHub | من أين |
|---|---|
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` | مفتاح توقيع باسم `nawa`. **احتفظ بنسخة منه**: هواوي لا تقبل تحديثاً بمفتاح آخر |
| `APPLE_TEAM_ID` | صفحة Membership في حساب آبل للمطورين |
| `APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID` | App Store Connect ثم Users and Access ثم Integrations، بصلاحية Admin |

إنشاء مفتاح أندرويد: `keytool -genkeypair -keystore nawa.jks -alias nawa -keyalg RSA -keysize 4096 -validity 10000`

متغيرات الخادم في CranL حتى تفتح الروابط التطبيق: `APPLE_TEAM_ID`، و`ANDROID_CERT_SHA256` (بصمة مفتاح التوقيع من Play Console، وبصمة مفتاحك لهواوي، بينهما فاصلة).

## قبل أول نشر
1. **النطاق.** حساب اللاعب محفوظ على نطاق الموقع، فتغييره بعد النشر يُخرج اللاعبين من حساباتهم. اختر النطاق النهائي أولاً، ثم غيّره في `capacitor.config.ts` و`www/offline.html` و`android/app/build.gradle` و`ios/App/App/App.entitlements`.
2. **المعرّف** `com.nawagames.app` لا يتغير بعد النشر. مكانه أيضاً `APP_ID` في `server.mjs`.
3. جرّب على جوال هواوي حقيقي: يحتاج محرك عرض بإصدار Chrome 111 أو أحدث، وإلا يعرض التطبيق رسالة تحديث.

نصوص المتاجر وإجابات الاستبيانات في `store/listing.md`.
