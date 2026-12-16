## DIGITS SDK 0.2.0

- Recipient resolution requires a direct check against the pinned Stellar Testnet Soroban RPC. Use `previewFromGateway()` and `previewBatchFromGateway()` for advisory gateway records.
- Number generation uses Web Crypto with rejection sampling. Gateway requests enforce origin, response size and shape limits.
- The source archive and browser module have signed GitHub Actions build provenance. The release includes a SHA-256 manifest and a browser SRI value.
- The public generic `request()` method has been removed. Use the typed integration methods. See the integration guide for the trust model and migration details.
