import { StrKey } from "@stellar/stellar-sdk";
import { validate, clean, format } from "./core";
import { DigitsError, isObject, requestGateway } from "./gateway";
import network from "./network.json";

export * from "./core";
export { DigitsError } from "./gateway";

interface RecordFields {
  readonly identifier: string;
  readonly formatted: string;
  readonly status: "active";
  readonly network: "stellar:testnet";
  readonly destination: Readonly<{
    type: "stellar-account";
    address: string;
    memo: null;
  }>;
  readonly recordVersion: 1;
  readonly registryContract: string;
  readonly specVersion: "0.1.0";
  readonly registered: number;
  readonly ledger: number;
  readonly resolvedAt: string;
}

export interface GatewayRecord extends RecordFields {
  readonly verification: "gateway";
}

declare const chainVerified: unique symbol;
export interface Identity extends RecordFields {
  readonly [chainVerified]: true;
  readonly verification: "chain";
  readonly ownershipVerified: true;
}

function invalidRecord() {
  return new DigitsError(
    502,
    "INVALID_RECORD",
    "Cannot verify this registry response.",
  );
}

function recordFields(
  value: unknown,
  id: string,
  now = Date.now(),
): RecordFields {
  if (!isObject(value)) throw invalidRecord();
  const { destination, ledger, registered, resolvedAt } = value;
  if (
    !validate(id) ||
    value.identifier !== id ||
    value.formatted !== format(id) ||
    value.network !== "stellar:testnet" ||
    value.registryContract !== network.contract ||
    value.specVersion !== "0.1.0" ||
    value.status !== "active" ||
    value.recordVersion !== 1 ||
    !isObject(destination) ||
    destination.type !== "stellar-account" ||
    destination.memo !== null ||
    typeof destination.address !== "string" ||
    !StrKey.isValidEd25519PublicKey(destination.address) ||
    typeof ledger !== "number" ||
    !Number.isSafeInteger(ledger) ||
    ledger <= 0 ||
    typeof registered !== "number" ||
    !Number.isSafeInteger(registered) ||
    registered <= 0
  )
    throw invalidRecord();

  const time = typeof resolvedAt === "string" ? Date.parse(resolvedAt) : NaN;
  if (
    typeof resolvedAt !== "string" ||
    !Number.isFinite(time) ||
    new Date(time).toISOString() !== resolvedAt ||
    now - time > 30000 ||
    time - now > 5000
  )
    throw new DigitsError(409, "STALE", "Record expired. Resolve again.");
  if (registered * 1000 > time + 30000) throw invalidRecord();

  return {
    identifier: id,
    formatted: value.formatted,
    status: value.status,
    network: value.network,
    destination: Object.freeze({
      type: destination.type,
      address: destination.address,
      memo: destination.memo,
    }),
    recordVersion: value.recordVersion,
    specVersion: value.specVersion,
    registryContract: value.registryContract,
    registered,
    ledger,
    resolvedAt,
  };
}

function preview(value: unknown, id: string): GatewayRecord {
  if (!isObject(value) || value.ownershipVerified !== true)
    throw invalidRecord();
  return Object.freeze({ ...recordFields(value, id), verification: "gateway" });
}

async function readChain(id: string): Promise<Identity> {
  let record;
  try {
    record = await (await import("./registry")).lookup(id);
  } catch {
    throw new DigitsError(
      503,
      "UNAVAILABLE",
      "Registry unavailable. Retry to verify.",
    );
  }
  if (record.status === "revoked" || record.status === "unregistered")
    throw new DigitsError(
      record.status === "revoked" ? 410 : 404,
      record.status.toUpperCase(),
      "Number is " + record.status + ".",
    );
  return Object.freeze({
    ...recordFields(record, id),
    verification: "chain",
    ownershipVerified: true,
  }) as Identity;
}

