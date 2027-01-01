// Written by benchmark/export-landing.mjs. Do not edit: run the benchmark again.
export const BENCHMARK = {
    "env": {
        "date": "2027-01-01",
        "jetz": "1.7.0",
        "commit": "caa0b27",
        "cpu": "Intel(R) Xeon(R) Processor @ 2.30GHz x1",
        "os": "linux 6.18.44-fc-v5796",
        "browser": "HeadlessChrome/158.0.8127.0",
        "samples": 15
    },
    "ops": [
        {
            "id": "startup",
            "label": "Startup · mount + 1,000 rows",
            "ms": {
                "vanilla": 15.27,
                "jetz": 35.85,
                "react": 44.44,
                "vue": 43.84
            }
        },
        {
            "id": "create1k",
            "label": "Create 1,000 rows",
            "ms": {
                "vanilla": 13.36,
                "jetz": 58.47,
                "react": 24.17,
                "vue": 29.03
            }
        },
        {
            "id": "create10k",
            "label": "Create 10,000 rows",
            "ms": {
                "vanilla": 175.11,
                "jetz": 515.82,
                "react": 807.18,
                "vue": 503.27
            }
        },
        {
            "id": "replace10k",
            "label": "Replace all 10,000 rows",
            "ms": {
                "vanilla": 227.39,
                "jetz": 603.83,
                "react": 823.74,
                "vue": 559.2
            }
        },
        {
            "id": "partial10k",
            "label": "Update every 10th row · 10,000",
            "ms": {
                "vanilla": 1.9,
                "jetz": 7.16,
                "react": 67.52,
                "vue": 195.49
            }
        },
        {
            "id": "select10k",
            "label": "Select one row · 10,000",
            "ms": {
                "vanilla": 0.42,
                "jetz": 0.55,
                "react": 66.96,
                "vue": 200.74
            }
        },
        {
            "id": "swap10k",
            "label": "Swap rows 2 and 999 · 10,000",
            "ms": {
                "vanilla": 0.51,
                "jetz": 13.03,
                "react": 87.35,
                "vue": 194.14
            }
        },
        {
            "id": "remove10k",
            "label": "Remove one row · 10,000",
            "ms": {
                "vanilla": 0.48,
                "jetz": 0.71,
                "react": 76.7,
                "vue": 219.9
            }
        },
        {
            "id": "clear10k",
            "label": "Clear 10,000 rows",
            "ms": {
                "vanilla": 124.4,
                "jetz": 159.79,
                "react": 214.93,
                "vue": 182.73
            }
        }
    ],
    "gzipKb": {
        "vanilla": 0.7,
        "jetz": 19.9,
        "react": 68.1,
        "vue": 25.9
    },
    "heapMb": {
        "vanilla": 7.8,
        "jetz": 60.9,
        "react": 53.3,
        "vue": 66.9
    }
};
