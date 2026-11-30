# Track B — Dropout Pilot Results

Captured 2026-11-30T06:03:07.687224+00:00. Exploratory pipeline/variance pilot only; these results do not establish algorithm superiority.

## Execution

- Channel: whole-symbol/strand dropout; methods: BASELINE, FOUNTAIN, CAAR.
- Configuration: 30 trials per method/dataset/condition; master seed `20261129`; GC 40–60%; maximum homopolymer 3.
- Options: `{"caarMaximumOverhead": 5, "caarMinimumOverhead": 0.1, "caarSafetyFactor": 1.5, "fountainOverhead": 1.5, "fountainSymbolSize": 64, "reedSolomonParityLength": 16}`.
- Evaluation accounting: planned 2160; completed 2160; failed 0; unsupported 0.
- All conditions were supported as planned; unsupported trials are zero.
- One normal worker completed all trials at attempt count 1; there were no worker retries or stale-trial recoveries.
- Legacy evaluations using rejected fixtures are reported separately and excluded from this track.

### Evaluations

| Evaluation ID | Dataset(s) | Planned | Completed | Failed | Unsupported | Evidence |
|---|---|---:|---:|---:|---:|---|
| cmx1ymbb7000hpu20lhtwgbj0 | txt-1k.txt | 360 | 360 | 0 | 0 | [exports](./evaluations/track-b-txt-1k/) |
| cmx1ymbhg000jpu205zis66f1 | csv-1k.csv | 360 | 360 | 0 | 0 | [exports](./evaluations/track-b-csv-1k/) |
| cmx1ymbn1000lpu20839poyby | txt-10k.txt | 360 | 360 | 0 | 0 | [exports](./evaluations/track-b-txt-10k/) |
| cmx1z786k000npu20t7d3rqob | csv-10k.csv | 360 | 360 | 0 | 0 | [exports](./evaluations/track-b-csv-10k/) |
| cmx1z78bn000ppu20qt4a32vt | txt-100k.txt | 360 | 360 | 0 | 0 | [exports](./evaluations/track-b-txt-100k/) |
| cmx2u1tel0001g8vhh0f3h0oo | csv-100k.csv | 360 | 360 | 0 | 0 | [exports](./evaluations/track-b-csv-100k/) |

### Dataset identity

| Fixture | Actual bytes | SHA-256 |
|---|---:|---|
| txt-1k.txt | 1,070 | `9a6993fbea0bd826b701eaf4e84e03b98e74624ed6945a8584e35c9da0ec7f49` |
| csv-1k.csv | 1,079 | `aa721f0261a44c227c0d2b91c9b0502e653b501bb5704e4a4cc32ffab0945ddb` |
| txt-10k.txt | 10,290 | `090425fa4090165ead48e8b554d6c39d839892775c4a200cccf3ba074f2be57a` |
| csv-10k.csv | 10,298 | `69e9681cf826fb6ce9b9c32039f8a7b6852a20b6f70c26bab687ee3b04832b4c` |
| txt-100k.txt | 102,486 | `c8a0065957825ddd6b549ffd01558e6d57bcf0b7be95a195fe9b864ce4c18d1d` |
| csv-100k.csv | 102,491 | `e6f6a07f3497b97f9630c13e3a3296b08c7e29d7b3fe71d0db0de48b6b4098ad` |

## Outcomes by requested condition

Binary outcomes are `successes / attempted sample count [95% Wilson lower, upper]`. Recovery, exact reconstruction, decode completion, and realized error rate are kept distinct. Realized-rate entries give mean ± sample SD, median, Student-t 95% interval, and n.

