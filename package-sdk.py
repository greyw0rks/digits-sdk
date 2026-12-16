from base64 import b64encode
from hashlib import sha256, sha384
from pathlib import Path
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parent
output = root / "sdk-dist"
files = [
    "LICENSE",
    "README.md",
    "SECURITY.md",
    "build-sdk.mjs",
    "core.ts",
    "example.ts",
    "gateway.ts",
    "integration.md",
    "network.json",
    "package-lock.json",
    "package-sdk.py",
    "package.json",
    "registry.ts",
    "sdk.ts",
    "tests/core.test.ts",
    "tests/verification.test.ts",
    "tsconfig.json",
]
with ZipFile(output / "digits-sdk.zip", "w") as archive:
    for name in sorted(files):
        entry = ZipInfo(f"digits-sdk/{name}", (1980, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, (root / name).read_bytes())

modules = (output / "digits-sdk.js").read_bytes()
(output / "SRI.txt").write_bytes(
    b"sha384-" + b64encode(sha384(modules).digest()) + b"\n"
)
subjects = ["SRI.txt", "digits-sdk.js", "digits-sdk.zip"]
(output / "SHA256SUMS").write_bytes(
    "".join(
        f"{sha256((output / name).read_bytes()).hexdigest()}  {name}\n"
        for name in subjects
    ).encode("ascii")
)
