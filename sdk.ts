import { StrKey } from "@stellar/stellar-sdk";
import { validate, clean, format, type Identity } from "./core";
import network from "./network.json";
export * from "./core";
export class DigitsError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function assertRecord(
  r: any,
  id: string,
  now = Date.now(),
): asserts r is Identity {
  const time = Date.parse(r?.resolvedAt);
  if (
    !validate(id) ||
    r?.identifier !== id ||
    r.formatted !== format(id) ||
    r.network !== "stellar:testnet" ||
    r.registryContract !== network.contract ||
    r.specVersion !== "0.1.0" ||
    r.status !== "active" ||
    r.ownershipVerified !== true ||
    r.destination?.type !== "stellar-account" ||
    r.destination.memo !== null ||
    typeof r.destination.address !== "string" ||
    !StrKey.isValidEd25519PublicKey(r.destination.address) ||
    r.recordVersion !== 1 ||
    !Number.isSafeInteger(r.registered) ||
    r.registered <= 0 ||
    r.registered * 1000 > time + 30000 ||
    !Number.isSafeInteger(r.ledger) ||
    r.ledger <= 0
  )
    throw new DigitsError(
      502,
      "INVALID_RECORD",
      "Cannot verify this registry response.",
    );
  if (
    typeof r.resolvedAt !== "string" ||
    !Number.isFinite(time) ||
    new Date(time).toISOString() !== r.resolvedAt ||
    now - time > 30000 ||
    time - now > 5000
  )
    throw new DigitsError(409, "STALE", "Record expired. Resolve again.");
}
export class DigitsClient {
  constructor(public base = "") {}
  format = format;
  validate = validate;
  async request(path: string, body?: object) {
    let response: Response, data;
    try {
      response = await fetch(this.base + "/v1/" + path, {
        cache: "no-store",
        signal: AbortSignal.timeout(18000),
        ...(body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
      });
      data = await response.json();
    } catch {
      throw new DigitsError(
        503,
        "UNAVAILABLE",
        "Registry unavailable. Retry to verify.",
      );
    }
    if (!response.ok)
      throw new DigitsError(
        response.status,
        data?.code || "REQUEST_FAILED",
        data?.error || "Registry unavailable.",
      );
    return data;
  }
  private number(value: string) {
    if (typeof value !== "string" || !validate(value))
      throw new DigitsError(
        400,
        "INVALID",
        "Check the 10 digits and checksum.",
      );
    return clean(value);
  }
  async resolve(value: string) {
    const id = this.number(value);
    const r = await this.request("resolve/" + id);
    assertRecord(r, id);
    return r;
  }
  async resolveDirect(value: string) {
    const id = this.number(value);
    const r = await (await import("./registry")).lookup(id);
    if (r.status !== "active")
      throw new DigitsError(
        r.status === "revoked" ? 410 : 404,
        r.status.toUpperCase(),
        "Number is " + r.status + ".",
      );
    assertRecord(r, id);
    return r;
  }
  async verifyResolution(previous: Identity) {
    assertRecord(previous, previous.identifier);
    return this.refreshApprovedRecipient(previous);
  }
  /** Refresh a reviewed recipient after a signing prompt without trusting its old timestamp. */
  async refreshApprovedRecipient(previous: Identity) {
    const timestamp = Date.parse(previous?.resolvedAt);
    if (!Number.isFinite(timestamp) || timestamp > Date.now() + 5000)
      throw new DigitsError(
        409,
        "STALE",
        "Invalid approval timestamp. Resolve again.",
      );
    assertRecord(previous, previous.identifier, timestamp);
    const latest = await this.resolveDirect(previous.identifier);
    assertRecord(latest, previous.identifier);
    if (
      latest.destination.address !== previous.destination.address ||
      latest.recordVersion !== previous.recordVersion ||
      latest.registryContract !== previous.registryContract ||
      latest.network !== previous.network ||
      latest.ledger !== previous.ledger ||
      latest.registered !== previous.registered
    )
      throw new DigitsError(409, "CHANGED", "Record changed. Resolve again.");
    return latest;
  }
  async verified(value: string) {
    return this.verifyResolution(await this.resolve(value));
  }
  async checkAvailability(value: string) {
    const id = this.number(value),
      r = await this.request("availability/" + id);
    if (
      r.identifier !== id ||
      !["active", "unregistered", "revoked"].includes(r.status) ||
      r.available !== (r.status === "unregistered")
    )
      throw new DigitsError(
        502,
        "INVALID_RECORD",
        "Availability could not be verified.",
      );
    return r.available as boolean;
  }
  getRecord(value: string) {
    return this.resolve(value);
  }
  async getRecordVersion(value: string) {
    return (await this.resolve(value)).recordVersion;
  }
  async reverseResolve(address: string): Promise<string[]> {
    if (!StrKey.isValidEd25519PublicKey(address))
      throw Error("Invalid Stellar account.");
    const r = await this.request("reverse/" + address);
    if (
      r.address !== address ||
      !Array.isArray(r.identifiers) ||
      !r.identifiers.every(
        (i: unknown) =>
          typeof i === "string" && /^\d{10}$/.test(i) && validate(i),
      )
    )
      throw Error("Invalid reverse response.");
    return r.identifiers;
  }
  async resolveBatch(numbers: string[]) {
    if (!Array.isArray(numbers) || numbers.length < 1 || numbers.length > 10)
      throw new DigitsError(400, "INVALID", "Send one to ten numbers.");
    const ids = numbers.map((n) => this.number(n));
    const r = await this.request("resolve/batch", { numbers: ids });
    if (!Array.isArray(r.records) || r.records.length !== ids.length)
      throw Error("Invalid batch.");
    r.records.forEach((x: unknown, i: number) => assertRecord(x, ids[i]));
    return r.records as Identity[];
  }
  async prepareRegistration(value: string, address: string) {
    const id = this.number(value);
    if (!StrKey.isValidEd25519PublicKey(address))
      throw Error("Invalid Stellar account.");
    return (await import("./registry")).prepare(id, address);
  }
  getRegistryInfo() {
    return this.request("registry");
  }
}
export const digits = new DigitsClient();
