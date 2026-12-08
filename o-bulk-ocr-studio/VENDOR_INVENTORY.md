# Offline edition: runtime inventory and license evidence

Versions and licenses below were checked against the installed browser bundles and the npm package metadata/tarballs. For the packages marked **hash matched**, the local runtime JavaScript file is byte-for-byte identical to the named npm package file. SHA-256 for every packaged file is generated in `RELEASE-MANIFEST.json` when the offline archive is built. CI verifies every manifest checksum.

| Local runtime asset | Dependency / version | Provenance evidence | License |
|---|---|---|---|
| `vendor/tesseract.min.js`, `vendor/worker.min.js` | `tesseract.js@5.1.1` | Hash matched npm tarball `tesseract.js-5.1.1.tgz` (SHA-256 `0d08b3722256aacfc652d03b68183a9ed3c997b54778842e7db73ff08a6ae81a`). | Apache-2.0; notice included. |
| `vendor/core/*` | `tesseract.js-core@5.1.1` | All four JavaScript/WASM runtime files hash matched `tesseract.js-core-5.1.1.tgz` (SHA-256 `8c1c83c01ecbfcaeb62a5a2d1023ea98162cad082aa47b9c2c39c129847dba8a`). | Apache-2.0; notice included. |
| `vendor/langs/eng.traineddata.gz`, `vendor/langs/spa.traineddata.gz` | Tesseract `tessdata` English and Spanish models | Decompressed files match upstream `tesseract-ocr/tessdata` repository at commit `e12c65a915945e4c28e237a9b52bc4a8f39a0cec`, byte for byte. | Apache-2.0; repository notice included. |
| `vendor/pdf.min.js`, `vendor/pdf.worker.min.js` | `pdfjs-dist@3.11.174` | Both files hash matched npm tarball `pdfjs-dist-3.11.174.tgz` (SHA-256 `11402926f38e7d5c71e63f4c3fdcfcb9172afd5bd202900994cecfa8ee7a98c4`). | Apache-2.0; notice included. |
| `vendor/mammoth.browser.min.js` | `mammoth@1.6.0` | Hash matched npm tarball `mammoth-1.6.0.tgz` (SHA-256 `2b5ec836989c3c8cfb3df047d305899dfd4c2d6669bc8bfdb2b1ba05d81155c9`). | BSD-2-Clause; notice included. |
| `vendor/xlsx.full.min.js` | `xlsx@0.18.5` (SheetJS Community Edition) | Hash matched npm tarball `xlsx-0.18.5.tgz` (SHA-256 `5b23e25faa2472e50679e5f6ee52fced3ae4c4b1e46e8dfebb221c59747461ee`). | Apache-2.0; notice included. |
| `vendor/zip.min.js` | `@zip.js/zip.js@2.8.36` | Hash matched npm tarball `zip.js-zip.js-2.8.36.tgz` (SHA-256 `d6e9c5b01377f0f40660ef12e5bf33e3dec2fb98bb905311334231a7e809dde8`). | BSD-3-Clause; notice included. |
| `vendor/tailwind.js` | Tailwind browser runtime 3.4.7 | Runtime version marker identifies 3.4.7. The browser CDN bundle is not the npm CLI build, so binary hash equivalence is not claimed. npm package `tailwindcss@3.4.7` is the license/provenance reference (tarball SHA-256 `b01e79b15af27d82df33cfe77ec88b2c27ae0fd2077da174411f8de850424e24`). | MIT; notice included. |
| `vendor/lucide.js` | `lucide@1.28.0` | Hash matched npm tarball `lucide-1.28.0.tgz` (SHA-256 `82097fd2d97374f562dbb16232b85330c56bc777762c3b99a3734f29147b7b59`). | ISC; notice included. |

Full notices are in `third-party-licenses/`. Root `package.json` and `package-lock.json` list test/build dependencies; these are not office-user runtime dependencies. The distribution includes the browser app, OCR core and models, format parsers, and ZIP implementation. It requires no Node.js, Python, package installation, local server, or internet connection from the office user.

Known operating limits: OCR requires Web Workers and WebAssembly; enterprise browser policies can disable them. Users must review OCR output when accuracy is uncertain. Text redaction does not erase the original source file. Actual office/browser compatibility is subject to subsequent user acceptance testing. No formal PBGC approval is claimed.