| Dataset | Requested rate | Method | Recovery (95% Wilson) | Exact reconstruction (95% Wilson) | Decode completed (95% Wilson) | Realized rate % (mean ± SD; median; t95; n) |
|---|---:|---|---|---|---|---|
| txt-1k.txt | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-1k.txt | 0% | FOUNTAIN | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-1k.txt | 0% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-1k.txt | 5% | BASELINE | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 1.667 ± 9.129; median 0.000; t95 [-1.742, 5.075], n=30 |
| txt-1k.txt | 5% | FOUNTAIN | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 4.341 ± 2.912; median 4.651; t95 [3.254, 5.428], n=30 |
| txt-1k.txt | 5% | CAAR | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 3.651 ± 3.233; median 4.762; t95 [2.444, 4.858], n=30 |
| txt-1k.txt | 20% | BASELINE | 19/30 [45.5, 78.1]% | 19/30 [45.5, 78.1]% | 19/30 [45.5, 78.1]% | 21.667 ± 31.303; median 0.000; t95 [9.979, 33.354], n=30 |
| txt-1k.txt | 20% | FOUNTAIN | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 21.240 ± 6.598; median 20.930; t95 [18.777, 23.704], n=30 |
| txt-1k.txt | 20% | CAAR | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 20.897 ± 7.868; median 21.154; t95 [17.960, 23.835], n=30 |
| txt-1k.txt | 50% | BASELINE | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 56.667 ± 31.441; median 50.000; t95 [44.928, 68.405], n=30 |
| txt-1k.txt | 50% | FOUNTAIN | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 50.465 ± 8.444; median 51.163; t95 [47.313, 53.618], n=30 |
| txt-1k.txt | 50% | CAAR | 8/30 [14.2, 44.4]% | 8/30 [14.2, 44.4]% | 8/30 [14.2, 44.4]% | 50.148 ± 8.864; median 50.000; t95 [46.839, 53.458], n=30 |
| csv-1k.csv | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-1k.csv | 0% | FOUNTAIN | 26/30 [70.3, 94.7]% | 26/30 [70.3, 94.7]% | 26/30 [70.3, 94.7]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-1k.csv | 0% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-1k.csv | 5% | BASELINE | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 1.667 ± 9.129; median 0.000; t95 [-1.742, 5.075], n=30 |
| csv-1k.csv | 5% | FOUNTAIN | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 5.194 ± 3.213; median 4.651; t95 [3.994, 6.394], n=30 |
| csv-1k.csv | 5% | CAAR | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 5.873 ± 5.405; median 4.762; t95 [3.855, 7.891], n=30 |
| csv-1k.csv | 20% | BASELINE | 26/30 [70.3, 94.7]% | 26/30 [70.3, 94.7]% | 26/30 [70.3, 94.7]% | 6.667 ± 17.287; median 0.000; t95 [0.212, 13.121], n=30 |
| csv-1k.csv | 20% | FOUNTAIN | 23/30 [59.1, 88.2]% | 23/30 [59.1, 88.2]% | 23/30 [59.1, 88.2]% | 18.915 ± 5.817; median 18.605; t95 [16.743, 21.087], n=30 |
| csv-1k.csv | 20% | CAAR | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 16.795 ± 6.184; median 15.385; t95 [14.486, 19.104], n=30 |
| csv-1k.csv | 50% | BASELINE | 5/30 [7.3, 33.6]% | 5/30 [7.3, 33.6]% | 5/30 [7.3, 33.6]% | 70.000 ± 38.507; median 100.000; t95 [55.623, 84.377], n=30 |
| csv-1k.csv | 50% | FOUNTAIN | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 52.171 ± 7.035; median 52.326; t95 [49.544, 54.797], n=30 |
| csv-1k.csv | 50% | CAAR | 6/30 [9.5, 37.3]% | 6/30 [9.5, 37.3]% | 6/30 [9.5, 37.3]% | 52.074 ± 7.068; median 51.111; t95 [49.435, 54.713], n=30 |
| txt-10k.txt | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-10k.txt | 0% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-10k.txt | 0% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-10k.txt | 5% | BASELINE | 18/30 [42.3, 75.4]% | 18/30 [42.3, 75.4]% | 18/30 [42.3, 75.4]% | 4.545 ± 6.203; median 0.000; t95 [2.230, 6.861], n=30 |
| txt-10k.txt | 5% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 4.847 ± 1.201; median 5.211; t95 [4.399, 5.295], n=30 |
| txt-10k.txt | 5% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.930 ± 1.567; median 5.263; t95 [4.345, 5.515], n=30 |
| txt-10k.txt | 20% | BASELINE | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 21.818 ± 12.989; median 18.182; t95 [16.969, 26.668], n=30 |
| txt-10k.txt | 20% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 20.397 ± 2.412; median 20.471; t95 [19.496, 21.298], n=30 |
| txt-10k.txt | 20% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 20.084 ± 2.446; median 19.748; t95 [19.171, 20.997], n=30 |
| txt-10k.txt | 50% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 49.697 ± 15.237; median 50.000; t95 [44.008, 55.386], n=30 |
| txt-10k.txt | 50% | FOUNTAIN | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 49.785 ± 2.548; median 49.504; t95 [48.833, 50.736], n=30 |
| txt-10k.txt | 50% | CAAR | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 49.976 ± 2.428; median 49.881; t95 [49.070, 50.883], n=30 |
| csv-10k.csv | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-10k.csv | 0% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-10k.csv | 0% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-10k.csv | 5% | BASELINE | 15/30 [33.2, 66.8]% | 15/30 [33.2, 66.8]% | 15/30 [33.2, 66.8]% | 5.758 ± 6.954; median 4.545; t95 [3.161, 8.354], n=30 |
| csv-10k.csv | 5% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 5.244 ± 0.981; median 5.335; t95 [4.878, 5.610], n=30 |
| csv-10k.csv | 5% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.965 ± 1.757; median 4.737; t95 [4.309, 5.621], n=30 |
| csv-10k.csv | 20% | BASELINE | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 4/30 [5.3, 29.7]% | 15.758 ± 11.433; median 13.636; t95 [11.489, 20.026], n=30 |
| csv-10k.csv | 20% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 20.008 ± 2.164; median 19.727; t95 [19.200, 20.816], n=30 |
| csv-10k.csv | 20% | CAAR | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 20.098 ± 2.662; median 20.168; t95 [19.104, 21.092], n=30 |
| csv-10k.csv | 50% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 46.667 ± 13.659; median 45.455; t95 [41.567, 51.766], n=30 |
| csv-10k.csv | 50% | FOUNTAIN | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 2/30 [1.8, 21.3]% | 49.876 ± 2.598; median 50.124; t95 [48.906, 50.846], n=30 |
| csv-10k.csv | 50% | CAAR | 6/30 [9.5, 37.3]% | 6/30 [9.5, 37.3]% | 6/30 [9.5, 37.3]% | 49.873 ± 2.634; median 50.239; t95 [48.889, 50.856], n=30 |
| txt-100k.txt | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-100k.txt | 0% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-100k.txt | 0% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-100k.txt | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.752 ± 2.228; median 4.455; t95 [3.921, 5.584], n=30 |
| txt-100k.txt | 5% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 4.965 ± 0.360; median 4.956; t95 [4.830, 5.099], n=30 |
| txt-100k.txt | 5% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.943 ± 0.496; median 4.950; t95 [4.757, 5.128], n=30 |
| txt-100k.txt | 20% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 19.505 ± 3.352; median 19.802; t95 [18.254, 20.756], n=30 |
| txt-100k.txt | 20% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 19.899 ± 0.639; median 19.750; t95 [19.661, 20.138], n=30 |
| txt-100k.txt | 20% | CAAR | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 19.859 ± 1.018; median 19.826; t95 [19.479, 20.239], n=30 |
| txt-100k.txt | 50% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 50.198 ± 6.037; median 50.990; t95 [47.944, 52.452], n=30 |
| txt-100k.txt | 50% | FOUNTAIN | 18/30 [42.3, 75.4]% | 18/30 [42.3, 75.4]% | 18/30 [42.3, 75.4]% | 50.074 ± 0.651; median 50.037; t95 [49.831, 50.317], n=30 |
| txt-100k.txt | 50% | CAAR | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 28/30 [78.7, 98.2]% | 50.074 ± 0.654; median 50.096; t95 [49.830, 50.319], n=30 |
| csv-100k.csv | 0% | BASELINE | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-100k.csv | 0% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-100k.csv | 0% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-100k.csv | 5% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 4.785 ± 1.876; median 4.950; t95 [4.085, 5.486], n=30 |
| csv-100k.csv | 5% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 5.025 ± 0.387; median 4.981; t95 [4.880, 5.169], n=30 |
| csv-100k.csv | 5% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 5.027 ± 0.482; median 5.082; t95 [4.848, 5.207], n=30 |
| csv-100k.csv | 20% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 19.505 ± 3.787; median 19.307; t95 [18.091, 20.919], n=30 |
| csv-100k.csv | 20% | FOUNTAIN | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 30/30 [88.6, 100.0]% | 19.870 ± 0.600; median 19.888; t95 [19.646, 20.094], n=30 |
| csv-100k.csv | 20% | CAAR | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 19.807 ± 0.751; median 19.890; t95 [19.527, 20.087], n=30 |
| csv-100k.csv | 50% | BASELINE | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 0/30 [0.0, 11.4]% | 49.373 ± 5.080; median 48.515; t95 [47.476, 51.270], n=30 |
| csv-100k.csv | 50% | FOUNTAIN | 24/30 [62.7, 90.5]% | 24/30 [62.7, 90.5]% | 24/30 [62.7, 90.5]% | 49.924 ± 0.564; median 49.938; t95 [49.714, 50.135], n=30 |
| csv-100k.csv | 50% | CAAR | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 29/30 [83.3, 99.4]% | 49.963 ± 0.616; median 49.952; t95 [49.733, 50.193], n=30 |

