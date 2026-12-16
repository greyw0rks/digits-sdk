import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nativeToScVal,
  SorobanDataBuilder,
  StrKey,
} from "@stellar/stellar-sdk";
import {
  DigitsClient,
  sample,
  format,
  DigitsError,
  type GatewayRecord,
  type Identity,
} from "../sdk";
import { server } from "../registry";
import network from "../network.json";

const now = Date.now();
const base = {
  identifier: sample,
  formatted: format(sample),
  network: "stellar:testnet",
  registryContract: network.contract,
  specVersion: "0.1.0",
  status: "active",
  ownershipVerified: true,
  destination: {
    address: network.address,
    memo: null,
    type: "stellar-account",
  },
  resolvedAt: new Date(now).toISOString(),
  registered: Math.floor(now / 1000) - 100,
  recordVersion: 1,
  ledger: 123,
};

function chainRecord(ledger = base.ledger) {
  return {
    transactionData: new SorobanDataBuilder(),
    result: {
      auth: [],
      retval: nativeToScVal(
        {
          owner: network.address,
          revoked: false,
          version: 1,
          registered: base.registered,
          ledger,
        },
        { type: { version: ["symbol", "u32"], ledger: ["symbol", "u32"] } },
      ),
    },
    events: [],
    latestLedger: 1000,
    minResourceFee: "0",
    id: "test",
    _parsed: true,
    cost: { cpuInsns: "0", memBytes: "0" },
  };
}

test("gateway previews validate schema and discard self-asserted verification metadata", async (t) => {
  const response = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ...base, verification: "chain" }),
  );
  const client = new DigitsClient("https://gateway.example///");
  const preview = await client.previewFromGateway(sample);
  assert.equal(preview.verification, "gateway");
  assert.equal("ownershipVerified" in preview, false);
  assert(Object.isFrozen(preview) && Object.isFrozen(preview.destination));
  assert.equal(
    response.mock.calls[0].arguments[0],
    "https://gateway.example/v1/resolve/" + sample,
  );
  for (const [label, change] of Object.entries({
    checksum: {
      destination: { ...base.destination, address: "G" + "A".repeat(55) },
    },
    contract: { registryContract: "different" },
    missingVersion: { recordVersion: undefined },
    futureVersion: { recordVersion: 2 },
    stale: { resolvedAt: new Date(now - 31000).toISOString() },
    future: { resolvedAt: new Date(now + 6000).toISOString() },
    network: { network: "stellar:mainnet" },
    revoked: { status: "revoked" },
    flag: { ownershipVerified: "true" },
    wrongId: { identifier: "0000000018" },
    memo: { destination: { ...base.destination, memo: "required" } },
    ledger: { ledger: 0 },
    invalidTime: { resolvedAt: ["x"] },
    timestamp: { registered: 0 },
    format: { formatted: "wrong" },
    spec: { specVersion: "unknown" },
  })) {
    response.mock.mockImplementation(async () =>
      Response.json({ ...base, ...change }),
    );
    await assert.rejects(client.previewFromGateway(sample), DigitsError, label);
  }
});

test("recipient methods require pinned RPC and reject a valid but different gateway address", async (t) => {
  const gatewayAddress = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 7));
  const candidate = {
    ...base,
    destination: { ...base.destination, address: gatewayAddress },
  };
  const gateway = t.mock.method(globalThis, "fetch", async () =>
    Response.json(candidate),
  );
  const rpc = t.mock.method(server, "simulateTransaction", async () =>
    chainRecord(),
  );
  const client = new DigitsClient();
  assert.equal(
    (await client.previewFromGateway(sample)).destination.address,
    gatewayAddress,
  );
  assert.equal(rpc.mock.callCount(), 0);

  for (const resolve of [client.resolve, client.getRecord, client.verified])
    await assert.rejects(resolve.call(client, sample), { code: "CHANGED" });
  gateway.mock.mockImplementation(async () =>
    Response.json({ records: [candidate] }),
  );
  await assert.rejects(client.resolveBatch([sample]), { code: "CHANGED" });
  assert.equal(rpc.mock.callCount(), 4);

  gateway.mock.mockImplementation(async () =>
    Response.json({ records: [base] }),
  );
  assert.equal(
    (await client.previewBatchFromGateway([sample]))[0].verification,
    "gateway",
  );
  assert.equal((await client.resolveBatch([sample]))[0].verification, "chain");
  gateway.mock.mockImplementation(async () => Response.json(base));
  const identity: Identity = await client.getRecord(sample);
  assert.equal(identity.verification, "chain");
  assert.equal(identity.ownershipVerified, true);
  assert.equal(identity.destination.address, network.address);
  assert(Object.isFrozen(identity) && Object.isFrozen(identity.destination));
  rpc.mock.mockImplementation(async () => {
    throw Error("unavailable");
  });
  await assert.rejects(client.resolve(sample), { code: "UNAVAILABLE" });
});

