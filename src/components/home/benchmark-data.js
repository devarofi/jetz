// Written by benchmark/export-landing.mjs. Do not edit: run the benchmark again.
export const BENCHMARK = {
    "env": {
        "date": "2027-01-01",
        "jetz": "1.7.0",
        "commit": "955a8e1",
        "cpu": "Intel(R) Xeon(R) Processor @ 2.10GHz x1",
        "os": "linux 6.18.44-fc-v5796",
        "browser": "HeadlessChrome/158.0.8127.0",
        "samples": 15
    },
    "ops": [
        {
            "id": "startup",
            "label": "Startup · mount + 1,000 rows",
            "ms": {
                "vanilla": 17.03,
                "jetz": 43.37,
                "react": 51.32,
                "vue": 50.17
            }
        },
        {
            "id": "create1k",
            "label": "Create 1,000 rows",
            "ms": {
                "vanilla": 14.45,
                "jetz": 72.83,
                "react": 27.35,
                "vue": 33.01
            }
        },
        {
            "id": "create10k",
            "label": "Create 10,000 rows",
            "ms": {
                "vanilla": 194.14,
                "jetz": 594.69,
                "react": 904.96,
                "vue": 530.75
            }
        },
        {
            "id": "replace10k",
            "label": "Replace all 10,000 rows",
            "ms": {
                "vanilla": 260.28,
                "jetz": 663.54,
                "react": 1106.84,
                "vue": 621.23
            }
        },
        {
            "id": "partial10k",
            "label": "Update every 10th row · 10,000",
            "ms": {
                "vanilla": 1.96,
                "jetz": 7.59,
                "react": 82.95,
                "vue": 220.19
            }
        },
        {
            "id": "select10k",
            "label": "Select one row · 10,000",
            "ms": {
                "vanilla": 0.43,
                "jetz": 0.53,
                "react": 86.81,
                "vue": 213.57
            }
        },
        {
            "id": "swap10k",
            "label": "Swap rows 2 and 999 · 10,000",
            "ms": {
                "vanilla": 0.54,
                "jetz": 14.58,
                "react": 112.58,
                "vue": 207.3
            }
        },
        {
            "id": "remove10k",
            "label": "Remove one row · 10,000",
            "ms": {
                "vanilla": 0.49,
                "jetz": 0.67,
                "react": 94.59,
                "vue": 218.74
            }
        },
        {
            "id": "clear10k",
            "label": "Clear 10,000 rows",
            "ms": {
                "vanilla": 118.39,
                "jetz": 182.5,
                "react": 232.08,
                "vue": 190.26
            }
        }
    ],
    "gzipKb": {
        "vanilla": 0.7,
        "jetz": 19.8,
        "react": 68.1,
        "vue": 25.9
    },
    "heapMb": {
        "vanilla": 7,
        "jetz": 71.1,
        "react": 52.6,
        "vue": 66.1
    }
};
