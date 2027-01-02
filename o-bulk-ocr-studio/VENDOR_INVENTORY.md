# Offline edition: runtime inventory and license evidence

Versions and licenses below were checked against the installed browser bundles and the npm package metadata/tarballs. For the packages marked **hash matched**, the local runtime JavaScript file is byte-for-byte identical to the named npm package file. SHA-256 for every packaged file is generated in `RELEASE-MANIFEST.json` when the offline archive is built. CI verifies every manifest checksum.

| Local runtime asset | Dependency / version | Provenance evidence | License |
|---|---|---|---|
| `vendor/tesseract.min.js`, `vendor/worker.min.js` | `tesseract.js@5.1.1` | Hash matched npm tarball `tesseract.js-5.1.1.tgz` (SHA-256 `0d08b3722256aacfc652d03b68183a9ed3c997b54778842e7db73ff08a6ae81a`). | Apache-2.0; notice included. |
| `vendor/ocr/tesseract-core-lstm.js`, `vendor/ocr/tesseract-core-simd-lstm.js` | `tesseract.js-core@5.1.1` (`tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`) | Base64 data in a script, because a `file://` page cannot read other local files. The decoded bytes hash matched `tesseract.js-core-5.1.1.tgz` (SHA-256 `8c1c83c01ecbfcaeb62a5a2d1023ea98162cad082aa47b9c2c39c129847dba8a`). | Apache-2.0; notice included. |
| `vendor/ocr/eng.js`, `vendor/ocr/spa.js` (`eng.traineddata.gz`, `spa.traineddata.gz` as Base64) | Tesseract `tessdata` English and Spanish models | Decompressed files match upstream `tesseract-ocr/tessdata` repository at commit `e12c65a915945e4c28e237a9b52bc4a8f39a0cec`, byte for byte. | Apache-2.0; repository notice included. |
| `vendor/pdf.min.js`, `vendor/pdf.worker.min.js` | `pdfjs-dist@3.11.174` | Both files hash matched npm tarball `pdfjs-dist-3.11.174.tgz` (SHA-256 `11402926f38e7d5c71e63f4c3fdcfcb9172afd5bd202900994cecfa8ee7a98c4`). | Apache-2.0; notice included. |
| `vendor/mammoth.browser.min.js` | `mammoth@1.6.0` | Hash matched npm tarball `mammoth-1.6.0.tgz` (SHA-256 `2b5ec836989c3c8cfb3df047d305899dfd4c2d6669bc8bfdb2b1ba05d81155c9`). | BSD-2-Clause; notice included. |
| `vendor/xlsx.full.min.js` | `xlsx@0.18.5` (SheetJS Community Edition) | Hash matched npm tarball `xlsx-0.18.5.tgz` (SHA-256 `5b23e25faa2472e50679e5f6ee52fced3ae4c4b1e46e8dfebb221c59747461ee`). | Apache-2.0; notice included. |
| `vendor/zip.min.js` | `@zip.js/zip.js@2.8.36` | Hash matched npm tarball `zip.js-zip.js-2.8.36.tgz` (SHA-256 `d6e9c5b01377f0f40660ef12e5bf33e3dec2fb98bb905311334231a7e809dde8`). | BSD-3-Clause; notice included. |
| `vendor/tailwind.js` | Tailwind browser runtime **3.4.17** | Exact byte match to https://cdn.tailwindcss.com/3.4.17 (SHA-256 `176e894661aa9cdc9a5cba6c720044cbbf7b8bd80d1c9a142a7c24b1b6c50d15`). npm `tailwindcss@3.4.17` tarball SHA-256 `c42aab85fa6442055980e2ce61b4328f64a25abef44907feb75bd90681331d2a`. CDN source map unavailable. | MIT; source notices and conservative lockfile coverage included; complete component provenance not established. |
| `vendor/lucide.js` | `lucide@1.28.0` | Hash matched npm tarball `lucide-1.28.0.tgz` (SHA-256 `82097fd2d97374f562dbb16232b85330c56bc777762c3b99a3734f29147b7b59`). | ISC; notice included. |

