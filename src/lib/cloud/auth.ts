export type AuthMode = "signin" | "signup" | "reset";

export interface Credentials {
  name: string;
  email: string;
  password: string;
}

const MIN_PASSWORD = 8;

export function credentialsProblem(mode: AuthMode, { name, email, password }: Credentials): string | null {
  if (mode === "signup" && !name.trim()) return "اكتب اسمك.";
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "اكتب البريد الإلكتروني كاملاً (مثل name@example.com).";
  if (mode === "reset") return null;
  if (!password) return "اكتب كلمة المرور.";
  if (mode === "signup" && password.length < MIN_PASSWORD) return `اختر كلمة مرور من ${MIN_PASSWORD} خانات على الأقل.`;
  return null;
}

const WRONG = "البريد أو كلمة المرور غير صحيحة.";
const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": WRONG,
  "auth/wrong-password": WRONG,
  "auth/user-not-found": WRONG,
  "auth/invalid-email": "البريد الإلكتروني غير صالح.",
  "auth/email-already-in-use": "لهذا البريد حساب موجود. سجّل الدخول، أو استعد كلمة المرور.",
  "auth/weak-password": "كلمة المرور ضعيفة. اختر واحدة أطول.",
  "auth/user-disabled": "هذا الحساب موقوف.",
  "auth/too-many-requests": "محاولات كثيرة. انتظر دقائق ثم أعد المحاولة، أو استعد كلمة المرور.",
  "auth/network-request-failed": "لا يوجد اتصال بالإنترنت. تحقق منه ثم أعد المحاولة.",
  "auth/operation-not-allowed": "الدخول بالبريد غير مفعّل في مشروع Firebase.",
};

export const authMessage = (error: unknown) =>
  MESSAGES[(error as { code?: string } | null)?.code ?? ""] ?? "تعذّر إكمال الطلب. أعد المحاولة بعد قليل.";
