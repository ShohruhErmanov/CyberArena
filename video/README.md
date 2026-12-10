# CyberArena — video darslik

Talabalar uchun video avtomatik yaratiladi: skript haqiqiy platformada barcha harakatlarni bajaradi va ekranni yozib oladi.

## Ovozli yakuniy video
1. `audio/ovoz-matni.md` (yoki `audio/01.txt` … `10.txt`) matnidan ElevenLabs'da har sahna uchun alohida audio yarating.
2. Fayllarni `audio/01.mp3` … `audio/10.mp3` nomi bilan saqlang.
3. Docker stack ishlab turgan bo'lsin, keyin:
```bash
npm run record
```
```bash
npm run build
```
Natija: `out/CyberArena_talabalar_uchun_qollanma.mp4` va YouTube uchun `out/CyberArena_talabalar_uchun_qollanma.srt`.

`npm run record` har bir sahnani ovoz uzunligiga moslab yozadi. Subtitrsiz variant: `node build.mjs --no-subs`.
Bitta sahnani qayta yozish: `node record.mjs 05`.

## Matnni o'zgartirish
Ovoz matni va ekrandagi harakatlar `scenes.mjs` faylida. O'zgartirgandan keyin `npm run text` — yangi ovoz matnini chiqaradi.
