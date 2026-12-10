# CyberArena — talabalar uchun video darslik ssenariysi

8 ta qisqa video, har biri 2–6 daqiqa. Jami taxminan 30 daqiqa.
Har bir qismda: **🎙 Matn** — nima deysiz, **🖥 Ekran** — nimani ko'rsatasiz va bosasiz.

---

## Yozishdan oldin tayyorgarlik

**Dastur:** OBS Studio (bepul) yoki Windows'dagi **Win + Alt + R** (Xbox Game Bar).
OBS sozlamalari: 1920×1080, 30 fps, mikrofon shovqinini bostirish filtri yoqilgan.

**Namuna akkauntlar** (haqiqiy talabalar ma'lumotini ko'rsatmaslik uchun):
1. Admin sifatida **Foydalanuvchilar → Yangi foydalanuvchi**: `namuna` (Talaba), `namuna2` (Talaba).
2. Mentor sifatida **Topshiriqlar → Yangi topshiriq**: nomi "Video uchun namuna", qiyinlik Boshlang'ich, flag `CA{namuna_flag}`, holat Tasdiqlangan.
   Bu flag yuborishni ko'rsatish uchun. Haqiqiy lab topshiriqlarining yechimini videoda **ko'rsatmang**. Yozib bo'lgach, bu topshiriqni arxivlang.
3. Jonli jang qismi uchun 3–4 ta oddiy savoldan iborat "Namuna jang" viktorinasi.

**Ekranda ko'rinmasligi kerak:** `.env.docker` fayli, admin paroli, boshqa talabalarning ismi va emaili, Tailscale admin konsolidagi shaxsiy ma'lumotlar.

**Brauzer:** masshtab 125% (Ctrl + `+`), ortiqcha tablarni yoping, xatcho'plar panelini yashiring.

---

## 1-qism. CyberArena nima? (≈2 daq)

🖥 Kirish sahifasi, chap tomondagi "Buz. O'rgan. Bellash. Yut." yozuvi.

🎙 "Assalomu alaykum! Bu darslikda CyberArena platformasidan to'liq foydalanishni o'rganamiz. CyberArena — kiberxavfsizlikni amalda o'rganish platformasi. Bu yerda siz ataylab zaif qilingan veb-ilovalarni buzasiz, zaifliklarni topasiz, flag yig'asiz, hisobot yozasiz va guruhdoshlaringiz bilan jonli viktorinalarda bellashasiz. Har bir to'g'ri harakat uchun XP — tajriba ballari olasiz, darajangiz oshadi va yutuqlar ochiladi."

🎙 "Eng muhim qoida: biz o'rgangan usullarni **faqat** CyberArena laboratoriyalarida qo'llaymiz. Ruxsatsiz boshqa saytlar yoki tizimlarga hujum qilish qonunga zid. Platformaning o'ziga hujum qilish ham taqiqlanadi — nishon faqat labolar."

---

## 2-qism. Ulanish va ro'yxatdan o'tish (≈5 daq)

### Sinfda bo'lsangiz
🖥 Brauzerda `http://192.168.100.88:8090`.

🎙 "Agar sinfda, bitta tarmoqda bo'lsangiz, brauzerda shu manzilni oching."

### Uydan yoki boshqa joydan
🖥 tailscale.com → Download → o'rnatish → Google akkaunt bilan kirish.

🎙 "Uydan ulanish uchun Tailscale degan bepul dastur kerak. tailscale.com saytidan yuklab, o'rnating va Google yoki boshqa akkauntingiz bilan kiring."

🖥 Mentor yuborgan Share havolasini ochish → **Accept**.

🎙 "Mentoringiz sizga maxsus havola yuboradi. Uni oching va Accept tugmasini bosing. Shundan keyin brauzerda `http://100.68.107.60:8090` manzilini oching. Tailscale yoqilgan bo'lishi kerak — pastki o'ng burchakdagi belgisiga qarang."

### Ro'yxatdan o'tish
🖥 Kirish sahifasi → **Akkaunt yarating** → Email, Foydalanuvchi nomi, Parol → **Akkaunt yaratish**.

