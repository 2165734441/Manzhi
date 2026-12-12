# Bundled components

These local assets are redistributed with Manzhi to support offline PDF reading, OCR and backup. Original license texts are retained in their folders.

| Component | Version | License / source |
| --- | --- | --- |
| PDF.js / pdfjs-dist, including TextLayer CSS | 6.5.438 | Apache-2.0; pdfjs/LICENSE; https://github.com/mozilla/pdf.js |
| Tesseract.js browser and worker bundle | 7.0.0 | Apache-2.0; tesseract/LICENSE.md; https://github.com/naptha/tesseract.js |
| Tesseract.js Core WASM variants | 7.0.0 | Apache-2.0; tesseract/core/LICENSE; https://github.com/naptha/tesseract.js-core |
| English / Simplified Chinese traineddata | @tesseract.js-data/eng and chi_sim 1.0.0, 4.0.0_best_int | Trained data Apache-2.0; tesseract/lang/LICENSE; https://github.com/naptha/tessdata ; npm package metadata declares MIT and is retained beside the models. |
| fflate | 0.8.4 | MIT; ../../vendor/fflate-LICENSE; https://github.com/101arrowz/fflate |

The PDF TextLayer styles were extracted from the matching pdfjs-dist web/pdf_viewer.css. Other vendor program files are bundled without application-specific changes. Model recognition output remains local.
