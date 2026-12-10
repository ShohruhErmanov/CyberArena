export interface RecommendedTool {
  id: string;
  name: string;
  category: 'Browser' | 'CLI' | 'Proxy' | 'Crypto' | 'Inspection';
  description: string;
  safeExample: string;
  safetyWarning: string;
}

export const LAB_TOOLS: Record<string, RecommendedTool[]> = {
  vulnshop: [
    {
      id: 'devtools-network',
      name: 'Brauzer DevTools (Network & Storage)',
      category: 'Browser',
      description: "So'rov va javoblarni kuzatish, parametrlar (GET/POST) va cookie ma'lumotlarini o'rganish uchun asosiy vosita.",
      safeExample: "F12 ni bosing -> 'Network' tabiga o'ting -> Mahsulot qidiring -> 'Fetch/XHR' bo'limida so'rov parametrlarini ko'ring.",
      safetyWarning: "Ushbu vositadan faqat CyberArena laboratoriya muhiti doirasida foydalaning. Tashqi tizimlarga nisbatan qo'llash taqiqlanadi.",
    },
    {
      id: 'curl-client',
      name: 'cURL HTTP mijoz',
      category: 'CLI',
      description: "Brauzersiz to'g'ridan-to'g'ri HTTP so'rovlarini shakllantirish, sarlavhalar va maxsus belgilarni test qilish imkonini beradi.",
      safeExample: "curl -i \"$LAB_URL/products?q=test'\" -H \"Accept: application/json\"",
      safetyWarning: "Faqat CyberArena laboratoriya shlyuzi bergan manzilga ($LAB_URL) so'rov yuboring. Hech qachon begona IP-manzillarni maqsad qilmang.",
    },
    {
      id: 'zap-repeater',
      name: 'OWASP ZAP / Xavfsizlik Proksi',
      category: 'Proxy',
      description: "So'rovlarni ushlab qolish (intercept), o'zgartirish va takroran yuborish (repeater) orqali parametrlar manipulyatsiyasini tekshiradi.",
      safeExample: "So'rovni ushlab qoling -> narx yoki miqdor maydonini o'zgartiring -> serverga jo'nating va javobni tahlil qiling.",
      safetyWarning: "Avtomatlashtirilgan ommaviy skanerlarni ishga tushirmang. Faqat maqsadli tahlil uchun qo'lda tekshiruv bajaring.",
    },
  ],
  vulnapi: [
    {
      id: 'devtools-xhr',
      name: 'DevTools Fetch/XHR tahlilchisi',
      category: 'Browser',
      description: "REST API so'rovlari va JSON javoblarni tahlil qilish, ko'rinmas ma'lumotlar va avtorizatsiya sarlavhalarini tekshirish vositasi.",
      safeExample: "DevTools -> Network -> Fetch/XHR -> Profil so'rovini tanlang -> Response tabida JSON obyektini o'rganing.",
      safetyWarning: "Faqat o'z sessiyangizdagi API endpointlarini tahlil qiling. Tashqi API xizmatlariga so'rov yubormang.",
    },
    {
      id: 'postman-curl',
      name: 'cURL / REST mijoz',
      category: 'CLI',
      description: "Maxsus JSON tanasi (payload) yuborish, BOLA va mass-assignment zaifliklarini tekshirish uchun qulay.",
      safeExample: "curl -i -X PATCH \"$LAB_URL/api/v1/users/me\" -H \"Content-Type: application/json\" -d '{\"displayName\":\"NewName\"}'",
      safetyWarning: "SSRF testlarida faqat ko'rsatilgan laboratoriya ichki xizmatlarini tekshiring, tashqi internet tarmoqlariga ulanmang.",
    },
    {
      id: 'jwt-inspector',
      name: 'JWT dekoder va tahlil vositasi',
      category: 'Crypto',
      description: "JSON Web Token tarkibiy qismlarini (Header, Payload, Signature) o'qish va talqin qilish vositasi.",
      safeExample: "echo \"$JWT_TOKEN\" | cut -d. -f1,2 | base64 -d 2>/dev/null",
      safetyWarning: "Faqat laboratoriya sessiyasida berilgan o'quv tokenlarini tekshiring.",
    },
  ],
  vulnblog: [
    {
      id: 'robots-inspector',
      name: 'Sayt xaritasi va robots.txt tahlili',
      category: 'Inspection',
      description: "Qidiruv robotlari uchun yopiq bo'lgan yo'llar, zaxira nusxalar va ma'muriy panellarni aniqlash.",
      safeExample: "Brauzer manzil qatoriga kiriting: $LAB_URL/robots.txt",
      safetyWarning: "Lug'at asosida yuqori tezlikda tajovuzkor yo'llarni qidirish (brute-force) taqiqlanadi. Qo'lda o'rganing.",
    },
    {
      id: 'cookie-storage',
      name: 'DevTools Application / Cookie tahrirchi',
      category: 'Browser',
      description: "Cookie qiymatlarini ko'rish, roli yoki identifikatori mijoz tomonida saqlanganligini tahlil qilish.",
      safeExample: "DevTools -> Application -> Cookies -> $LAB_URL -> 'role' yoki 'user' qiymatini o'rganing.",
      safetyWarning: "Mijoz ma'lumotlarini manipulyatsiya qilishni faqat o'zingizning lab nusxangizda sinang.",
    },
    {
      id: 'traversal-tester',
      name: 'Path Traversal tekshiruvi (cURL)',
      category: 'CLI',
      description: "Fayl tizimidagi ota-kataloglarga chiqish (../) va yo'llarni filtrlash xatolarini o'rganish.",
      safeExample: "curl -i \"$LAB_URL/theme?file=../../config.json\"",
      safetyWarning: "Laboratoriya konteyneridan tashqaridagi haqiqiy server fayllarini qidirmang. Muhit to'liq izolyatsiyalangan.",
    },
  ],
  vulnauth: [
    {
      id: 'timing-curl',
      name: 'cURL vaqt o\'lchagich (Timing Analysis)',
      category: 'CLI',
      description: "Serverning mavjud va mavjud bo'lmagan foydalanuvchilar uchun javob berish vaqtini o'lchash vositasi.",
      safeExample: "curl -w \"Vaqt: %{time_total}s\\n\" -s -o /dev/null -X POST \"$LAB_URL/login\" -d \"user=test&pw=123\"",
      safetyWarning: "Hujumlar chastotasini cheklang. Tizimga xizmat ko'rsatishni rad etish (DoS) holatlarini keltirib chiqarmang.",
    },
    {
      id: 'jwt-alg-none',
      name: 'JWT sarlavha tekshirgich',
      category: 'Crypto',
      description: "Token sarlavhasida algoritm tekshiruvini va 'none' algoritmini sinash tahlili.",
      safeExample: "node -e \"console.log(Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url'))\"",
      safetyWarning: "Faqat mashg'ulot tokenlari bilan ishlang.",
    },
  ],
  vulnfiles: [
    {
      id: 'magic-bytes-inspector',
      name: 'Fayl sarlavhasi va Magic Bytes tahlili',
      category: 'Inspection',
      description: "Fayl turlari (PNG, JPG, PHP, TXT) haqiqiy bayt darajasida qanday aniqlanishini tekshirish.",
      safeExample: "head -c 8 file.png | xxd",
      safetyWarning: "Haqiqiy zararli kod (malware) yuklash qat'iyan taqiqlanadi. Faqat xavfsiz o'quv isbotlari yuklang.",
    },
    {
      id: 'traversal-download',
      name: 'Yuklab olish so\'rovlari inspektori',
      category: 'CLI',
      description: "Fayl yuklab olish parametrlarini va ikki tomonlama kodlash (URL encoding) filtrlarini o'rganish.",
      safeExample: "curl -i \"$LAB_URL/download?name=....//....//secret.txt\"",
      safetyWarning: "Faqat laboratoriyaning izolyatsiyalangan fayllari bilan ishlang.",
    },
  ],
  vulnbank: [
    {
      id: 'race-requester',
      name: 'Parallel so\'rovlar sinov vositasi',
      category: 'CLI',
      description: "Bir vaqtda (parallel) yuborilgan ikkita so'rov orqali poyga holatini (race condition) tekshirish.",
      safeExample: "node -e \"Promise.all([fetch('$LAB_URL/voucher',{method:'POST'}), fetch('$LAB_URL/voucher',{method:'POST'})]).then(console.log)\"",
      safetyWarning: "Parallel so'rovlarni faqat o'z vaucheringiz bilan 2-3 so'rov doirasida sinang. Tarmoqni ortiqcha yuklamang.",
    },
    {
      id: 'network-waterfall',
      name: 'DevTools Network Waterfall va Timing',
      category: 'Browser',
      description: "Tranzaksiyalarning bajarilish vaqti va server I/O kechikishini kuzatish.",
      safeExample: "DevTools -> Network -> Waterfall ustunida so'rovning kutish va qabul qilish vaqtlarini ko'ring.",
      safetyWarning: "Barcha moliyaviy amaliyotlar faqat o'quv balansida bajariladi.",
    },
  ],
};

export const DEFAULT_TOOLS: RecommendedTool[] = [
  {
    id: 'devtools-general',
    name: 'Brauzer Ishlab chiquvchi Asboblari (F12)',
    category: 'Browser',
    description: "HTML elementlari, tarmoq so'rovlari va konsol xatolarini tekshirish.",
    safeExample: "F12 ni bosing va Network hamda Console bo'limlarini kuzating.",
    safetyWarning: "Faqat laboratoriya muhitida qo'llang.",
  },
  {
    id: 'curl-general',
    name: 'cURL buyruq qatori mijozi',
    category: 'CLI',
    description: "So'rov parametrlarini aniq sozlab yuborish va server javoblarini xom ko'rinishda o'qish.",
    safeExample: "curl -i \"$LAB_URL\"",
    safetyWarning: "Tashqi serverlarga so'rov yuborish taqiqlanadi.",
  },
];

export function getToolsForLab(slug: string): RecommendedTool[] {
  return LAB_TOOLS[slug] || DEFAULT_TOOLS;
}
