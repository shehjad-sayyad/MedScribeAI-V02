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