🎙 "Birinchi marta kirayotgan bo'lsangiz, 'Akkaunt yarating' havolasini bosing. Email, foydalanuvchi nomi — 3 dan 24 tagacha harf, raqam yoki pastki chiziq — va kamida 8 belgili parol kiriting. Foydalanuvchi nomingiz reytingda hammaga ko'rinadi, shuning uchun munosibini tanlang."

🎙 "Keyingi safar shunchaki email yoki foydalanuvchi nomingiz va parolingiz bilan kirasiz."

---

## 3-qism. Bosh sahifa bilan tanishuv (≈3 daq)

🖥 **Bosh sahifa**. Kursor bilan har bir blokni ko'rsating.

🎙 "Tizimga kirganingizdan keyin bosh sahifa ochiladi. Yuqorida darajangiz va keyingi darajagacha qancha XP qolgani. Darajalar 'Skript havaskori'dan boshlanib, 'Kiber afsona'gacha boradi."

🖥 To'rtta kartochka: Jami XP, Bounty ballari, Umumiy o'rin, Topshiriqlar.

🎙 "Bu yerda ikki xil ball bor. **XP** — topshiriq yechganingiz, jang va hisobotlar uchun beriladi, darajangizni oshiradi. **Bounty ballari** — faqat tasdiqlangan zaiflik hisobotlari uchun beriladi. Ular alohida hisoblanadi."

🖥 XP grafigi, so'nggi faollik, lab natijalari, yutuqlar.

🖥 Chap menyu: Laboratoriyalar, Topshiriqlar, Bug Bounty, Jonli jang, Reyting, Yutuqlar, Profil.

🎙 "Chap tomondagi menyu orqali barcha bo'limlarga o'tasiz. Har birini alohida ko'rib chiqamiz. Yuqori o'ng burchakdagi qo'ng'iroqchada esa bildirishnomalar chiqadi."

---

## 4-qism. Laboratoriyalar — asosiy qism (≈6 daq)

🖥 **Laboratoriyalar** sahifasi, 6 ta lab kartochkasi.

🎙 "Bu platformaning yuragi. Oltita lab bor: VulnShop — onlayn do'kon, VulnAPI — REST API, VulnBlog — blog tizimi, VulnAuth — kirish tizimi, VulnFiles — fayl almashish va VulnBank — bank. Har birida bir nechta zaiflik yashiringan."

🖥 VulnShop'ni ochish. Tavsif va zaiflik teglari.

### Lab sahifasi
🖥 O'ng paneldagi **O'rganish / Kod / Tuzatish** tablari.

🎙 "Boshlashdan oldin o'ng tomondagi panelni o'qing. 'O'rganish'da labning o'quv maqsadi bor. 'Kod'da zaif kod va uning xavfsiz varianti ko'rsatilgan. 'Tuzatish'da bunday zaifliklarni qanday tuzatish yozilgan. Bu bo'limlar sizga to'g'ri yo'nalishni beradi."

### Labni ishga tushirish
🖥 **Labni boshlash** → yangi tabda lab ochiladi.

🎙 "'Labni boshlash' tugmasini bosing. Lab yangi tabda ochiladi. Bu faqat sizga tegishli, alohida muhit — boshqa talabalar unga kira olmaydi, siz ham ularnikiga kira olmaysiz. U internetdan uzilgan, shuning uchun bemalol sinab ko'rishingiz mumkin."

🖥 Lab sahifasiga qaytish: **Faol lab**, qolgan vaqt taymeri.

🎙 "Lab sahifasida taymer ko'rinadi — odatda bir soat. Vaqt tugasa, lab avtomatik o'chadi."

🖥 **Labni ochish**, **Qayta tiklash**, **To'xtatish** tugmalari.

🎙 "Lab tabini yopib qo'ysangiz, 'Labni ochish' bilan qaytasiz. Agar biror narsani buzib qo'ysangiz, 'Qayta tiklash' labni boshlang'ich holatiga qaytaradi. Ishingiz tugasa, 'To'xtatish'ni bosing. Bir vaqtda faqat bitta lab ishlaydi — yangisini boshlasangiz, eskisi o'chadi."

