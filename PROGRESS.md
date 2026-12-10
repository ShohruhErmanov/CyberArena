# CyberArena — Progress

## Done
- [x] Schema, seed (6 labs / 21 dynamic-flag challenges + 1 static, 10 achievements, demo users & quiz)
- [x] Auth + roles, rate limiting (Redis/memory), audit log
- [x] Lab runner (docker) + dev process driver, authenticated gateway on separate origin
- [x] Challenge engine, per-user HMAC flags, idempotent XP ledger, levels, achievements
- [x] Bug bounty workflow & rewards; leaderboards (7 boards); Live Battle (Socket.IO)
- [x] React client: all student / mentor / admin pages
- [x] Student onboarding: `/guide` page, dashboard first-steps card, per-lab 4-step guide, flag-format hints, `docs/talabalar-qollanmasi.md`
- [x] Backend tests: 32 passing (including 8 new Guided Lab 2.0 automated test suites)
- [x] Guided Lab 2.0:
  - [x] Dynamic Hint System (3 progressive hints per lab/challenge, sequential unlocking, usage tracking, configurable XP bonus reduction, flag privacy)
  - [x] Lab Progress Tracker (6 stages: Introduction, Environment exploration, Vulnerability investigation, Evidence collection, Flag submission, Completion)
  - [x] Contextual Tool Recommendations (per-lab tools, educational usage explanations, safe educational examples targeting isolated sandbox, safety warnings)
  - [x] Evidence Submission & Review (screenshot and explanation upload, magic bytes/MIME/size validation, secure filesystem storage, mentor review workflow)
  - [x] Learning Feedback (educational error feedback on incorrect submissions, in-depth vulnerability mechanics, remediation & OWASP/PortSwigger/CWE resources on solve)
  - [x] XP Integration (server-side verification, strict idempotency preventing duplicate rewards, transparent hint penalties, audit ledger)
- [x] Browser-verified: login, dashboard, lab start → gateway → flag → XP/level-up overlay, mentor console, host battle with 2 live players → podium
- [x] Dockerfiles (api, web, lab image, lab-runner), compose with configurable ports

## Verified (Docker)
- [x] Full compose stack up (5 services); per-session lab container: 256MB/0.5CPU/128 PIDs, read-only rootfs, cap-drop ALL, non-root, internal network (no egress, no DB reach), no docker socket; gateway auth; flag → XP; stop removes container + network

## Not done / next
- [ ] Playwright e2e suite (UI flows were verified manually in the browser instead)
- [ ] Client bundle code-splitting (~940 KB single chunk)

## VulnSQL (SQL in'eksiya o'quv laboratoriyasi) — 2026-11-26
- [x] Simulyatsiya qilingan, himoyaga yo'naltirilgan lab: konteyner yo'q, SQL bajarilmaydi (`server/src/sqlLab.ts`)
- [x] 10 modul: nazariya, oqim, zaif/xavfsiz kod (izohli), sintetik DB, test holatlari, tuzatish, viktorina
- [x] 10 kod tahlili mashqi (3/3/2/1/1), mavjud challenge/flag/XP/maslahat-jarima tizimi orqali
- [x] API `/api/sql-lab/*`, `ModuleProgress` modeli, Bug Bounty'da `component` + `rootCause` (VulnSQL uchun majburiy)
- [x] UI: `/sql-lab`, modul, mashq, kod taqqoslash, DB sxemasi
- [x] Testlar: 48/48 (yangi: sqllab 9, secureQuery 7)
- [x] Docker (prod) obrazlari qayta qurildi (2026-11-30)

