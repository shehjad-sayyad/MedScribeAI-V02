# Local performance report

Production Next.js, headless Chromium, 390×844 mobile viewport, device scale 2, fresh page context for each of three navigations, loopback network, no throttling. Medians below are lab observations, with no field data.

| Route   | LCP baseline | LCP after | CLS before / after | Encoded JS before / after |
| ------- | -----------: | --------: | -----------------: | ------------------------: |
| Home    |       192 ms |    228 ms |              0 / 0 |       139,613 / 139,613 B |
| Product |       164 ms |    148 ms |              0 / 0 |       139,613 / 139,613 B |
| Login   |       196 ms |    192 ms |              0 / 0 |       150,986 / 150,986 B |

Font payload was 48,256 bytes on all three routes in both builds. An intermediate optimized-image component added 4,914 bytes of encoded JavaScript. Rendering the original fixed-size local SVG without this component restored the baseline payload. The LCP samples varied, so these runs do not establish a general speedup. Field INP and representative production network testing remain unmeasured.

Clinic Admin now resolves authorized clinics in a single database RPC, replacing one membership request and one additional HTTPS authorization request per membership. Branch and department views request only displayed and edited columns. Authentication and RLS still apply. Production build, public browser checks and local database regression checks passed.

A sequential repeat using Lighthouse 13.6 and simulated mobile throttling on local production builds scored the homepage 97 → 99 for performance and 100 → 100 for accessibility. LCP was 774 → 766 ms, CLS was 0.008 on both builds, and total blocking time was 203 → 95 ms. An earlier pair scored 81 → 99 while other browser work overlapped, illustrating lab variability.

## Product hardening comparison

Loopback production builds from the original clinical commit and hardened workspace, local Chromium with the same synthetic accounts. Each cell shows one elapsed navigation plus expected-heading sample in milliseconds. Viewports ran in desktop, tablet, mobile order. Local workload and warm caches varied, so these samples cannot establish a reliable speedup. Clinic Admin no longer fetches its audit list on pages that do not render it.

| Page      | Desktop before → after | Tablet before → after | Mobile before → after |
| --------- | ---------------------: | --------------------: | --------------------: |
| Public    |             3056 → 919 |             837 → 175 |             649 → 132 |
| Platform  |             1279 → 746 |            1207 → 733 |             567 → 787 |
| Clinic    |              600 → 794 |             540 → 479 |             482 → 816 |
| Reception |            1128 → 1037 |             403 → 529 |             499 → 554 |
| Doctor    |              904 → 607 |             606 → 415 |             426 → 380 |
| Patient   |              688 → 448 |             841 → 278 |             550 → 325 |

## Final application branch

Compared the exact b8480c12 baseline with the release production build using the same local Supabase fixtures and headless Chromium on loopback. Each cell shows the median wall time in milliseconds for three navigations through the expected heading. The script ran sequentially at desktop, tablet and mobile widths. This measures local navigation, including server and database work. Cache state and machine load vary, so individual changes should not be treated as field performance gains. Field INP remains unmeasured.

| Route | Desktop before → after | Tablet before → after | Mobile before → after |
| --- | ---: | ---: | ---: |
| Public | 493 → 182 | 160 → 169 | 117 → 145 |
| Login | 178 → 159 | 161 → 142 | 126 → 149 |
| Platform | 232 → 238 | 303 → 325 | 267 → 413 |
| Clinic | 534 → 536 | 463 → 509 | 491 → 631 |
| Reception | 232 → 366 | 317 → 298 | 348 → 245 |
| Doctor | 394 → 295 | 276 → 278 | 248 → 249 |
| Patient | 231 → 277 | 240 → 231 | 222 → 214 |

## Enterprise marketing checkpoint

Local production build, Lighthouse 13.6, Chromium headless with simulated mobile throttling. The three routes ran sequentially after the browser suite and screenshots had finished. Scores are laboratory measurements, and this run did not include the previous release under the same conditions.

| Route | Performance | Accessibility | LCP | CLS | Total blocking time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Homepage | 86 | 100 | 767 ms | 0.012 | 542 ms |
| Clinical intelligence | 99 | 100 | 765 ms | 0.012 | 112 ms |
| Product tour | 99 | 100 | 765 ms | 0.012 | 111 ms |

An earlier homepage run while other browser work was active scored 71 for performance. The homepage remains a performance follow-up. Authenticated before-and-after timings and field INP were not measured in this checkpoint.

## P0 and hosted-handover checkpoint

Lighthouse on the local production homepage returned 99 for performance and 100 for accessibility in one mobile lab run. The earlier homepage result of 86 came from a different run. No matched baseline or deployed-site measurement was collected, so this result does not establish a performance improvement.
