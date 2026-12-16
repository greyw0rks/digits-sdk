export const sample = "8104725935";
export const clean = (s: string) => s.replaceAll(" ", "");
export function format(s: string) {
  return clean(s)
    .replace(/^(\d{4})(\d)/, "$1 $2")
    .replace(/^(\d{4} \d{4})(\d)/, "$1 $2");
}
export function complete(s: string) {
  if (!/^\d{9}$/.test(s)) throw Error("Choose nine digits.");
  const total = [...s].reduce(
    (n, d, i) => n + (i % 2 ? +d : +d * 2 - (+d > 4 ? 9 : 0)),
    0,
  );
  return s + ((10 - (total % 10)) % 10);
}
export function validate(value: string) {
  const s = clean(value);
  return (
    /^\d{10}$/.test(s) && s !== "0000000000" && complete(s.slice(0, 9)) === s
  );
}
export function generate() {
  const range = 999_999_999;
  const cutoff = Math.floor(2 ** 32 / range) * range;
  const draw = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(draw);
  } while (draw[0] >= cutoff);
  return complete(String((draw[0] % range) + 1).padStart(9, "0"));
}
