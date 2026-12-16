import {
  rpc,
  Address,
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  StrKey,
} from "@stellar/stellar-sdk";
import network from "./network.json";
import { validate, format } from "./core";
export const server = new rpc.Server(network.url, { timeout: 10000 });
export const registry = new Contract(network.contract);
export const info = {
  network: "stellar:testnet",
  registryContract: network.contract,
  specVersion: "0.1.0",
};
async function simulate(method: string, id?: string) {
  const op = registry.call(method, ...(id ? [nativeToScVal(id)] : []));
  const tx = new TransactionBuilder(new Account(network.address, "0"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(op)
    .setTimeout(60)
    .build();
  const response = await server.simulateTransaction(tx);
  if (
    !rpc.Api.isSimulationSuccess(response) ||
    !response.result ||
    rpc.Api.isSimulationRestore(response)
  )
    throw Error("Registry unavailable");
  return scValToNative(response.result.retval);
}
export async function prepare(id: string, address: string, revoke = false) {
  if (
    !/^\d{10}$/.test(id) ||
    !validate(id) ||
    !StrKey.isValidEd25519PublicKey(address)
  )
    throw Error("Invalid registration.");
  const args = [nativeToScVal(id)];
  if (!revoke) args.push(new Address(address).toScVal());
  const source = await server.getAccount(address).catch(() => {
    throw Error("Check the wallet is funded on Stellar Testnet.");
  });
  const tx = new TransactionBuilder(source, {
    networkPassphrase: Networks.TESTNET,
    fee: "1000",
  })
    .addOperation(registry.call(revoke ? "revoke" : "register", ...args))
    .setTimeout(120)
    .build();
  return server.prepareTransaction(tx);
}
export const count = () => simulate("count");
export async function lookup(identifier: string) {
  if (!validate(identifier)) throw Error("Invalid number");
  const r = await simulate("resolve", identifier);
  const common = {
    ...info,
    identifier,
    formatted: format(identifier),
    resolvedAt: new Date().toISOString(),
  };
  if (r == null) return { ...common, status: "unregistered" };
  if (r.revoked)
    return { ...common, status: "revoked", recordVersion: r.version };
  if (
    r.version !== 1 ||
    r.revoked !== false ||
    !StrKey.isValidEd25519PublicKey(r.owner)
  )
    throw Error("Cannot verify destination");
  return {
    ...common,
    status: "active",
    recordVersion: r.version,
    ownershipVerified: true,
    destination: { type: "stellar-account", address: r.owner, memo: null },
    registered: Number(r.registered),
    ledger: r.ledger,
  };
}
