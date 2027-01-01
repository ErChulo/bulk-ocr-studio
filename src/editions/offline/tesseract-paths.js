                    // The worker source is embedded in this HTML. Never fall back to Tesseract's CDN default.
                    const tesseractPaths = {
                        workerPath: URL.createObjectURL(new Blob([document.getElementById('tesseractWorkerCode').textContent], { type: 'text/javascript' })),
                        workerBlobURL: false,
                        corePath: './vendor/core/',
                        langPath: './vendor/langs'
                    };
