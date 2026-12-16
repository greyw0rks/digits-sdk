# Integrating DIGITS on Stellar Testnet

Download the MIT SDK from the [immutable SDK release](https://github.com/greyw0rks/digits-sdk/releases/tag/v0.2.0). Follow the [release verification steps](README.md#verify-the-release), then vendor the verified package in your application. Pin the included `network.json`.

```ts
import { DigitsClient, DigitsError } from "./sdk";

const client = new DigitsClient("https://digits-stellar-testnet-gw.vercel.app");
try {
  const recipient = await client.verified("8104 7259 35");
  console.log(recipient.identifier, recipient.destination.address);
} catch (error) {
  if (error instanceof DigitsError) console.error(error.code);
  throw error;
}
```

## Resolution and migration to 0.2.0

- `verified()`, `resolve()` and `getRecord()` compare the gateway response with a fresh lookup using the pinned Soroban RPC. `resolveDirect()` queries that RPC without consulting the gateway. These methods produce an `Identity` with `verification: "chain"`. The configured Testnet RPC is part of the trust boundary.
- `previewFromGateway()` and `previewBatchFromGateway()` return advisory `GatewayRecord` values with `verification: "gateway"`. The gateway's ownership flag is discarded. Call `verifyResolution()` before using a preview for a payment destination.
- `resolveBatch()` accepts one to ten numbers and chain-verifies every result in order. Any failure rejects the entire operation. `getRecordVersion()` now checks the chain. `checkAvailability()`, `reverseResolve()` and `getRegistryInfo()` supply gateway information. Reverse responses accept up to 1,000 identifiers. Confirm registrations through the contract.
- `prepareRegistration()` builds an unsigned Testnet transaction. The wallet must review its signer, registry, operation, number and fee. `generate()` chooses a random candidate. Availability and successful registration determine whether it can be used.
- The public generic `request()` method has been removed. Configure an HTTPS gateway origin at startup, or HTTP on loopback for development. Redirects are disabled. Keep server-side gateways in trusted configuration or a deployment allowlist.

## Browser integrity

For a browser integration, vendor the verified module from the release. If you load the SDK as a standalone entry module, copy the exact value from the release's `SRI.txt` into a trusted page.

```html
<script type="module"
        src="/vendor/digits/0.2.0/digits-sdk.js"
        integrity="REPLACE_WITH_THE_RELEASE_SRI_VALUE"
        crossorigin="anonymous"></script>
```

If your wallet imports the SDK, bundle the verified module into the wallet entry module and set `integrity` to the digest of that finished bundle. Cross-origin SRI requests require CORS from the script host. See [MDN's Subresource Integrity guide](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity).

## Payment handoff

Invalidate a lookup whenever the recipient input changes. Display the number, full address, network, asset, amount and fees before signing. Preserve the approved `Identity` and call `refreshApprovedRecipient()` just before and after signing. The helper accepts an older approval for comparison and requires a fresh chain record with the same destination and registration metadata. Verify that the signed envelope matches the one shown before submission. If verification fails or settlement is uncertain, stop. Check the original transaction hash before retrying. Rechecking cannot prevent a change between the final check and inclusion.

## Errors and limits

The SDK exposes `DigitsError.status` and `DigitsError.code`. Invalid numbers return 400, unregistered numbers 404, revoked numbers 410 and unavailable services 503. Back off on 429. Recipient record mismatches return 409. Registry responses beyond 256 KiB, malformed JSON and invalid record shapes return 502. Record timestamps must be within 30 seconds past and five seconds future. Keep the system clock synchronized.

The wallet and gateway reference implementation are delivered in the separate full project archive. Open the [Testnet wallet example](https://digits-stellar-testnet-gw.vercel.app/developers/wallet-example) to see the signing handoff.