### Topshiriqlar va maslahatlar
🖥 Topshiriq kartochkasi: nomi, qiyinlik, toifa, vaqt, XP.

🎙 "Har bir labda bir nechta topshiriq bor. Qiyinlikka qarab XP beriladi: Boshlang'ich 100, Oson 150, O'rta 300, Qiyin 500, Ekspert 800, Elita 1200 XP."

🖥 **1/3-maslahatni ko'rsatish** tugmasi.

🎙 "Qiynalsangiz, maslahatni oching. Maslahatlar javobni aytmaydi, faqat qayerga qarash kerakligini ko'rsatadi. Avval o'zingiz harakat qiling."

### Flag yuborish
🖥 **Topshiriqlar** → "Video uchun namuna" → noto'g'ri flag (`CA{xato}`) → "Flag noto'g'ri" xabari.

🎙 "Zaiflikni topsangiz, lab sizga `CA{...}` ko'rinishidagi flag beradi. Uni topshiriq ostidagi maydonga yozib, 'Yuborish'ni bosing. Noto'g'ri bo'lsa, xabar chiqadi."

🖥 To'g'ri flag (`CA{namuna_flag}`) → "To'g'ri! +100 XP", daraja animatsiyasi.

🎙 "To'g'ri bo'lsa — XP olasiz. Ko'rib turganingizdek, darajam oshdi va yutuq ochildi."

🎙 "Muhim: har bir talabaning flagi o'ziga xos. Do'stingiz flagini yuborsangiz, u siz uchun ishlamaydi. Shuning uchun flag almashishdan foyda yo'q — o'zingiz yeching."

---

## 5-qism. Bug Bounty — hisobot yozish (≈5 daq)

🖥 **Bug Bounty** sahifasi.

🎙 "Labda flagdan tashqari boshqa zaiflik topsangiz, Bug Bounty orqali hisobot yozasiz. Uni mentor tekshiradi va tasdiqlasa, Bounty ballari olasiz."

🖥 Formani maydonma-maydon to'ldirish (namuna matn bilan).

🎙 "Har bir maydonni to'ldiramiz:
— **Zaiflik nomi**: qisqa va aniq, masalan 'Sozlamalar sahifasida CSRF'.
— **Lab** va **Toifa**.
— **Xavf darajasi**: Kritik 1000, Yuqori 700, O'rta 400, Past 200, Ma'lumot 50 ball. Halol baholang — mentor uni o'zgartirishi mumkin.
— **Texnik tushuntirish**: muammoning asosiy sababi nima. Yaxshi tushuntirish uchun +50 XP bonus.
— **Ta'siri**: hujumchi nimaga erisha oladi. To'g'ri tahlil uchun +25 XP.
— **Dalillar**: so'rov va javob parchalari, qadamlar.
— **Tuzatish bo'yicha tavsiya**: qanday tuzatish kerak. Yaxshi tavsiya uchun yana +25 XP."

🖥 **Hisobotni yuborish** → "Mening hisobotlarim"dagi holat chizig'i.

🎙 "Hisobot quyidagi bosqichlardan o'tadi: Yuborildi → Ko'rib chiqilmoqda → Tasdiqlandi yoki Rad etildi → Mukofotlandi. Mentor izoh qoldirsa, shu yerda ko'rinadi. Bir xil hisobotni ikki marta yuborib bo'lmaydi."

---

## 6-qism. Jonli jang (≈4 daq)

🖥 **Jonli jang** sahifasi, PIN maydoni.

🎙 "Darsda mentor jonli viktorina o'tkazadi. U ekranda 6 xonali PIN ko'rsatadi. Shu PIN'ni kiriting va 'Jangga qo'shilish'ni bosing."

🖥 (Ikkinchi oynada mentor, birinchisida `namuna`.) Kutish ekrani → 3-2-1 → savol.

