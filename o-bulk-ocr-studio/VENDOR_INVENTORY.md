# Vendored runtime inventory

Inventory for the offline edition. Versions were read from package banners where available; unidentifiable bundled releases remain explicitly unknown rather than guessed.

| Local asset | Library | Version / source evidence | License indicated by asset |
|---|---|---|---|
| `vendor/tesseract.min.js`, `vendor/worker.min.js`, `vendor/tesseract-core/*`, `vendor/eng.traineddata.gz`, `vendor/spa.traineddata.gz` | Tesseract.js, worker, core and language data | Tesseract.js 5.1.1 banner; core/language versions not identified in a reliable banner | Apache-2.0 (Tesseract.js); core and language data need upstream package provenance confirmation |
| `vendor/pdf.min.js`, `vendor/pdf.worker.min.js` | PDF.js | Version not reliably identified from bundle | Apache-2.0 notice in bundle |
| `vendor/mammoth.browser.min.js` | Mammoth.js | Version not reliably identified from bundle | MIT notice in bundle |
| `vendor/xlsx.full.min.js` | SheetJS Community Edition | 0.18.5 banner | Apache-2.0 (confirm against included upstream notice) |
| `vendor/zip.min.js` | zip.js | Version not reliably identified from bundle | MIT notice in bundle |
| `vendor/tailwind.js` | Tailwind CSS browser runtime | 3.4.17 | MIT |
| `vendor/lucide.js` | Lucide icons | 1.28.0 | ISC |
| `vendor` directory | Other runtime assets and worker files | See `RELEASE-MANIFEST.json` generated in the archive for file checksums | Preserve upstream notices; not a legal opinion |

The application’s development/test dependencies are listed and lockfile-pinned in the repository root `package.json` and `package-lock.json`. They are CI/test tools, not office-user runtime requirements. This inventory is evidence, not a complete legal clearance. The release gate remains open until version/provenance and license notices for every vendored binary (including Tesseract core and language data) are confirmed by a maintainer.

Office runtime needs: a supported desktop browser. No Node.js, Python, package installation, local server, or internet connection is required by the intended office use. Verify actual `file://` behavior under the managed browser policy before deployment.