Available source-backed notices for bundled runtime libraries are in `third-party-licenses/`. Direct development/test dependencies are locked in root `package-lock.json`: `@playwright/test` 1.57.0 (Apache-2.0), `ajv` 8.21.0 (MIT) and `jsonc-parser` 3.3.1 (MIT); their transitive packages and exact versions are also recorded in that lockfile. CI-only Python fixture/verifier tools are pinned in `.github/workflows/regression.yml`: Pillow 11.3.0, ReportLab 4.4.4, python-docx 1.2.0, xlwt 1.3.0, openpyxl 3.1.5, and pyzipper 0.3.6. These tools are not included in the office distribution. The distribution includes the browser app, OCR core and models, format parsers, and ZIP implementation. It requires no Node.js, Python, package installation, local server, or internet connection from the office user.

Known operating limits: OCR requires Web Workers and WebAssembly; enterprise browser policies can disable them. Users must review OCR output when accuracy is uncertain. Text redaction does not erase the original source file. Actual office/browser compatibility is subject to subsequent user acceptance testing. For the release status, see `RELEASE_GATE.md` in the repository.


## L1 bundle examination

Application baseline: `8d7f72bb45f9e979afcbcdf95139792e44f1379a`. No application code changed.

All 11 distributed JavaScript/WASM-wrapper files were compared (the two OCR engine files after decoding) with their exact upstream npm tarballs or CDN bytes. The two compressed language model files retain the previous tessdata provenance. The inline `tesseractWorkerCode` script text of the offline edition is byte-for-byte identical to the npm 5.1.1 worker (ignoring surrounding whitespace). Other inline application scripts are original application code; the CDN edition also references network libraries which are not included in the offline archive.

- Tesseract: examined both upstream `.LICENSE.txt` files and the worker, main and ESM maps. All 12 worker map dependency source-file entries (10 distinct packages) match the corresponding exact npm source file bytes from the v5.1.1 build lock. The original extracted license files are included in the notice group.
- Tesseract core: examined the v5.1.1 source commit `027867a5ab2e2e5b3736757b199b39e07706cf99` build scripts, pinned submodules and Emscripten 3.1.38. The two distributed WASM wrappers match the npm package. Added the native dependency and toolchain notices (build provenance, not a symbol-level SBOM).
- Mammoth: the exact npm minified browser bundle matches; its unminified companion lists 17 modules including Mammoth itself. JSZip's nested browser bundle has its own source-lock candidate coverage. `dingbat-to-unicode@1.0.1` has no notice in its npm package. The author added the full BSD-2-Clause text in 1.0.2; that text is now included.
- PDF.js: compared both minified files and examined their package's corresponding non-minified maps. Added upstream copyright/Apache notices for Glyph & Cog CCITT/flate ports and Opera MurmurHash3.
- SheetJS: the exact xlsx.full.min.js matches; examined the full source map (no sourcesContent), codepage version marker, non-minified xlsx.js and dependency metadata. Components with unconfirmed inclusion or version are identified as such.
- zip.js: exact bundle match, examined the release source build configuration. The inline WASM and JS compression code correspond to zlib-streams and zlib-streams-ts byte-matched upstream commits, respectively, as identified below. The WASM stream source commit has no standalone license file; the exact npm wrapper header and pinned zlib notice are included.
- Lucide: compared the exact npm UMD bundle and examined the source map and package license, including Feather notices already present.
- Tailwind: exact CDN byte match, corrected the earlier version error. Examined the explicit bundle license banners (fill-range, is-number, to-regex-range, cssesc) and v3.4.17 npm source/lock. The CDN file has no source map. Conservative source-lock notices are supplied without claiming that all of them are bundled or that they exhaust the browser bundle.

### Source-backed notice index

`third-party-licenses/NOTICE_INDEX.json` records each notice's originating source, license declaration, byte offset, length, SHA-256 and qualification. The archive test checks the exact indexed notice bytes and rejects missing, empty or corrupt notices. Candidate coverage is not evidence of exact CDN membership. The index has a separate unresolved list; its presence does not imply that the missing notice was supplied.

