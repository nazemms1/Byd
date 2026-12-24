/** موضع القيمة بين حدّين، من 0 إلى 1. */
export const fraction = (value: number, min: number, max: number) =>
  Math.min(1, Math.max(0, (value - min) / (max - min)));

/** نقاط polyline تملأ المساحة، أو null إن لم تكفِ القيم لرسم خط. */
export function sparkline(values: number[], width: number, height: number): string | null {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const round = (n: number) => Math.round(n * 100) / 100;
  return values
    .map((v, i) => {
      const y = max === min ? height / 2 : height * (1 - fraction(v, min, max));
      return `${round((i / (values.length - 1)) * width)},${round(y)}`;
    })
    .join(" ");
}