## Pooled descriptive continuous metrics

Pooled only as a compact description across this track's datasets and requested rates; these mixed-condition summaries are not direct superiority comparisons. Per-dataset/per-condition metrics and confidence intervals are in each evaluation's aggregate CSV/JSON.

| Method | Metric | n | Mean ± SD; median; Student-t 95% interval |
|---|---|---:|---|
| BASELINE | `realizedErrorRate` | 720 | 0.188 ± 0.258; median 0.050; t95 [0.169, 0.207], n=720 |
| BASELINE | `realizedErrorCount` | 720 | 7.026 ± 14.255; median 1.000; t95 [5.983, 8.069], n=720 |
| BASELINE | `redundancyOverheadPercent` | 720 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=720 |
| BASELINE | `dnaBitEquivalentStorageOverheadPercent` | 720 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=720 |
| BASELINE | `encodingTimeMs` | 720 | 27.795 ± 34.480; median 6.863; t95 [25.272, 30.318], n=720 |
| BASELINE | `decodingTimeMs` | 720 | 3.482 ± 8.077; median 0.603; t95 [2.891, 4.073], n=720 |
| BASELINE | `recoveryTimeMs` | 720 | 51.282 ± 62.668; median 13.660; t95 [46.697, 55.868], n=720 |
| BASELINE | `gcCompliancePercent` | 720 | 81.488 ± 22.482; median 94.959; t95 [79.843, 83.133], n=720 |
| BASELINE | `homopolymerCompliancePercent` | 720 | 47.247 ± 35.646; median 45.792; t95 [44.639, 49.855], n=720 |
| FOUNTAIN | `realizedErrorRate` | 720 | 0.188 ± 0.199; median 0.105; t95 [0.174, 0.203], n=720 |
| FOUNTAIN | `realizedErrorCount` | 720 | 277.850 ± 563.661; median 22.000; t95 [236.609, 319.091], n=720 |
| FOUNTAIN | `redundancyOverheadPercent` | 720 | 152.258 ± 2.811; median 150.554; t95 [152.052, 152.464], n=720 |
| FOUNTAIN | `dnaBitEquivalentStorageOverheadPercent` | 720 | 152.258 ± 2.811; median 150.554; t95 [152.052, 152.464], n=720 |
| FOUNTAIN | `encodingTimeMs` | 720 | 192.228 ± 269.185; median 6.917; t95 [172.533, 211.923], n=720 |
| FOUNTAIN | `decodingTimeMs` | 720 | 10.172 ± 13.596; median 1.554; t95 [9.177, 11.167], n=720 |
| FOUNTAIN | `recoveryTimeMs` | 720 | 284.306 ± 380.422; median 30.133; t95 [256.472, 312.140], n=720 |
| FOUNTAIN | `gcCompliancePercent` | 720 | 96.235 ± 2.655; median 97.129; t95 [96.041, 96.430], n=720 |
| FOUNTAIN | `homopolymerCompliancePercent` | 720 | 17.142 ± 5.733; median 15.136; t95 [16.723, 17.562], n=720 |
| CAAR | `realizedErrorRate` | 720 | 0.187 ± 0.200; median 0.095; t95 [0.172, 0.202], n=720 |
| CAAR | `realizedErrorCount` | 720 | 245.158 ± 570.300; median 17.000; t95 [203.431, 286.885], n=720 |
| CAAR | `redundancyOverheadPercent` | 720 | 61.182 ± 60.575; median 36.582; t95 [56.750, 65.614], n=720 |
| CAAR | `dnaBitEquivalentStorageOverheadPercent` | 720 | 61.182 ± 60.575; median 36.582; t95 [56.750, 65.614], n=720 |
| CAAR | `encodingTimeMs` | 720 | 125.736 ± 195.444; median 3.858; t95 [111.436, 140.036], n=720 |
| CAAR | `decodingTimeMs` | 720 | 6.810 ± 10.257; median 0.615; t95 [6.060, 7.561], n=720 |
| CAAR | `recoveryTimeMs` | 720 | 470.351 ± 641.877; median 47.909; t95 [423.387, 517.315], n=720 |
| CAAR | `gcCompliancePercent` | 720 | 96.155 ± 3.222; median 97.059; t95 [95.919, 96.391], n=720 |
| CAAR | `homopolymerCompliancePercent` | 720 | 17.213 ± 6.842; median 15.136; t95 [16.713, 17.714], n=720 |
| CAAR | `caarFixedRealizedErrorRate` | 720 | 0.188 ± 0.199; median 0.105; t95 [0.174, 0.203], n=720 |
| CAAR | `caarFixedRealizedErrorCount` | 720 | 277.850 ± 563.661; median 22.000; t95 [236.609, 319.091], n=720 |
| CAAR | `caarAdaptiveRedundancyOverheadPercent` | 720 | 61.182 ± 60.575; median 36.582; t95 [56.750, 65.614], n=720 |
| CAAR | `caarFixedRedundancyOverheadPercent` | 720 | 152.258 ± 2.811; median 150.554; t95 [152.052, 152.464], n=720 |
| CAAR | `caarAdaptiveDnaBitEquivalentStorageOverheadPercent` | 720 | 61.182 ± 60.575; median 36.582; t95 [56.750, 65.614], n=720 |
| CAAR | `caarFixedDnaBitEquivalentStorageOverheadPercent` | 720 | 152.258 ± 2.811; median 150.554; t95 [152.052, 152.464], n=720 |
| CAAR | `caarRecoveryDifference` | 720 | -0.664 ± 0.544; median -1.000; t95 [-0.704, -0.624], n=720 |
| CAAR | `caarStorageOverheadDifferencePercent` | 720 | -91.076 ± 60.505; median -116.558; t95 [-95.503, -86.649], n=720 |