async function matchChain(previous: RecordFields) {
  const latest = await readChain(previous.identifier);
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

function reviewedRecord(previous: unknown, refresh: boolean) {
  if (!isObject(previous) || typeof previous.identifier !== "string")
    throw invalidRecord();
  if (!refresh) return recordFields(previous, previous.identifier);
  const timestamp =
    typeof previous.resolvedAt === "string"
      ? Date.parse(previous.resolvedAt)
      : NaN;
  if (!Number.isFinite(timestamp) || timestamp > Date.now() + 5000)
    throw new DigitsError(
      409,
      "STALE",
      "Invalid approval timestamp. Resolve again.",
    );
  return recordFields(previous, previous.identifier, timestamp);
}

function gatewayOrigin(base: string) {
  if (base === "") return "";
  try {
    const url = new URL(base);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    const secure =
      url.protocol === "https:" || (url.protocol === "http:" && loopback);
    if (
      secure &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/+$/.test(url.pathname)
    )
      return url.origin;
  } catch {
    // Report URL parser failures through the same SDK error as invalid origins.
  }
  throw new DigitsError(
    400,
    "INVALID_GATEWAY",
    "Use an HTTPS gateway origin or HTTP on loopback.",
  );
}

export class DigitsClient {
  #base: string;
  constructor(base = "") {
    this.#base = gatewayOrigin(base);
  }

  format = format;
  validate = validate;

  private number(value: string) {
    if (typeof value !== "string" || !validate(value))
      throw new DigitsError(
        400,
        "INVALID",
        "Check the 10 digits and checksum.",
      );
    return clean(value);
  }

  /** Read a gateway claim for display or a subsequent chain comparison. */
  async previewFromGateway(value: string): Promise<GatewayRecord> {
    const id = this.number(value);
    return preview(await requestGateway(this.#base, "resolve/" + id), id);
  }

  async resolve(value: string): Promise<Identity> {
    return this.verified(value);
  }

  async resolveDirect(value: string): Promise<Identity> {
    return readChain(this.number(value));
  }

  async verifyResolution(
    previous: GatewayRecord | Identity,
  ): Promise<Identity> {
    return matchChain(reviewedRecord(previous, false));
  }

  /** Refresh a reviewed recipient after wallet signing, even if the approval aged. */
  async refreshApprovedRecipient(previous: Identity): Promise<Identity> {
    return matchChain(reviewedRecord(previous, true));
  }

  async verified(value: string): Promise<Identity> {
    return this.verifyResolution(await this.previewFromGateway(value));
  }

  async checkAvailability(value: string): Promise<boolean> {
    const id = this.number(value);
    const record = await requestGateway(this.#base, "availability/" + id);
    const { available, status } = record;
    if (
      record.identifier !== id ||
      typeof status !== "string" ||
      !["active", "unregistered", "revoked"].includes(status) ||
      available !== (status === "unregistered")
    )
      throw new DigitsError(
        502,
        "INVALID_RECORD",
        "Availability could not be verified.",
      );
    return available;
  }

  getRecord(value: string): Promise<Identity> {
    return this.verified(value);
  }

  async getRecordVersion(value: string): Promise<number> {
    return (await this.verified(value)).recordVersion;
  }

  async reverseResolve(address: string): Promise<string[]> {
    if (!StrKey.isValidEd25519PublicKey(address))
      throw new DigitsError(400, "INVALID", "Invalid Stellar account.");
    const record = await requestGateway(this.#base, "reverse/" + address);
    const { identifiers } = record;
    if (
      record.address !== address ||
      !Array.isArray(identifiers) ||
      identifiers.length > 1_000 ||
      !identifiers.every(
        (id: unknown): id is string =>
          typeof id === "string" && /^\d{10}$/.test(id) && validate(id),
      )
    )
      throw new DigitsError(502, "INVALID_RECORD", "Invalid reverse response.");
    return identifiers;
  }

  async previewBatchFromGateway(numbers: string[]): Promise<GatewayRecord[]> {
    if (!Array.isArray(numbers) || numbers.length < 1 || numbers.length > 10)
      throw new DigitsError(400, "INVALID", "Send one to ten numbers.");
    const ids = Array.from(numbers, (number) => this.number(number));
    const { records } = await requestGateway(this.#base, "resolve/batch", {
      numbers: ids,
    });
    if (!Array.isArray(records) || records.length !== ids.length)
      throw new DigitsError(502, "INVALID_RECORD", "Invalid batch.");
    return records.map((record, index) => preview(record, ids[index]));
  }

  async resolveBatch(numbers: string[]): Promise<Identity[]> {
    const records = await this.previewBatchFromGateway(numbers);
    return Promise.all(records.map((record) => this.verifyResolution(record)));
  }

  async prepareRegistration(value: string, address: string) {
    const id = this.number(value);
    if (!StrKey.isValidEd25519PublicKey(address))
      throw new DigitsError(400, "INVALID", "Invalid Stellar account.");
    return (await import("./registry")).prepare(id, address);
  }

  getRegistryInfo() {
    return requestGateway(this.#base, "registry");
  }
}

export const digits = new DigitsClient();