🎙 "Mentor boshlagach, hisoblash, keyin savol chiqadi. To'rtta rangli variantdan birini bosing. Tezroq va to'g'ri javob bersangiz, ko'proq ball olasiz: to'g'ri javob ballning yarmini, tezlik esa qolgan yarmini beradi. Noto'g'ri javob — 0 ball."

🖥 Natija ekrani: To'g'ri!/Noto'g'ri, reyting.

🎙 "Har savoldan keyin to'g'ri javob va jonli reyting ko'rinadi."

🖥 Yakuniy shohsupa.

🎙 "Oxirida g'oliblar shohsupasi chiqadi. Ballaringiz XP'ga aylanib, profilingizga qo'shiladi. Birinchi o'rin uchun 'CTF chempioni' yutug'i beriladi."

---

## 7-qism. Reyting, yutuqlar va profil (≈3 daq)

🖥 **Reyting** → tablar: Umumiy, Haftalik, Oylik, Guruh, Bug Bounty, CTF, Janglar.

🎙 "Reytingda boshqalar bilan solishtirasiz. Umumiy reyting butun XP bo'yicha. Haftalik va oylik — shu davrda to'plangan XP. Guruh — faqat guruhingiz ichida. Bug Bounty, CTF va Janglar — har bir yo'nalish bo'yicha alohida. Reyting real vaqtda yangilanadi."

🖥 **Yutuqlar** sahifasi, qulflangan va ochilganlar, pastdagi darajalar zinapoyasi.

🎙 "Yutuqlar bo'limida 10 ta yutuq bor: Birinchi qon, Chaqmoq, SQL ustasi va boshqalar. Har biri qo'shimcha XP beradi. Pastda esa barcha 10 daraja va ular uchun kerakli XP."

🖥 **Profil** → **Profilni tahrirlash** (avatar havolasi, o'zingiz haqingizda), **Parolni o'zgartirish**.

🎙 "Profilda yechgan topshiriqlaringiz va yutuqlaringiz ko'rinadi. Bu yerda avatar qo'yishingiz, o'zingiz haqingizda yozishingiz va parolingizni o'zgartirishingiz mumkin."

---

## 8-qism. Qoidalar va maslahatlar (≈2 daq)

🎙 "Yakunida bir nechta muhim qoida:
1. Hujumlarni **faqat** CyberArena labolarida qiling. Platformaning o'zi, boshqa talabalarning qurilmalari va tashqi saytlar — taqiqlangan.
2. Flag va yechimlarni boshqalarga bermang. Flaglar shaxsiy, baribir ishlamaydi, siz esa o'rganish imkoniyatini yo'qotasiz.
3. Har bir topshiriqdan keyin 'Kod' va 'Tuzatish' bo'limlarini o'qing. Maqsad faqat buzish emas, balki himoya qilishni o'rganish.
4. Muammo bo'lsa — lab ochilmasa yoki xato chiqsa — avval 'Qayta tiklash'ni sinang, keyin mentoringizga yozing.

Omad! Buzing, o'rganing, bellashing va yuting!"

---

## Tez-tez beriladigan savollar (video tavsifiga qo'shish uchun)

| Muammo | Yechim |
|---|---|
| Sayt ochilmayapti | Tailscale yoqilganini tekshiring. Sinfda bo'lsangiz, bitta Wi-Fi'ga ulanganingizni tekshiring. |
| "Lab sessiyasi faol emas" | Labning vaqti tugagan. Lab sahifasidan qayta boshlang. |
| Lab tabi ochilmadi | Brauzer pop-up'ni bloklagan. Manzil satridagi belgidan ruxsat bering yoki "Labni ochish"ni bosing. |
| Flag to'g'ri, lekin qabul qilinmadi | Bo'sh joy yoki ortiqcha belgi qolmaganini tekshiring. Flag aynan sizning labingizdan olingan bo'lishi kerak. |
| "So'rovlar juda ko'p" | Juda tez-tez yubordingiz. Bir daqiqa kutib, qayta urinib ko'ring. |
