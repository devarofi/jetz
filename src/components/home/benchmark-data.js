// Written by benchmark/export-landing.mjs. Do not edit: run the benchmark again.
export const BENCHMARK = {
    "env": {
        "date": "2027-01-01",
        "jetz": "1.7.0",
        "commit": "d30c931",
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
                "vanilla": 14.09,
                "jetz": 34.44,
                "react": 40.63,
                "vue": 44.42
            }
        },
        {
            "id": "create1k",
            "label": "Create 1,000 rows",
            "ms": {
                "vanilla": 12.54,
                "jetz": 55.39,
                "react": 22.69,
                "vue": 28.77
            }
        },
        {
            "id": "create10k",
            "label": "Create 10,000 rows",
            "ms": {
                "vanilla": 167.38,
                "jetz": 452.32,
                "react": 680.09,
                "vue": 491.21
            }
        },
        {
            "id": "replace10k",
            "label": "Replace all 10,000 rows",
            "ms": {
                "vanilla": 224.73,
                "jetz": 551.44,
                "react": 799.84,
                "vue": 564.08
            }
        },
        {
            "id": "partial10k",
            "label": "Update every 10th row · 10,000",
            "ms": {
                "vanilla": 1.82,
                "jetz": 7.26,
                "react": 62.45,
                "vue": 205.23
            }
        },
        {
            "id": "select10k",
            "label": "Select one row · 10,000",
            "ms": {
                "vanilla": 0.41,
                "jetz": 0.5,
                "react": 64.34,
                "vue": 204.82
            }
        },
        {
            "id": "swap10k",
            "label": "Swap rows 2 and 999 · 10,000",
            "ms": {
                "vanilla": 0.48,
                "jetz": 11.96,
                "react": 93.94,
                "vue": 200.16
            }
        },
        {
            "id": "remove10k",
            "label": "Remove one row · 10,000",
            "ms": {
                "vanilla": 0.47,
                "jetz": 2.44,
                "react": 70.71,
                "vue": 202.29
            }
        },
        {
            "id": "clear10k",
            "label": "Clear 10,000 rows",
            "ms": {
                "vanilla": 119.1,
                "jetz": 188.32,
                "react": 196.53,
                "vue": 197.23
            }
        }
    ],
    "gzipKb": {
        "vanilla": 0.7,
        "jetz": 20,
        "react": 68.1,
        "vue": 25.9
    },
    "heapMb": {
        "vanilla": 7.8,
        "jetz": 51.9,
        "react": 53.3,
        "vue": 66.9
    }
};