## CAAR adaptive/fixed paired outcomes

Both outcomes share a trial index and channel seed. Wilson intervals use the valid paired sample count. The paired recovery difference is adaptive minus fixed; paired discordant and tied outcomes are shown directly. Adaptive/fixed realized loss fractions are shown separately.

| Dataset | Requested dropout | Adaptive verified recovery (95% Wilson) | Fixed verified recovery (95% Wilson) | Paired recovery difference (adaptive−fixed; paired outcomes) | Adaptive realized error rate (mean ± SD; median; t95; n) | Fixed realized error rate (mean ± SD; median; t95; n) |
|---|---:|---|---|---|---|---|
| txt-1k.txt | 0% | 0/30 [0.0, 11.4]% | 28/30 [78.7, 98.2]% | -0.933; adaptive-only 0, fixed-only 28, ties 2 (n=30) | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-1k.txt | 5% | 1/30 [0.6, 16.7]% | 26/30 [70.3, 94.7]% | -0.833; adaptive-only 0, fixed-only 25, ties 5 (n=30) | 3.651 ± 3.233; median 4.762; t95 [2.444, 4.858], n=30 | 4.341 ± 2.912; median 4.651; t95 [3.254, 5.428], n=30 |
| txt-1k.txt | 20% | 2/30 [1.8, 21.3]% | 23/30 [59.1, 88.2]% | -0.700; adaptive-only 0, fixed-only 21, ties 9 (n=30) | 20.897 ± 7.868; median 21.154; t95 [17.960, 23.835], n=30 | 21.240 ± 6.598; median 20.930; t95 [18.777, 23.704], n=30 |
| txt-1k.txt | 50% | 8/30 [14.2, 44.4]% | 7/30 [11.8, 40.9]% | 0.033; adaptive-only 1, fixed-only 0, ties 29 (n=30) | 50.148 ± 8.864; median 50.000; t95 [46.839, 53.458], n=30 | 50.465 ± 8.444; median 51.163; t95 [47.313, 53.618], n=30 |
| csv-1k.csv | 0% | 0/30 [0.0, 11.4]% | 27/30 [74.4, 96.5]% | -0.900; adaptive-only 0, fixed-only 27, ties 3 (n=30) | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-1k.csv | 5% | 2/30 [1.8, 21.3]% | 29/30 [83.3, 99.4]% | -0.900; adaptive-only 0, fixed-only 27, ties 3 (n=30) | 5.873 ± 5.405; median 4.762; t95 [3.855, 7.891], n=30 | 5.194 ± 3.213; median 4.651; t95 [3.994, 6.394], n=30 |
| csv-1k.csv | 20% | 4/30 [5.3, 29.7]% | 22/30 [55.6, 85.8]% | -0.600; adaptive-only 0, fixed-only 18, ties 12 (n=30) | 16.795 ± 6.184; median 15.385; t95 [14.486, 19.104], n=30 | 18.915 ± 5.817; median 18.605; t95 [16.743, 21.087], n=30 |
| csv-1k.csv | 50% | 6/30 [9.5, 37.3]% | 5/30 [7.3, 33.6]% | 0.033; adaptive-only 1, fixed-only 0, ties 29 (n=30) | 52.074 ± 7.068; median 51.111; t95 [49.435, 54.713], n=30 | 52.171 ± 7.035; median 52.326; t95 [49.544, 54.797], n=30 |
| txt-10k.txt | 0% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-10k.txt | 5% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 4.930 ± 1.567; median 5.263; t95 [4.345, 5.515], n=30 | 4.847 ± 1.201; median 5.211; t95 [4.399, 5.295], n=30 |
| txt-10k.txt | 20% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 20.084 ± 2.446; median 19.748; t95 [19.171, 20.997], n=30 | 20.397 ± 2.412; median 20.471; t95 [19.496, 21.298], n=30 |
| txt-10k.txt | 50% | 1/30 [0.6, 16.7]% | 1/30 [0.6, 16.7]% | 0.000; adaptive-only 0, fixed-only 0, ties 30 (n=30) | 49.976 ± 2.428; median 49.881; t95 [49.070, 50.883], n=30 | 49.785 ± 2.548; median 49.504; t95 [48.833, 50.736], n=30 |
| csv-10k.csv | 0% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-10k.csv | 5% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 4.965 ± 1.757; median 4.737; t95 [4.309, 5.621], n=30 | 5.244 ± 0.981; median 5.335; t95 [4.878, 5.610], n=30 |
| csv-10k.csv | 20% | 1/30 [0.6, 16.7]% | 30/30 [88.6, 100.0]% | -0.967; adaptive-only 0, fixed-only 29, ties 1 (n=30) | 20.098 ± 2.662; median 20.168; t95 [19.104, 21.092], n=30 | 20.008 ± 2.164; median 19.727; t95 [19.200, 20.816], n=30 |
| csv-10k.csv | 50% | 6/30 [9.5, 37.3]% | 2/30 [1.8, 21.3]% | 0.133; adaptive-only 4, fixed-only 0, ties 26 (n=30) | 49.873 ± 2.634; median 50.239; t95 [48.889, 50.856], n=30 | 49.876 ± 2.598; median 50.124; t95 [48.906, 50.846], n=30 |
| txt-100k.txt | 0% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| txt-100k.txt | 5% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 4.943 ± 0.496; median 4.950; t95 [4.757, 5.128], n=30 | 4.965 ± 0.360; median 4.956; t95 [4.830, 5.099], n=30 |
| txt-100k.txt | 20% | 1/30 [0.6, 16.7]% | 30/30 [88.6, 100.0]% | -0.967; adaptive-only 0, fixed-only 29, ties 1 (n=30) | 19.859 ± 1.018; median 19.826; t95 [19.479, 20.239], n=30 | 19.899 ± 0.639; median 19.750; t95 [19.661, 20.138], n=30 |
| txt-100k.txt | 50% | 28/30 [78.7, 98.2]% | 17/30 [39.2, 72.6]% | 0.367; adaptive-only 11, fixed-only 0, ties 19 (n=30) | 50.074 ± 0.654; median 50.096; t95 [49.830, 50.319], n=30 | 50.074 ± 0.651; median 50.037; t95 [49.831, 50.317], n=30 |
| csv-100k.csv | 0% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 | 0.000 ± 0.000; median 0.000; t95 [0.000, 0.000], n=30 |
| csv-100k.csv | 5% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 5.027 ± 0.482; median 5.082; t95 [4.848, 5.207], n=30 | 5.025 ± 0.387; median 4.981; t95 [4.880, 5.169], n=30 |
| csv-100k.csv | 20% | 0/30 [0.0, 11.4]% | 30/30 [88.6, 100.0]% | -1.000; adaptive-only 0, fixed-only 30, ties 0 (n=30) | 19.807 ± 0.751; median 19.890; t95 [19.527, 20.087], n=30 | 19.870 ± 0.600; median 19.888; t95 [19.646, 20.094], n=30 |
| csv-100k.csv | 50% | 29/30 [83.3, 99.4]% | 20/30 [48.8, 80.8]% | 0.300; adaptive-only 9, fixed-only 0, ties 21 (n=30) | 49.963 ± 0.616; median 49.952; t95 [49.733, 50.193], n=30 | 49.924 ± 0.564; median 49.938; t95 [49.714, 50.135], n=30 |

