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
export const generate = () =>
  complete(String(Math.floor(Math.random() * 999999999) + 1).padStart(9, "0"));
export interface Identity {
  identifier: string;
  formatted: string;
  status: "active";
  network: "stellar:testnet";
  destination: { type: "stellar-account"; address: string; memo: null };
  ownershipVerified: true;
  recordVersion: number;
  registryContract: string;
  registered: number;
  ledger: number;
  resolvedAt: string;
}
