# DIGITS SDK for Stellar

Add ten-digit recipient lookup to a Stellar wallet or payment app. The TypeScript SDK checks the active destination against the pinned Soroban registry on Stellar Testnet. The wallet displays the address and controls signing and submission.

[Live wallet integration](https://digits-demo.vercel.app/) · [SDK 0.2.0](https://github.com/greyw0rks/digits-sdk/releases/tag/v0.2.0) · [Testnet payment receipt](https://stellar.expert/explorer/testnet/tx/43668c3220ab27bfb4963ddf20def922817d1eab07084979bcda0242c68cc91b)

## Run the demo

Use Node.js 22.23.4 or later and npm.

```sh
npm ci
npm run demo -- "5325 7736 45"
```

```ts
import { DigitsClient } from "./sdk";

const client = new DigitsClient("https://digits-stellar-testnet-gw.vercel.app");
const recipient = await client.verified("5325 7736 45");
console.log(recipient.destination.address);
```

## Verify the release

Download the SDK archive and browser module from the versioned GitHub release. Use a current GitHub CLI to verify the immutable release and its asset provenance before integrating.

```sh
gh release verify v0.2.0 -R greyw0rks/digits-sdk
gh release verify-asset v0.2.0 ./digits-sdk.zip -R greyw0rks/digits-sdk
gh attestation verify ./digits-sdk.js -R greyw0rks/digits-sdk --signer-workflow greyw0rks/digits-sdk/.github/workflows/sdk.yml
gh attestation verify ./digits-sdk.zip -R greyw0rks/digits-sdk --signer-workflow greyw0rks/digits-sdk/.github/workflows/sdk.yml
```

Run `npm run check`, `npm test` and `npm run build` from the extracted archive with Python 3 available. The build writes the reproducible browser module, SDK archive, SHA-256 checksums and browser integrity value under `sdk-dist/`.

Read the [integration guide](integration.md) for preview and verified record behavior, the signing handoff and Subresource Integrity. The [MIT license](LICENSE) applies to the SDK. Third-party dependencies retain their own licenses. See [SECURITY.md](SECURITY.md) for private reporting.
