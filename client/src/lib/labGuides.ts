export type LabGuide = {
  slug: string;
  /** Lab ochilgach birinchi qilinadigan ish */
  firstStep: string;
  /** Nimaga e'tibor berish kerak */
  focus: string[];
  /** Qaysi vositalar yordam beradi */
  tools: string[];
  /** Ko'p uchraydigan xato */
  watchOut: string;
};

export const LAB_GUIDES: Record<string, LabGuide> = {
  vulnshop: {
    slug: 'vulnshop',
    firstStep: "Do'konning asosiy sahifasidan boshlang: qidiruv, mahsulot sahifasi, sharhlar va buyurtmalar bo'limlarini birma-bir ochib chiqing.",
    focus: [
      "Manzil qatoridagi ?id=, ?order= kabi raqamlar — ularni o'zgartirib ko'ring.",
      "Sharh yozganda matn sahifada qanday ko'rsatilishini kuzating.",
      "Qidiruv maydoniga tirnoq (') yoki maxsus belgi kiriting.",
      "Savatcha va to'lov so'rovlarida narx qayerdan kelayotganini tekshiring.",
    ],
    tools: ["Brauzer (DevTools → Network)", "Sahifa manbasi (Ctrl+U)", "DevTools → Elements"],
    watchOut: "Faqat tugmalarni bosish yetarli emas — har bir so'rov va URL parametrini ongli ravishda o'zgartirib ko'rish kerak.",
  },
  vulnapi: {
    slug: 'vulnapi',
    firstStep: "Avval API hujjatlarini (/api/docs yoki shunga o'xshash sahifa) to'liq o'qing — har bir endpoint va parametrni yozib chiqing.",
    focus: [
      "Profil so'rovida o'z ID'ingizni boshqa raqamga almashtiring.",
      "JSON javoblarda forma ko'rsatmaydigan qo'shimcha maydonlar bormi?",
      "Profil yangilashda ortiqcha maydon (masalan, role) yuborib ko'ring.",
      "Avatar/rasm manzili kiritiladigan joyda ichki manzillarni sinang.",
    ],
    tools: ["DevTools → Network (Fetch/XHR)", "Postman yoki curl", "Brauzer konsoli"],
    watchOut: "API ko'pincha interfeysda ko'rinmaydigan maydonlarni qabul qiladi — faqat formaga ishonmang.",
  },
  vulnblog: {
    slug: 'vulnblog',
    firstStep: "Saytning robots.txt faylini va /admin, /backup kabi taxminiy yo'llarni tekshirishdan boshlang.",
    focus: [
      "Izohlar bo'limiga oddiy matn yozib, sahifa manbasida qanday chiqishini ko'ring.",
      "DevTools → Application → Cookies: qaysi qiymat sizni boshqaradi?",
      "Mavzu (theme) yoki tilni o'zgartiruvchi havolalarda ../ ketma-ketligini sinang.",
      "Eski fayl nusxalari boshqa kengaytmada qolgan bo'lishi mumkin (.bak, .old, .zip).",
    ],
    tools: ["robots.txt", "DevTools → Application", "Sahifa manbasi"],
    watchOut: "Cookie'ni o'zgartirishdan oldin uning aynan nima uchun javob berishini aniqlang.",
  },
  vulnauth: {
    slug: 'vulnauth',
    firstStep: "Login va parol tiklash sahifalarini ochib, mavjud va mavjud bo'lmagan foydalanuvchi bilan javoblarni solishtiring.",
    focus: [
      "Xato xabarlari bir xilmi yoki foydalanuvchi bor-yo'qligini oshkor qiladimi?",
      "Parol tiklash kodida nechta urinish mumkin? Cheklov bormi?",
      "Tiklash kodining uzunligi va amal qilish muddatiga e'tibor bering.",
      "JWT tokenni dekodlab, sarlavha (header) va imzo qismini o'rganing.",
    ],
    tools: ["DevTools → Network", "DevTools → Application → Local Storage", "jwt.io yoki konsol"],
    watchOut: "Har bir urinishdan keyin javob va vaqtni yozib boring — farq ko'pincha bitta so'zda bo'ladi.",
  },
  vulnfiles: {
    slug: 'vulnfiles',
    firstStep: "Fayllar ro'yxati va yuklab olish sahifasini oching, papka manzillarini fayl nomisiz ochib ko'ring.",
    focus: [
      "Yuklab olish havolasidagi fayl nomini ../ bilan o'zgartirib ko'ring.",
      "Yuklashda faqat kengaytma tekshiriladimi yoki fayl turi ham?",
      "Yuklangan fayl qayerda saqlanadi va qanday manzilda ochiladi?",
      "Papka ro'yxati ochiq bo'lsa, unda qanday fayllar bor?",
    ],
    tools: ["Brauzer manzil qatori", "DevTools → Network", "curl"],
    watchOut: "Filtr bir marta ishlaydi — ikki marta yozilgan ../ ba'zan filtrdan o'tib ketadi.",
  },
  vulnbank: {
    slug: 'vulnbank',
    firstStep: "Pul o'tkazish va vaucher sahifalarini oching, so'rovlarni DevTools → Network'da kuzatib, maydonlarni yozib chiqing.",
    focus: [
      "Summa maydoniga manfiy son yoki juda katta son kiriting.",
      "Vaucherni ikki tabda bir vaqtda ishlatib ko'ring (poyga holati).",
      "Balans va summa serverda qayta tekshiriladimi?",
      "CSRF: boshqa sayt sizning nomingizdan so'rov yubora oladimi?",
    ],
    tools: ["DevTools → Network", "Ikki brauzer tabi", "Postman/curl"],
    watchOut: "Interfeysdagi cheklovlar (min/max) serverdagi tekshiruv degani emas — so'rovni to'g'ridan-to'g'ri yuboring.",
  },
};

export const LAB_ORDER = ['vulnshop', 'vulnapi', 'vulnblog', 'vulnauth', 'vulnfiles', 'vulnbank'];
