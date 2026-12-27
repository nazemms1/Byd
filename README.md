# مركز تشخيص BYD Seal 05

تطبيق ويب عربي يقرأ السيارة عبر قارئ ELM327 BLE: فحص شامل للأنظمة، قراءات حية، إحصاءات يومية، وقود، صيانة، وخطوات إصلاح.
يعمل أيضاً على محاكٍ. لم يُجرّب بعد على قارئ حقيقي.

```
npm run dev        # تشغيل للتطوير
npm test           # الاختبارات
npm run build      # بناء الإنتاج، ثم npm start
```

## البنية

- `src/lib/obd/`: النقل (محاكٍ وBLE)، تحليل الردود، القراءات، الأكواد، وفاحص الاتصال
- `src/lib/session/controller.ts`: الاتصال والقراءة الدورية والحفظ
- `src/lib/health.ts`: تقييم كل نظام من القراءات والأكواد
- `src/lib/stats.ts`: الإحصاءات اليومية من الجلسات المحفوظة
- `src/lib/garage.ts`: مواعيد الصيانة ومستويات السوائل وسعة الخزان (localStorage)
- `src/lib/checkup.ts`: آخر فحص، وتقرير الميكانيكي دون رقم الهيكل
- `src/lib/calendar.ts`: مواعيد الصيانة لملف تقويم أو تقويم Google
- `src/lib/obd/session-log.ts`: محادثة آخر قارئ حقيقي دون رقم الهيكل، للمشاركة عند العطل
- `src/lib/cars.ts`: السيارات، ولكل منها صيانتها وجلساتها
- `src/lib/cloud/`: المزامنة مع Firebase. الحفظ على الجهاز أولاً ثم الرفع
- `public/sw.js`: العمل دون إنترنت في نسخة الإنتاج
- `src/data/dtc-ar.json` و`repairs-ar.json`: قاموس الأكواد وخطوات الإصلاح

## مصادر القيم المبدئية

- سعة الخزان 65 لتراً: [auto-data.net](https://www.auto-data.net/en/byd-seal-05-dm-i-1.5l-15.87-kwh-163hp-plug-in-hybrid-e-cvt-54141)
- فترات الصيانة: [جدول BYD لطراز Seal U DM-i](https://bydauto.com.cy/wp-content/uploads/2025/06/Service-Intervals-DMi-EN.pdf)، وليس جدول Seal 05
- حدود التنبيه في `health.ts` و`notices.ts` عامة وليست من BYD

## القارئ الحقيقي والسلامة

يحتاج Web Bluetooth إلى Chrome مع HTTPS أو localhost. إن كانت خدمة القارئ غير معروفة فأدخل معرّفها في شاشة الاتصال.
أي أمر خارج القراءة والتهيئة مرفوض في `BaseTransport`، ومنه `04` لمسح الأكواد.
رقم الهيكل لا يدخل التقرير إلا باختيار المستخدم، ولا يُرفع إلى Firebase.

## Firebase

المشروع `realtimeapp-66a02`، وقاعدة Realtime Database تحت `byd/<معرّف المستخدم>`. الاتصال يبدأ عند تسجيل الدخول.
القواعد في `database.rules.json`. تعديلها هنا لا ينشرها؛ انسخها إلى لوحة Firebase.
الدخول بالبريد وكلمة المرور، وكل شاشات التطبيق تتطلب حساباً.

## النشر على Cloudflare

الموقع ملفات ثابتة: `npm run build` يكتبها في `out`، و`npx wrangler deploy` ينشرها.
عند ربط المستودع من لوحة Cloudflare: أمر البناء `npm run build` وأمر النشر `npx wrangler deploy`.