## VulnXSS (XSS & chiqish xavfsizligi laboratoriyasi) — 2026-11-27
- [x] Simulyatsiya qilingan, himoyaga yo'naltirilgan lab: konteyner yo'q, skript BAJARILMAYDI (`server/src/xssLab.ts`)
- [x] Umumiy router fabrikasi (`server/src/lib/courseLab.ts`) — VulnSQL va VulnXSS ulashadi
- [x] 10 modul: nazariya, oqim, zaif/xavfsiz kod, xavfsiz virtual brauzer (faol kontentni bajarmay, ko'rsatkich chizadi), VulnBoard sintetik ma'lumotlari, viktorina
- [x] 10 kod tahlili mashqi (3/3/2/1/1), mavjud challenge/flag/XP/maslahat tizimi orqali
- [x] Yutuqlar: XSS_BEGINNER, OUTPUT_SAFETY_EXPERT, CSP_DEFENDER (checkAchievements'ga ulandi)
- [x] Chiqish xavfsizligi primitivlari (`server/src/lib/outputSafety.ts`: escapeHtml, safeHref) + testlar
- [x] Bug Bounty: VulnXSS hisobotlarida ham component + rootCause majburiy
- [x] UI: /xss-lab (bosh, modul, mashq, kod taqqoslash, VulnBoard ma'lumotlari)
- [x] Testlar: barchasi o'tdi (yangi: xsslab 10, secureRender 11)
- [x] Docker (prod) obrazlari qayta qurildi (2026-11-30)

## VulnCSRF (CSRF va sessiya cookie himoyasi) — 2026-11-30
- [x] Simulyatsiya qilingan, himoyaga yo'naltirilgan lab: konteyner yo'q, haqiqiy saytlararo so'rov yuborilmaydi (`server/src/csrfLab.ts`)
- [x] Haqiqiy himoya funksiyalari (`server/src/lib/sessionSecurity.ts`): SameSite qoidalari, CSRF token (HMAC), so'rov tekshiruv zanjiri (sessiya → Origin/Referer → token), sessiya aylanishi/logout, cookie bahosi
- [x] 10 modul + ish stoli: cookie inspektori (A/B/C), so'rov inspektori (6 stsenariy), SameSite jadvali, sessiya hayot sikli
- [x] `courseLab.ts` ga `extend` hook; API `/api/csrf-lab/*` (+ /cookies, /samesite, /scenarios, POST /inspect, /session-timeline)
- [x] 10 kod tahlili mashqi (3/3/2/1/1); yutuqlar: CSRF_BEGINNER, COOKIE_INSPECTOR, SESSION_GUARDIAN
- [x] Bug Bounty: VulnCSRF uchun component + rootCause majburiy
- [x] UI: /csrf-lab (bosh, modul + ish stoli, mashq, kod taqqoslash, VulnBank ma'lumotlari)
- [x] Testlar: 90/90 (yangi: sessionSecurity 14, csrflab 11)

## O'qituvchi amaliy labolari (/teacher/labs) — 2026-11-30
- [x] Faqat MENTOR/ADMIN (server tomonida `requireRole`); talabalar 403, boshqa mentor sessiyasi 404
- [x] 10 lab katalogi; tayyor: SQL in'eksiya, XSS, CSRF (VulnSQL/VulnXSS/VulnCSRF kontenti va himoya funksiyalari qayta ishlatilgan); qolgan 7 tasi shablon, «Tez kunda» deb belgilangan (launch → 409)
- [x] Namoyish muhiti: stsenariylar, himoya ON/OFF, so'rov/javob inspektori, serverdagi SQL, sintetik holat (jadval / izohlar / balans), kod inspektori, bosqichma-bosqich ko'rsatma, eslatmalar, qayta tiklash, yakunlash, proyektor (fullscreen) rejimi
- [x] `TeacherLabSession` (60 daq TTL, sweeper, yakunlanganda holat tozalanadi), bitta lab uchun bitta faol sessiya, o'qituvchiga 3 tagacha; `TeacherLabSetting` — admin labni yoqadi/o'chiradi
- [x] Guruh biriktirish: mentor faqat o'z guruhi uchun, admin istalgani uchun; audit jurnali
- [x] XP / challenge tizimiga ta'sir qilmaydi (test bilan tasdiqlangan)
- [x] Testlar: 102/102 (yangi: teacherLabs 12); client build OK
- [ ] Namoyishlar server ichidagi sintetik simulyatsiya (kod bajarilmaydi), konteyner ishlatilmaydi; shablon labolar uchun dvigatel yo'q

## Missiya tizimi — «OPERATION: CYBER SHIELD» — 2026-12-08
- [x] Prisma: `MissionCampaign`, `Mission`, `MissionAssignment`, `MissionProgress`, `MissionSubmission`, `MissionReport`, `ContentStatus` (DRAFT/REVIEW/PUBLISHED/ARCHIVED), `XPSource.MISSION`
- [x] 6 ta bog'langan missiya (100/150/200/250/300/500 XP), sintetik SecureTech hodisasi; topilmalar keyingi missiyalarga o'tadi (tergov dosyesi)
- [x] Vazifa turlari: mcq, quiz, flag, log, code, evidence, config, defense, report — barchasi serverda tekshiriladi, javob kalitlari talabaga yuborilmaydi
- [x] Qulf (prerequisite) serverda: ko'rish/topshirish/maslahat 403; bosqich tartibi; davom ettirish (progress saqlanadi)
- [x] 3 tagacha progressiv maslahat, sozlanadigan jarima (jami ≤50%, mukofot hech qachon 0 bo'lmaydi)
- [x] Mukofot: mavjud `grantXp` + `afterXp` (idempotent), nishon `CYBER_SHIELD_INVESTIGATOR` `checkAchievements` orqali
- [x] Yakuniy hisobot: 5 mezonli avtomatik ball + mentor bahosi va fikri; baholangandan keyin qayta topshirish bloklanadi
- [x] Boshqaruv (/missions/manage): kampaniya/missiya yaratish va tahrirlash (JSON bosqichlar, zod tekshiruvi), hayot sikli backendda, guruhga muddat bilan tayinlash (mentor faqat o'z guruhi), real tahlil (progress, yakunlash foizi, qiynalayotganlar, keng tarqalgan xatolar), hisobotlarni baholash
- [x] Testlar: server 116/116 (yangi: missions 14); client build OK
- [ ] Frontend unit testlari va ESLint konfiguratsiyasi loyihada yo'q; missiya kontenti muharriri JSON ko'rinishida (vizual konstruktor yo'q)

## Linux terminal missiyalari — «OPERATION: GHOST SHELL» — 2026-12-08
- [x] `terminal/` — `cyberarena-term` image (Alpine + bash va real vositalar); 5 ssenariy: init.sh (har sessiyada tasodifiy dalillar) + check.sh (root-only tekshiruv)
- [x] lab-runner: /terminals (yaratish, TTY attach — HTTP upgrade → docker exec, check, resize, o'chirish, reaper); konteyner: tarmoqsiz, read-only root, 128 MB, 0.25 CPU, 64 PID, CapDrop ALL, no-new-privileges, talaba uid 1000
- [x] API: `TerminalSession`, `Mission.terminalScenario`, `terminal` vazifa turi, POST/DELETE /missions/:id/terminal, socket.io term:attach/in/resize, sweeper; missiya yakunlanganda konteyner yopiladi
- [x] Client: xterm.js terminal paneli (to'liq ekran, qayta boshlash, taymer), terminal vazifa komponenti
- [x] 5 missiya: 120/180/220/260/400 XP + nishon GHOST_SHELL_HUNTER
- [x] Testlar: 123/123 (yangi: terminalMissions 7); jonli e2e (8090): haqiqiy shell → tekshiruv → +120 XP

## Steganography Lab (2026-12-10)

- Server: `server/src/stego/` (PNG/LSB engine, synthetic samples, 6 modules, 8 challenges, router at `/api/stego-lab`). Built on `lib/courseLab.ts`; no DB schema change.
- Client: `/stego-lab` (overview, modules, challenges, final report) and `/teacher/stego` (demo, progress, report review).
- Rewards: 50/100/150 XP per challenge, +200 XP once for all modules, `STEGO_DETECTIVE` badge after 6 modules and 8 challenges.
- Checks: 149/149 server tests (26 new), server typecheck, client typecheck and production build pass. No ESLint config or frontend tests exist in this project.
- Not done yet: browser check of `/teacher/stego`, the module tasks and the final report form; Docker rebuild, so port 8090 still runs the version without this lab.
- Deploy: `docker compose -p cyberarena-prod --env-file .env.docker --profile build build`, then the same command with `up -d`.
