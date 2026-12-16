# Security

The DIGITS SDK resolves recipients on Stellar Testnet. Use `verified()` or `resolveDirect()` before handing an address to a wallet. The pinned Soroban RPC is part of the trust boundary. A successful SDK result alone cannot bind the later transaction or ensure network inclusion.

Report a suspected vulnerability privately through [GitHub private vulnerability reporting](https://github.com/greyw0rks/digits-sdk/security/advisories/new). Include the version, affected method or route, impact and a description that the maintainer can verify using disposable Testnet data. Keep signing keys, session cookies and credentials out of the report.

The [immutable releases](https://github.com/greyw0rks/digits-sdk/releases) contain the reviewed SDK source archive, browser module and integrity metadata. Use the included source and test suites for SDK reviews. The gateway, wallet reference app and Soroban contract source are delivered in the separate project source archive.
