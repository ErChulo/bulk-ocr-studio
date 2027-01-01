                    const isFileProtocol = window.location.protocol === 'file:';
                    const tesseractOpts = {
                        logger: m => {
                            if (m && m.status) {
                                statusTextEl.textContent = `${m.status} (${Math.round((m.progress || 0) * 100)}%)`;
                            }
                        }
                    };
                    if (isFileProtocol) {
                        // Under file:// protocol, avoid fetching external worker script over disk (CORS/origin null error). Use default blob worker or omit workerPath.
                        delete tesseractOpts.workerPath;
                        tesseractOpts.workerBlobURL = true;
                    }
