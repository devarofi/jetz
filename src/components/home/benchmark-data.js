// Written by benchmark/export-landing.mjs. Do not edit: run the benchmark again.
export const BENCHMARK = {
    "env": {
        "date": "2026-12-31",
        "jetz": "1.5.1",
        "commit": "e68a2a6",
        "cpu": "Intel(R) Core(TM) i7-9700 CPU @ 3.00GHz x8",
        "os": "win32 10.0.22621",
        "browser": "Chrome/159.0.8154.113",
        "samples": 15
    },
    "ops": [
        {
            "id": "startup",
            "label": "Startup · mount + 1,000 rows",
            "ms": {
                "vanilla": 16.7,
                "jetz": 37.93,
                "react": 25.84,
                "vue": 30.97
            }
        },
        {
            "id": "create1k",
            "label": "Create 1,000 rows",
            "ms": {
                "vanilla": 14.92,
                "jetz": 40.2,
                "react": 23.25,
                "vue": 27.52
            }
        },
        {
            "id": "create10k",
            "label": "Create 10,000 rows",
            "ms": {
                "vanilla": 180.93,
                "jetz": 417.37,
                "react": 767.84,
                "vue": 350.89
            }
        },
        {
            "id": "replace10k",
            "label": "Replace all 10,000 rows",
            "ms": {
                "vanilla": 276.89,
                "jetz": 556.09,
                "react": 839.13,
                "vue": 522.57
            }
        },
        {
            "id": "partial10k",
            "label": "Update every 10th row · 10,000",
            "ms": {
                "vanilla": 1.13,
                "jetz": 4.35,
                "react": 89.35,
                "vue": 186.88
            }
        },
        {
            "id": "select10k",
            "label": "Select one row · 10,000",
            "ms": {
                "vanilla": 0.09,
                "jetz": 0.13,
                "react": 83.96,
                "vue": 183.64
            }
        },
        {
            "id": "swap10k",
            "label": "Swap rows 2 and 999 · 10,000",
            "ms": {
                "vanilla": 0.15,
                "jetz": 6.95,
                "react": 106.64,
                "vue": 184.05
            }
        },
        {
            "id": "remove10k",
            "label": "Remove one row · 10,000",
            "ms": {
                "vanilla": 0.12,
                "jetz": 0.25,
                "react": 86.99,
                "vue": 173.63
            }
        },
        {
            "id": "clear10k",
            "label": "Clear 10,000 rows",
            "ms": {
                "vanilla": 114.54,
                "jetz": 144.64,
                "react": 217.84,
                "vue": 164.48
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
        "vanilla": 7.1,
        "jetz": 71.2,
        "react": 52.7,
        "vue": 66.2
    }
};
