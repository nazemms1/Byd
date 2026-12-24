export type Theme = "light" | "dark";

export const THEME_KEY = "byd-theme";

export const parseTheme = (value: string | null): Theme | null =>
  value === "light" || value === "dark" ? value : null;

/** يعمل قبل أول رسم للصفحة كي لا تومض بالوضع الخطأ. دون اختيار محفوظ يُتبع وضع الجهاز. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
