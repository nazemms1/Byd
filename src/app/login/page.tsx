import type { Metadata } from "next";
import { CarArt } from "@/components/car-art";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "تسجيل الدخول" };

const POINTS = ["فحص الأعطال مع خطوات إصلاحها", "صيانة وإحصاءات لكل سيارة", "بياناتك لك وحدك، وعلى كل أجهزتك"];

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh bg-brand text-white lg:grid-cols-[1.1fr_1fr]">
      <section className="flex flex-col px-6 pt-8 lg:justify-center lg:gap-10 lg:p-14">
        <div>
          <p className="text-3xl font-bold lg:text-5xl">
            <bdi>BYD Seal 05</bdi>
          </p>
          <p className="mt-1 text-brand-muted lg:mt-3 lg:text-xl">مركز تشخيص السيارة</p>
        </div>
        <CarArt className="mx-auto w-full max-w-sm lg:mx-0 lg:max-w-2xl" />
        <ul className="hidden space-y-3 text-lg lg:block">
          {POINTS.map((point) => (
            <li key={point} className="flex items-center gap-3">
              <span className="size-2 rounded-full bg-brand-muted" />
              {point}
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-4 flex items-start justify-center rounded-t-3xl bg-page px-6 py-8 text-ink lg:mt-0 lg:items-center lg:rounded-none lg:p-14">
        <LoginForm />
      </section>
    </main>
  );
}
