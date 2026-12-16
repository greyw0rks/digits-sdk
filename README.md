# DIGITS SDK for Stellar

Add ten-digit recipient lookup to a Stellar wallet or payment app. The TypeScript SDK validates the number and checks the active destination against the pinned Soroban registry on Stellar Testnet. The wallet displays the resolved address and controls signing and submission.

[Live wallet integration](https://digits-demo.vercel.app/) · [Release manifest](https://digits-stellar-testnet-gw.vercel.app/release.json) · [Testnet payment receipt](https://stellar.expert/explorer/testnet/tx/43668c3220ab27bfb4963ddf20def922817d1eab07084979bcda0242c68cc91b)

## Run the verification demo

Use Node.js 22.23+ and npm.

```sh
npm ci
npm run demo -- "5325 7736 45"
```

The program prints the registered number, Stellar account and registry contract. Try a different check digit to see validation reject an invalid number.

## Integrate

```ts
import { DigitsClient } from "./sdk";
const client = new DigitsClient("https://digits-stellar-testnet-gw.vercel.app");
const recipient = await client.verified("5325 7736 45");
// Your wallet displays this destination for review before it signs.
console.log(recipient.destination.address);
```

Read the [integration guide](integration.md) for freshness, errors and the signing handoff. Pin the SDK and network configuration in your own distribution. This release uses the V1 Testnet registry at `CDWMOV26HZN7CMMMPGOMTZHHQTOHSG6MJTPRM7ANC77S7A47AHMKRWIN`.

The [MIT license](LICENSE) applies to the SDK package. Third-party dependencies retain their own licenses.
