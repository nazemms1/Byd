import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      {children && <p className="mt-1 max-w-prose leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-panel p-5 ${className}`}>{children}</section>;
}

const BUTTON = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 font-semibold transition-colors";
const VARIANTS = {
  primary: "bg-accent text-on-accent hover:bg-accent/90",
  quiet: "border border-line bg-panel text-ink hover:bg-raised",
  danger: "border border-line bg-panel text-stop hover:bg-stop-soft",
};
type Variant = keyof typeof VARIANTS;

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" className={`${BUTTON} disabled:opacity-50 ${VARIANTS[variant]} ${className}`} {...props} />;
}

export function LinkButton({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${BUTTON} ${VARIANTS[variant]} ${className}`} {...props} />;
}

/** زر لملف وليس لصفحة: وسم a عادي كما يوصي Next للتنزيلات */
export function FileButton({ className = "", ...props }: ComponentProps<"a">) {
  return <a className={`${BUTTON} ${VARIANTS.primary} ${className}`} {...props} />;
}

export type Tone = "stop" | "soon" | "ok" | "info";

const TONES: Record<Tone, { className: string; icon: IconName }> = {
  stop: { className: "bg-stop-soft text-stop", icon: "alert" },
  soon: { className: "bg-soon-soft text-soon", icon: "alert" },
  ok: { className: "bg-ok-soft text-ok", icon: "check" },
  info: { className: "bg-accent-soft text-accent", icon: "gauge" },
};

export function Alert({ tone, title, children }: { tone: Tone; title?: string; children?: ReactNode }) {
  return (
    <div role={tone === "stop" ? "alert" : "status"} className={`flex gap-3 rounded-2xl p-4 ${TONES[tone].className}`}>
      <Icon name={TONES[tone].icon} />
      <div className="min-w-0 flex-1 leading-relaxed">
        {title && <p className="text-lg font-bold">{title}</p>}
        {children && <div className="text-ink">{children}</div>}
      </div>
    </div>
  );
}

export function NotConnected({ what, icon }: { what: string; icon: IconName }) {
  return (
    <Panel className="flex flex-col items-center gap-4 py-14 text-center">
      <Icon name={icon} className="size-12 text-muted" />
      <p className="max-w-xs leading-relaxed">{what}</p>
      <LinkButton href="/connect">الذهاب إلى الاتصال</LinkButton>
    </Panel>
  );
}
