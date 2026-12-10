# Talabalar uchun laboratoriya qo‘llanmasi

Bu qo‘llanma CyberArena’dagi laboratoriyalardan qanday foydalanishni bosqichma-bosqich tushuntiradi.
Ilova ichida ham xuddi shu qo‘llanma **«Qo‘llanma»** sahifasida mavjud.

---

## 1. Lab nima?

Har bir lab — ataylab zaiflashtirilgan o‘quv ilovasi. Sizning vazifangiz:

1. Ilovadagi zaiflikni topish.
2. Undan foydalanib yashiringan **flagni** olish.
3. Flagni topshiriq kartasiga kiritib yuborish.

Muhit faqat sizga tegishli, tashqi internetga chiqmaydi va boshqa talabalarga ta’sir qilmaydi.
Bu — xavfsiz mashq maydoni.

---

## 2. Besh qadam

### 1-qadam — Labni ishga tushirish

- Laboratoriya sahifasida **«Labni boshlash»** tugmasini bosing.
- Yangi oynada shaxsiy muhit ochiladi.
- Muhit odatda **60 daqiqa** ishlaydi, keyin avtomatik o‘chadi.
- Oyna ochilmasa: brauzer popup’ni bloklagan. Ruxsat bering yoki **«Labni ochish»** tugmasini bosing.

### 2-qadam — Muhitni o‘rganish

Shoshilmang. Avval ilova qanday ishlashini tushuning:

- Barcha sahifalarni ochib chiqing.
- Har bir formani to‘ldirib, **DevTools → Network**’da so‘rovni ko‘ring.
- Manzil qatoridagi parametrlarni (`?id=`, `?user=`, `?file=`) yozib chiqing.
- Sahifa manbasini (**Ctrl+U**) va yashirin maydonlarni tekshiring.
- **DevTools → Application**’da cookie va tokenlarni ko‘ring.

### 3-qadam — Zaiflikni topish

O‘zingizga shu savollarni bering:

- Bu ma’lumot qayerda ishlatiladi: URL’da, HTML’da, SQL’da, cookie’da?
- Qiymatni o‘zgartirsam nima bo‘ladi?
- Nega men boshqa foydalanuvchining ma’lumotini ko‘ryapman?
- Nega server menga ortiqcha maydon yoki ruxsat berdi?

Topshiriq tavsifidagi **maslahatlar** bosqichma-bosqich ochiladi. Avval o‘zingiz urinib ko‘ring, keyin maslahatni oching.

### 4-qadam — Flagni olish

Flag har doim shunday ko‘rinishda bo‘ladi:

```
CA{topshiriq_nomi_kalit}
```

- Flag **faqat sizga** tegishli; boshqa talabaning flagi sizda ishlamaydi.
- Flagni taxmin qilib topib bo‘lmaydi — zaiflikdan haqiqatan foydalanish kerak.

### 5-qadam — Flagni yuborish

- Topshiriq kartasidagi maydonga flagni to‘liq nusxalab qo‘ying.
- **«Yuborish»** tugmasini bosing.
- To‘g‘ri bo‘lsa: XP qo‘shiladi; birinchi bo‘lsangiz **«Birinchi qon»** bonusi beriladi.
- Noto‘g‘ri bo‘lsa: flag qabul qilinmaydi — maslahatlarni ochib, qayta urinib ko‘ring.
- Yechgandan keyin **«Tuzatish»** bo‘limida himoya usuli ko‘rsatiladi.

---

## 3. Qaysi labdan boshlash kerak?

| Tartib | Lab | Nima o‘rganiladi |
|---|---|---|
| 1 | VulnShop | XSS, IDOR, SQL in’eksiya, biznes mantiq |
| 2 | VulnAPI | BOLA, mass assignment, SSRF, ma’lumot oshkorligi |
| 3 | VulnBlog | Konfiguratsiya xatolari, XSS, kirish nazorati, path traversal |
| 4 | VulnAuth | Foydalanuvchini aniqlash, zaif tiklash kodi, JWT |
| 5 | VulnFiles | Papka ro‘yxati, path traversal, xavfli fayl yuklash |
| 6 | VulnBank | Moliyaviy mantiq, poyga holati, CSRF |

---

## 4. Har bir labda birinchi qadam

- **VulnShop** — do‘kon sahifalarini kezing: qidiruv, sharhlar, buyurtmalar; URL’dagi `?id=` raqamlarini o‘zgartiring.
- **VulnAPI** — avval API hujjatlarini o‘qing; profil so‘rovida ID’ni almashtiring; JSON’dagi ortiqcha maydonlarni sinang.
- **VulnBlog** — `robots.txt`, `/admin`, `/backup` yo‘llarini tekshiring; izohlar va cookie’larni o‘rganing.
- **VulnAuth** — mavjud va mavjud bo‘lmagan foydalanuvchi javoblarini solishtiring; tiklash kodida urinishlar cheklovini sinang.
- **VulnFiles** — ochiq papkalarni qidiring; yuklab olish havolasida `../` ni sinang; yuklashda fayl turini tekshiring.
- **VulnBank** — manfiy summa kiriting; vaucherni ikki tabda bir vaqtda ishlatib ko‘ring.

---

## 5. Ko‘p uchraydigan xatolar

| Xato | To‘g‘ri yondashuv |
|---|---|
| Faqat tugmalarni bosish | Har bir so‘rov va parametrni ongli o‘zgartirish |
| Flag noto‘g‘ri deb qayta-qayta yuborish | Maslahatlarni o‘qib, zaiflikni qayta tekshirish |
| Boshqaning flagini ishlatish | Har bir flag shaxsiy — ishlamaydi |
| Interfeys cheklovlariga ishonish | Serverga to‘g‘ridan-to‘g‘ri so‘rov yuborish |
| Vaqt tugashini unutish | Muhit 60 daqiqa; muhim natijalarni darhol yuborish |

---

## 6. Flagdan tashqari: Bug Bounty

Agar flag bilan bog‘liq bo‘lmagan qo‘shimcha zaiflik topsangiz:

1. **«Bug Bounty»** bo‘limini oching.
2. Zaiflik tavsifi, ta’siri va tuzatish tavsiyasini yozing.
3. Hisobotni yuboring — mentor ko‘rib chiqadi va tasdiqlansa bounty ballari beriladi.

---

## 7. Tez-tez so‘raladigan savollar

**Lab ochilmadi.** «Labni ochish»ni qayta bosing; popup’ga ruxsat bering; kerak bo‘lsa «Qayta tiklash»ni bosing.

**Vaqtim tugadi.** Sessiya yopiladi, o‘zgarishlar yo‘qoladi, lekin yechilgan flaglar va XP saqlanadi. Yangi sessiya ochish mumkin.

**Flag noto‘g‘ri.** To‘liq nusxalang, bo‘sh joy va ortiqcha belgi bo‘lmasin. Format: `CA{...}`.

**Qayta boshlash kerak.** «Qayta tiklash» muhitni dastlabki holatiga qaytaradi.
