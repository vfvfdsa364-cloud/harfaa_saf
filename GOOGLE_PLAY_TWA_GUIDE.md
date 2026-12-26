# خطة إنقاذ مفاتيح التوقيع وبناء Native Android AAB لتطبيق حرفة HARFAA

هذا الدليل يوضح الخطوات الآمنة لتحديث تطبيق **حرفة** المنشور على **Google Play Console** باستخدام مشروع **Native Android** (`/android`) دون خسارة هوية التطبيق أو المستخدمين أو بيانات الخادم.

---

## أولاً: التحقق من مطابقة مفتاح الرفع (Upload Key) قبل بناء AAB

1. افتح **Google Play Console** ← اختر تطبيق حرفة ← **Setup / Test and release** ← **App integrity** ← **App signing**.
2. انسخ القيمتين التاليتين للمقارنة:
   - **App signing key certificate (SHA-256)** ← هذه شهادة جوجل النهائية (تُوضع في `public/.well-known/assetlinks.json` وفي Firebase Console).
   - **Upload key certificate (SHA-1 و SHA-256)** ← هذه شهادة مفتاح الرفع المسموح له برفع `.aab`.
3. على جهازك (في Terminal داخل Android Studio)، افحص بصمة ملف `.jks` أو `.keystore` الذي لديك عبر الأمر:
   ```bash
   keytool -list -v -keystore path/to/your-key.jks -alias your_alias
   ```
4. قارن بصمة **SHA-1 / SHA-256** الناتجة مع **Upload key certificate** في Play Console:
   - **إذا تطابقتا:** استخدم نفس ملف `.jks` القديم مباشرة لبناء `.aab`، ولا تطلب أي Reset.
   - **إذا اختلفتا (بسبب إنشاء Keystore جديد في Android Studio وفقدان القديم):**
     1. استخرج الشهادة العامة فقط بصيغة `.pem` (بدون كشف المفتاح الخاص):
        ```bash
        keytool -export -rfc -keystore path/to/new-key.jks -alias your_alias -file upload_certificate.pem
        ```
     2. من صفحة **App integrity** في Play Console، اضغط **Request upload key reset**.
     3. ارفع ملف `upload_certificate.pem` فقط، وانتظر موافقة Google Play (عادةً خلال 48 ساعة).
     4. بعدها سيصبح المفتاح الجديد هو **Upload Key** الرسمي مع بقاء **App Signing Key** وهوية التطبيق كما هي.

---

## ثانياً: اسم الحزمة المؤكد في Google Play Console

- تم تأكيد اسم الحزمة الرسمي المنشور في Google Play Console ومطابقة المشروع عليه:
  `applicationId = "com.harfaa.twa.app"` (في `android/app/build.gradle`) مع إبقاء `namespace = "com.harfaa.app"` للأكواد الداخلية.
- وتم توثيق بصمة **Play App Signing SHA-256** المعتمدة (`5C:47:00:18:...`) في `public/.well-known/assetlinks.json`.
- **ملاحظة Firebase المهمة:** عند إضافة/تحديث ملف `android/app/google-services.json` من Firebase Console، تأكد من تسجيل تطبيق Android في Firebase بمعرّف الحزمة **`com.harfaa.twa.app`** وإضافة بصمة `SHA-256` نفسها في إعدادات التطبيق بـ Firebase.

---

## ثالثاً: بناء حزمة المتجر Native Android (.aab) بأمان

1. تأكد من وجود ملف `google-services.json` داخل `android/app/` (لتفعيل إشعارات FCM).
2. اختر إحدى الطريقتين للتوقيع الآمن:
   - **عبر واجهة Android Studio:**
     `Build` ← `Generate Signed App Bundle / APK...` ← اختر **Android App Bundle** ← حدد ملف `.jks` المعتمد وكلمة المرور والـ Alias ← اختر `release` ← اضغط **Create**.
   - **أو عبر `keystore.properties` محلياً:**
     انسخ `android/keystore.properties.example` إلى `android/keystore.properties`، وضع مسار المفتاح وكلمات المرور محلياً (الملف مستبعد من Git تلقائياً)، ثم نفذ:
     ```bash
     cd android
     ./gradlew :app:bundleRelease
     ```
3. ستجد ملف المتجر في:
   `android/app/build/outputs/bundle/release/app-release.aab`

---

## رابعاً: النشر على مسار الاختبار المغلق (Closed Testing) وليس الداخلي

- لا ترفع الحزمة إلى مسار **Internal testing** إذا كنت تستخدم **Testers Community**.
- ارفع حزمة `.aab` إلى **Closed testing (الاختبار المغلق)**، وحدد **جميع البلدان**، وأضف مجموعة جوجل:
  `testers-community@googlegroups.com`
- بعد اعتماد التغييرات في Play Console، انسخ رابط `Join on the web` (`https://play.google.com/apps/testing/...`) وقدمه لمجتمع المختبرين.