| Component | License/source declaration | Notice file | Qualification |
|---|---|---|---|
| Lucide-1.28.0-ISC | see original notice | Lucide-1.28.0-ISC.txt | direct package notice |
| Mammoth-1.6.0-BSD-2-Clause | see original notice | Mammoth-1.6.0-BSD-2-Clause.txt | direct package notice |
| PDF.js-3.11.174-Apache-2.0 | see original notice | PDF.js-3.11.174-Apache-2.0.txt | direct package notice |
| SheetJS-0.18.5-Apache-2.0 | see original notice | SheetJS-0.18.5-Apache-2.0.txt | direct package notice |
| Tesseract-tessdata-Apache-2.0 | see original notice | Tesseract-tessdata-Apache-2.0.txt | direct package notice |
| Tesseract.js-5.1.1-Apache-2.0 | see original notice | Tesseract.js-5.1.1-Apache-2.0.txt | direct package notice |
| Tesseract.js-core-5.1.1-Apache-2.0 | see original notice | Tesseract.js-core-5.1.1-Apache-2.0.txt | direct package notice |
| zip.js-2.8.36-BSD-3-Clause | see original notice | zip.js-2.8.36-BSD-3-Clause.txt | direct package notice |
| base64-js@1.5.1 | MIT | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| bmp-js@0.1.0 | MIT | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| buffer@6.0.3 | MIT | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| idb-keyval@6.2.0 | Apache-2.0 | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| ieee754@1.2.1 | BSD-3-Clause | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| is-electron@2.2.2 | MIT | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| is-url@1.2.4 | MIT | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| regenerator-runtime@0.13.11 | MIT | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| wasm-feature-detect@1.2.11 | Apache-2.0 | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| zlibjs@0.3.1 | MIT | Tesseract.js-5.1.1-bundled-components.txt | exact source-map match |
| tesseract.min.js.LICENSE.txt | upstream extracted notices | Tesseract.js-5.1.1-bundled-components.txt | source notice |
| worker.min.js.LICENSE.txt | upstream extracted notices | Tesseract.js-5.1.1-bundled-components.txt | source notice |
| @xmldom/xmldom@0.8.6 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| base64-js@1.5.1 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| bluebird@3.4.7 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| buffer@4.9.1 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| ieee754@1.1.8 | BSD-3-Clause | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| inherits@2.0.1 | ISC | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| isarray@1.0.0 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| jszip@3.7.1 | (MIT OR GPL-3.0-or-later) | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| lop@0.4.1 | BSD-2-Clause | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| option@0.2.4 | BSD-2-Clause | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| path-browserify@0.0.0 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| process@0.11.9 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| underscore@1.13.1 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| util@0.10.3 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| xmlbuilder@10.0.0 | MIT | Mammoth-1.6.0-bundled-components.txt | upstream unminified browser bundle module header |
| pako@1.0.5 | (MIT AND Zlib) | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| lie@3.3.0 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| immediate@3.0.6 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| readable-stream@2.3.6 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| core-util-is@1.0.2 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| safe-buffer@5.1.1 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| string_decoder@0.10.31 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| process-nextick-args@1.0.7 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| util-deprecate@1.0.2 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; internal mini-bundle has no map |
| giflib@fa37672085ce4b3d62c51627ab3c8cf2dda8009a | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| leptonica@4af068b56a9674da915debea4ed7e1b9885b17e8 | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| libjpeg@6c0fcb8ddee365e7abc4d332662b06900612e923 | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| libpng@a37d4836519517bdce6cb9d956092321eca3e73b | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| libwebp@20ef03ee351d4ff03fc5ff3ec4804a879d1b9d5c | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| openlibm@ae2d91698508701c83cab83714d42a1146dccf85 | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| tesseract@e20b1c6553c8f68c4bbff1feef0a64064959a427 | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| zlib@21767c654d31d2dccdde4330529775c6c5fd5389 | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| emscripten@3.1.38 | see exact upstream notice | Tesseract-core-5.1.1-native-components.txt | core v5.1.1 build script / pinned submodule; Emscripten toolchain pinned |
| libtiff@b51bb157123264e26d34c09cc673d213aea61fc7 | libtiff permissive | Tesseract-core-5.1.1-native-components.txt | core build script / pinned submodule |
| zlib-streams@e6fd979ae7f9075f447775556b877c2131ddf90f | BSD-3-Clause | zip.js-2.8.36-bundled-components.txt | upstream distribution byte match |
| zlib-streams-ts@a4af77d6dc83c15dd59e539b0497aa68992daada | MIT | zip.js-2.8.36-bundled-components.txt | upstream distribution byte match |
| zlib@5a82f71ed1dfc0bec044d9702463dbdf84ea3b71 | Zlib | zip.js-2.8.36-bundled-components.txt | zlib-streams matched submodule |
| ccitt.js | Apache-2.0 | PDF.js-3.11.174-component-notices.txt | exact source-map notice and full package license |
| flate_stream.js | Apache-2.0 | PDF.js-3.11.174-component-notices.txt | exact source-map notice and full package license |
| murmurhash3.js | Apache-2.0 | PDF.js-3.11.174-component-notices.txt | exact source-map notice and full package license |
| codepage@1.15.0 | Apache-2.0 | SheetJS-0.18.5-component-notices.txt | source notice |
| crc-32@1.2.0 | Apache-2.0 | SheetJS-0.18.5-component-notices.txt | SheetJS source/metadata; dependency version not all independently byte matched |
| cfb@1.2.1 | Apache-2.0 | SheetJS-0.18.5-component-notices.txt | SheetJS source/metadata; dependency version not all independently byte matched |
| ssf@0.11.2 | Apache-2.0 | SheetJS-0.18.5-component-notices.txt | SheetJS source/metadata; dependency version not all independently byte matched |
| adler-32@1.3.1 | Apache-2.0 | SheetJS-0.18.5-component-notices.txt | SheetJS source/metadata; dependency version not all independently byte matched |
| wmf@1.0.2 | Apache-2.0 | SheetJS-0.18.5-component-notices.txt | SheetJS source/metadata; dependency version not all independently byte matched |
| word@0.3.0 | Apache-2.0 | SheetJS-0.18.5-component-notices.txt | SheetJS source/metadata; dependency version not all independently byte matched |
| tailwindcss@3.4.17 | MIT | Tailwind-CSS-3.4.17-MIT.txt | exact CDN bundle match / upstream source notices |
| tailwindcss@3.4.17 src/css/LICENSE | MIT | Tailwind-CSS-3.4.17-MIT.txt | exact CDN bundle match / upstream source notices |
| tailwindcss@3.4.17 src/value-parser/LICENSE | MIT | Tailwind-CSS-3.4.17-MIT.txt | exact CDN bundle match / upstream source notices |
| @alloc/quick-lru@5.2.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @isaacs/cliui@8.0.2 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @jridgewell/gen-mapping@0.3.3 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @jridgewell/resolve-uri@3.1.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @jridgewell/set-array@1.1.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @jridgewell/sourcemap-codec@1.4.14 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @jridgewell/sourcemap-codec@1.4.15 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @jridgewell/trace-mapping@0.3.18 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @nodelib/fs.scandir@2.1.5 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @nodelib/fs.stat@2.0.5 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @nodelib/fs.walk@1.2.8 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| @pkgjs/parseargs@0.11.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| ansi-regex@5.0.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| ansi-regex@6.1.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| ansi-styles@4.3.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| ansi-styles@6.2.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| any-promise@1.3.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| anymatch@3.1.2 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| arg@5.0.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| balanced-match@1.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| binary-extensions@2.2.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| brace-expansion@2.0.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| braces@3.0.3 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| camelcase-css@2.0.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| chokidar@3.6.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| color-convert@2.0.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| color-name@1.1.4 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| commander@4.1.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| cross-spawn@7.0.3 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| cssesc@3.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| didyoumean@1.2.2 | Apache-2.0 | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| emoji-regex@8.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| emoji-regex@9.2.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| fast-glob@3.3.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| fastq@1.11.0 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| fill-range@7.1.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| foreground-child@3.3.0 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| fsevents@2.3.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| function-bind@1.1.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| glob@10.4.5 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| glob-parent@5.1.2 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| glob-parent@6.0.2 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| hasown@2.0.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| is-binary-path@2.1.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| is-core-module@2.15.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| is-extglob@2.1.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| is-fullwidth-code-point@3.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| is-glob@4.0.3 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| is-number@7.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| isexe@2.0.0 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| jackspeak@3.4.3 | BlueOak-1.0.0 | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| jiti@1.21.6 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| lilconfig@3.1.3 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| lines-and-columns@1.2.4 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| lru-cache@10.4.3 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| merge2@1.4.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| micromatch@4.0.8 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| minimatch@9.0.5 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| minipass@7.1.2 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| mz@2.7.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| nanoid@3.3.7 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| normalize-path@3.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| object-assign@4.1.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| object-hash@3.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| package-json-from-dist@1.0.1 | BlueOak-1.0.0 | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| path-key@3.1.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| path-parse@1.0.7 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| path-scurry@1.11.1 | BlueOak-1.0.0 | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| picocolors@1.1.1 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| picomatch@2.3.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| pify@2.3.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| pirates@4.0.4 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| postcss@8.4.47 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| postcss-import@15.1.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| postcss-js@4.0.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| postcss-load-config@4.0.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| postcss-nested@6.2.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| postcss-selector-parser@6.1.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| postcss-value-parser@4.2.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| queue-microtask@1.2.3 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| read-cache@1.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| readdirp@3.6.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| resolve@1.22.8 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| reusify@1.0.4 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| run-parallel@1.2.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| shebang-command@2.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| shebang-regex@3.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| signal-exit@4.1.0 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| source-map-js@1.2.1 | BSD-3-Clause | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| string-width@4.2.3 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| string-width@5.1.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| strip-ansi@6.0.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| strip-ansi@7.1.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| sucrase@3.35.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| supports-preserve-symlinks-flag@1.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| thenify@3.3.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| thenify-all@1.6.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| to-regex-range@5.0.1 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| ts-interface-checker@0.1.13 | Apache-2.0 | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| util-deprecate@1.0.2 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| which@2.0.2 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| wrap-ansi@8.1.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| yaml@2.6.0 | ISC | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| set-immediate-shim@1.0.1 | MIT | JSZip-3.7.1-source-lock-notices.txt | JSZip v3.7.1 source-lock candidate; exact upstream tag license |
| wrap-ansi@7.0.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; CDN membership/version not independently established |
| dingbat-to-unicode@1.0.1 | BSD-2-Clause | Mammoth-1.6.0-bundled-components.txt | bundled; 1.0.1 has no notice file; notice that the author published in 1.0.2 with the same license declaration |
| eastasianwidth@0.2.0 | MIT | Tailwind-3.4.17-source-lock-notices.txt | conservative source-lock coverage; code not found in the CDN bundle; 0.2.0 has no notice file; notice that the maintainer published later |

### Unresolved notice and provenance items

- dlv@1.1.3: MIT; code found in the Tailwind CDN bundle; no upstream notice text exists
  - Evidence: the bundle contains the complete `dlv` function. The npm tarball (SHA-256 `7c316193a4d49e70b3f552e4d52573ecb5b8154075f049cb30c9c2dc9ebb7c90`), source tag `1.1.3` and the full repository history contain no license file and no copyright line. `package.json` declares MIT and names the author Jason Miller. The README links to an external page for the MIT text.
  - No notice was written here in the place of the author. Version 1.1.3 is the newest version.
- Exact CDN source-map/component membership and complete native/WASM symbol-level closure remain unverified. The notice inclusion test does not establish completeness of licenses or legal sufficiency.