test("slow signing refreshes an old approval and rejects a changed destination or metadata", async (t) => {
  const rpc = t.mock.method(server, "simulateTransaction", async () =>
    chainRecord(),
  );
  const client = new DigitsClient();
  const preview: GatewayRecord = {
    ...base,
    verification: "gateway",
  } as GatewayRecord;
  for (const patch of [
    { resolvedAt: "2000-01-01T00:00:00.000Z" },
    { destination: { ...base.destination, memo: "required" } },
  ]) {
    await assert.rejects(
      client.verifyResolution({ ...preview, ...patch } as GatewayRecord),
      DigitsError,
    );
  }
  assert.equal(rpc.mock.callCount(), 0);
  const verified = await client.resolveDirect(sample);
  const approval = {
    ...verified,
    resolvedAt: new Date(now - 60_000).toISOString(),
  };
  await assert.rejects(client.verifyResolution(approval), { code: "STALE" });
  assert.equal(
    (await client.refreshApprovedRecipient(approval)).destination.address,
    network.address,
  );
  rpc.mock.mockImplementation(async () => chainRecord(base.ledger + 1));
  await assert.rejects(client.refreshApprovedRecipient(approval), {
    code: "CHANGED",
  });
});

test("gateway transport validates origins and keeps arbitrary paths out of the SDK", async (t) => {
  for (const url of [
    "//gateway.example",
    "http://gateway.example",
    "https://gateway.example/path",
    "https://gateway.example/#fragment",
    "https://gateway.example/?query=value",
    "https://user:secret@gateway.example",
    "file:///etc/passwd",
  ]) {
    assert.throws(() => new DigitsClient(url), { code: "INVALID_GATEWAY" });
  }
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      identifier: sample,
      status: "unregistered",
      available: true,
    }),
  );
  const client = new DigitsClient("http://127.0.0.1:5173/");
  assert.equal("request" in client, false);
  assert.equal(await client.checkAvailability(sample), true);
  assert.equal(request.mock.calls[0].arguments[1]?.redirect, "error");
});

test("gateway limits declared and streamed body sizes before parsing", async (t) => {
  const request = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response("{}", {
        headers: { "content-length": "262145" },
      }),
  );
  const client = new DigitsClient();
  await assert.rejects(client.getRegistryInfo(), {
    code: "RESPONSE_TOO_LARGE",
  });

  let cancelled = false;
  request.mock.mockImplementation(
    async () =>
      new Response(
        new ReadableStream({
          pull(controller) {
            controller.enqueue(new Uint8Array(128 * 1024));
          },
          cancel() {
            cancelled = true;
          },
        }),
      ),
  );
  await assert.rejects(client.getRegistryInfo(), {
    code: "RESPONSE_TOO_LARGE",
  });
  assert.equal(cancelled, true);
});

test("malformed gateway roots and lists fail with DigitsError", async (t) => {
  const gateway = t.mock.method(globalThis, "fetch", async () =>
    Response.json(null),
  );
  const client = new DigitsClient();
  for (const root of [null, [], true, "text"]) {
    gateway.mock.mockImplementation(async () => Response.json(root));
    await assert.rejects(client.checkAvailability(sample), {
      code: "INVALID_RESPONSE",
    });
    await assert.rejects(client.reverseResolve(network.address), {
      code: "INVALID_RESPONSE",
    });
    await assert.rejects(client.resolveBatch([sample]), {
      code: "INVALID_RESPONSE",
    });
  }
  gateway.mock.mockImplementation(async () =>
    Response.json({
      address: network.address,
      identifiers: Array(1001).fill(sample),
    }),
  );
  await assert.rejects(client.reverseResolve(network.address), {
    code: "INVALID_RECORD",
  });
  gateway.mock.mockImplementation(async () =>
    Response.json({ records: [null] }),
  );
  await assert.rejects(client.resolveBatch([sample]), {
    code: "INVALID_RECORD",
  });
});
