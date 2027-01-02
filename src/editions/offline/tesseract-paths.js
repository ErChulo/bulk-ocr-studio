        // A page opened from file:// can run local scripts, but neither it nor a worker can read other local files.
        // Thus the OCR engine and the models are scripts that hold Base64 data. They load only when OCR starts.
        function localOcrData(name) {
            return new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = `./vendor/ocr/${name}.js`;
                script.onload = () => {
                    const data = window.bulkOcrData;
                    delete window.bulkOcrData;
                    if (data) resolve(data);
                    else reject(new Error(`OCR file is not valid: vendor/ocr/${name}.js`));
                };
                script.onerror = () => reject(new Error(`OCR file is missing or blocked: vendor/ocr/${name}.js. Extract the complete ZIP.`));
                document.head.appendChild(script);
                script.remove();
            });
        }

        // One worker holds the engine, the model and the Tesseract.js code. It gives the model to Tesseract.js in
        // place of a download and refuses all other addresses, thus it cannot use the network.
        async function tesseractPaths(lang) {
            const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
            const engine = await localOcrData(simd ? 'tesseract-core-simd-lstm' : 'tesseract-core-lstm');
            const model = await localOcrData(lang);
            const workerUrl = URL.createObjectURL(new Blob([
                Uint8Array.from(atob(engine), c => c.charCodeAt(0)),
                `
{
    const model = "${model}";
    const read = self.fetch.bind(self);
    self.fetch = async url => {
        if (String(url).endsWith('.traineddata.gz')) return new Response(Uint8Array.from(atob(model), c => c.charCodeAt(0)));
        if (String(url).startsWith('data:')) return read(url);
        throw new Error('Network access is not permitted in the offline edition');
    };
}
`,
                document.getElementById('tesseractWorkerCode').textContent
            ], { type: 'text/javascript' }));
            return {
                workerPath: workerUrl,
                workerBlobURL: false,
                corePath: './not-used.js',
                langPath: './not-used',
                cacheMethod: 'none'
            };
        }

