import { DigitsClient, DigitsError } from "./sdk";

const client = new DigitsClient("https://digits-stellar-testnet-gw.vercel.app");

try {
  const record = await client.verified(process.argv[2] ?? "5325 7736 45");
  console.log(JSON.stringify({
    number: record.formatted,
    network: record.network,
    address: record.destination.address,
    registry: record.registryContract,
  }, null, 2));
} catch (error) {
  console.error(error instanceof DigitsError ? error.code + ": " + error.message : String(error));
  process.exitCode = 1;
}