## Interpretation and limitations

- The design has 30 trials per method/dataset/rate; interval widths reflect this pilot sample and are not confirmatory evidence.
- Coding redundancy (`redundancyOverheadPercent`) and 2-bit nucleotide-equivalent storage overhead (`dnaBitEquivalentStorageOverheadPercent`) are separate measures in aggregate exports.
- GC and homopolymer compliance, runtime metrics, and metric-specific sample counts are in aggregate exports. Runtime summaries use Student-t intervals.
- Per-trial heap/RSS fields are process-wide deltas, not trial-local allocations or peak memory. Worker RSS was sampled independently; the sampled peak and available-memory minimum are recorded in `final-database-state.json`.
- The fixtures are UTF-8 prose and structured CSV only; they do not establish performance for arbitrary binary content.
- No claim of scientific superiority is made.

## Files

Each evaluation directory contains raw trial CSV, aggregate CSV, full JSON, aggregate JSON, dashboard summary, exact configuration, fixture copies, and independent validation summary. See [`export-manifest.json`](./export-manifest.json) and [`global-validation-summary.json`](./global-validation-summary.json).

### Zero-dropout observations

- CAAR adaptive recovery was 0/180; its fixed channel outcome was 175/180 across the six datasets. Adaptive failures are completed trials, not worker failures; the persisted reason is `INSUFFICIENT_SYMBOLS`.
- Fountain recovered 174/180 at zero requested and realized dropout. All failures were on the two 1 KiB datasets: TXT 2/30 and CSV 4/30 failures.
- Source inspection confirms the LT-like decoder uses peeling: it can leave unresolved source symbols when the generated equation graph has no degree-one equation, even when no channel symbols were dropped. The persisted reason code is `INSUFFICIENT_SYMBOLS`; this is algorithmic reconstruction failure, not worker failure.
- These observations warrant investigation/refinement before a larger dropout study; they are not evidence that one method is superior.
