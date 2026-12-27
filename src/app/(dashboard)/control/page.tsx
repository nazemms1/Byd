import { LinkButton, PageTitle, Panel } from "@/components/ui";

const ANDROID = "https://play.google.com/store/apps/details?id=com.byd.bydautolink";
const IPHONE = "https://apps.apple.com/app/byd/id1492400299";

/** ما تذكره صفحات دعم BYD الرسمية عن تطبيقها */
const OFFERS = [
  "قفل الأبواب وفتحها",
  "تشغيل التكييف وإطفاؤه وضبط حرارته",
  "تدفئة المقاعد وتهويتها",
  "وميض الأضواء وإطلاق التنبيه",
  "حالة الأبواب والنوافذ وضغط الإطارات والشحن",
];

export default function ControlPage() {
  return (
    <>
      <PageTitle title="التحكم بالسيارة">
        يتم من تطبيق BYD الرسمي. قارئ OBD2 يقرأ بيانات التشخيص فقط، فلا يقفل السيارة ولا يشغّلها.
      </PageTitle>
      <Panel>
        <h2 className="text-lg font-bold">تطبيق BYD</h2>
        <p className="mt-2 leading-relaxed">ما تذكره صفحات BYD عنه، ويختلف حسب طراز السيارة:</p>
        <ul className="mt-2 list-disc space-y-1 ps-6 leading-relaxed">
          {OFFERS.map((offer) => (
            <li key={offer}>{offer}</li>
          ))}
        </ul>
        <div className="mt-5 grid gap-3 sm:flex">
          <LinkButton href={ANDROID} target="_blank" rel="noreferrer">
            تنزيله لأندرويد
          </LinkButton>
          <LinkButton href={IPHONE} target="_blank" rel="noreferrer" variant="quiet">
            تنزيله لـ iPhone
          </LinkButton>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          تأكد قبل التثبيت أن المطوّر هو BYD. إن كانت سيارتك مستوردة من الصين فقد لا يعمل معها هذا التطبيق.
        </p>
      </Panel>
      <Panel>
        <h2 className="text-lg font-bold">غير مذكور لدى BYD</h2>
        <p className="mt-2 leading-relaxed">
          فتح النوافذ وإغلاقها، والصندوق الخلفي، وتشغيل المحرك وإطفاؤه عن بُعد لا تذكرها صفحات BYD التي رجعنا إليها. تحقق من التطبيق ومن
          دليل سيارتك.
        </p>
      </Panel>
    </>
  );
}
