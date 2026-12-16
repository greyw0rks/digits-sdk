# Integrating DIGITS · Testnet

DIGITS is an MIT-licensed TypeScript SDK for wallet number lookup. [Run the wallet example](https://digits-demo.vercel.app/) or [download the SDK source](https://digits-stellar-testnet-gw.vercel.app/digits-sdk.zip). The wallet owns its signing and submission flow.

Download /digits-sdk.zip. Extract it, run npm ci, and import DigitsClient from ./sdk in a TypeScript bundler. For a browser module, use /digits-sdk.js directly. Pin a reviewed SDK and network.json in your own distribution. Downloading JavaScript from a resolver at runtime places that server inside your trust boundary.

```ts
import { DigitsClient, DigitsError } from "./sdk"
const client = new DigitsClient("http://localhost:5173")
try {
  const recipient = await client.verified("8104 7259 35")
  console.log(recipient.identifier, recipient.destination.address)
} catch (error) {
  if (error instanceof DigitsError) console.error(error.code)
  throw error
}
```

## Read paths

- validate and format accept the canonical or space-separated form. complete takes nine selectable digits. Never recompute the last digit during a lookup.
- resolve and getRecord read the configured API and enforce the record schema. resolveDirect simulates the contract on Stellar Testnet. verified combines the two. verifyResolution checks a previously displayed record against RPC and returns the current record. getRecordVersion returns the version of an active record.
- checkAvailability returns a boolean for a valid number. Availability is advisory until the transaction succeeds. reverseResolve takes a classic account and returns active identifiers found via the event index. resolveBatch accepts 1–10 numbers in order and rejects the entire batch on any failure. Verify each intended recipient before handoff.
- getRegistryInfo supplies network and contract information. Compare with the pinned network.json. prepareRegistration returns an unsigned transaction built locally. Confirm the contract, operation, number, signer and fees in the wallet. This version has no reassignment operation.

## Payment handoff

Invalidate the old lookup whenever the recipient input changes. Display the number, full address, network, asset, amount and fees before signing. Recheck immediately before and after wallet signing. Stop on any mismatch, missing record, RPC failure or unknown submission result. Check the original hash before retrying. This example accepts native test XLM without required memos. It cannot prevent a change between the final check and network inclusion.

## Slow wallet confirmations

Capture an immutable copy of the verified record when the user approves the recipient. Build and display the transaction against that exact destination. Call refreshApprovedRecipient with the approved record immediately before signing and again after signing. It fetches a fresh contract record and requires the same number, destination, network, registry, version and registration metadata. It accepts an older approval timestamp solely for comparison. Verify the signed envelope matches the one displayed before submission. On a changed record, cancellation, expired transaction or uncertain outcome, stop and return to review. Keep an uncertain transaction hash until its outcome is known. The regular verifyResolution helper still requires a fresh input.

## Errors and freshness

DigitsError exposes status and code. Invalid numbers return 400. Unknown numbers return 404, revoked numbers 410 and unavailable services 503. Back off on 429. Inconsistent records are rejected locally with 502. The SDK rejects timestamps older than 30 seconds or more than five seconds in the future. A stale record or direct verification mismatch returns 409. Keep the system clock synchronized and never fall back to an earlier address.

## Sessions

The first-party app obtains a 180-second SEP-10 challenge for a funded classic account and verifies its domain, client account and Testnet network before signing. The server checks the issued transaction hash and the current medium threshold. A verified session uses an HttpOnly SameSite cookie and expires after 15 minutes. Sign-out ends the local application session. Extension permissions remain under the wallet's control.

## Troubleshooting

Unlock Freighter and select Testnet before connecting. A declined signature leaves the operation unsigned. If the RPC or index is unavailable, retry later. A Testnet reset requires a new deployment and matching pinned configuration. See /openapi.json for the public HTTP schemas.