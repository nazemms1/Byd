import { describe, expect, test } from "vitest";
import { authMessage, credentialsProblem } from "./auth";

describe("credentialsProblem", () => {
  const ok = { name: "سالم", email: "a@b.co", password: "12345678" };
  test("بيانات سليمة", () => {
    expect(credentialsProblem("signin", ok)).toBeNull();
    expect(credentialsProblem("signup", ok)).toBeNull();
  });
  test("بريد غير صالح", () => expect(credentialsProblem("reset", { ...ok, email: "abc" })).toMatch(/البريد/));
  test("الاسم مطلوب عند إنشاء الحساب فقط", () => {
    expect(credentialsProblem("signup", { ...ok, name: " " })).toMatch(/اسمك/);
    expect(credentialsProblem("signin", { ...ok, name: "" })).toBeNull();
  });
  test("طول كلمة المرور يُفحص عند الإنشاء فقط", () => {
    expect(credentialsProblem("signup", { ...ok, password: "1234567" })).toMatch(/8/);
    expect(credentialsProblem("signin", { ...ok, password: "123456" })).toBeNull();
    expect(credentialsProblem("signin", { ...ok, password: "" })).toMatch(/كلمة المرور/);
    expect(credentialsProblem("reset", { ...ok, password: "" })).toBeNull();
  });
});

test("رسائل الأخطاء عربية ولا تكشف هل البريد مسجّل عند الدخول", () => {
  const of = (code: string) => authMessage({ code });
  expect(of("auth/user-not-found")).toBe(of("auth/wrong-password"));
  expect(of("auth/invalid-credential")).toBe(of("auth/wrong-password"));
  for (const code of ["auth/email-already-in-use", "auth/network-request-failed", "auth/too-many-requests", "x"]) {
    expect(of(code)).toMatch(/[\u0600-\u06FF]/);
  }
  expect(authMessage(null)).toMatch(/[\u0600-\u06FF]/);
});
