// Steganography Lab mazmuni: 6 modul, interaktiv vazifalar va 8 topshiriq.
// To'g'ri javoblar (`expect`) faqat serverda qoladi: publicActivity() ularni olib tashlaydi.
import crypto from 'node:crypto';
import type { CourseExercise, CourseModule } from '../lib/courseLab.js';
import { bitsWord, buildSample, caseCode, encodePhrase, extractCode, sampleNames, trailingCount, type SampleSet } from './samples.js';

export const STEGO_LAB_SLUG = 'stegolab';
export const STEGO_BADGE = 'STEGO_DETECTIVE';
export const MODULES_BONUS_XP = 200;
export const MODULES_BONUS_REF = 'stegolab:all-modules';
export const REPORT_SLUG = 'stego-final-report';
export const INVESTIGATION_SLUG = 'stego-investigation';
export const STEGO_XP = { EASY: 50, MEDIUM: 100, HARD: 150 } as const;

export const STEGO_ACHIEVEMENTS = [
  {
    key: STEGO_BADGE,
    name: 'STEGO DETECTIVE',
    description: "Steganografiya labini to'liq yakunladi va raqamli mediada yashiringan ma'lumotni tahlil qilish hamda tekshirish qobiliyatini ko'rsatdi.",
    icon: 'ScanSearch',
    xpBonus: 0,
  },
];

// ---------------------------------------------------------------------------
// Faoliyat (vazifa/topshiriq) modeli
// ---------------------------------------------------------------------------
export type StegoTool = 'inspector' | 'compare' | 'visualizer' | 'simulator' | 'analysis';
export type Field =
  | { id: string; kind: 'choice'; label: string; options: string[] }
  | { id: string; kind: 'multi'; label: string; options: string[] }
  | { id: string; kind: 'match'; label: string; left: string[]; right: string[] }
  | { id: string; kind: 'text'; label: string; placeholder?: string; maxLength: number }
  | { id: string; kind: 'image'; label: string };
/** number — bitta variant; number[] — multi (to'plam) yoki match (tartibli); funksiya — matn/rasm uchun. */
type Expect = number | number[] | ((value: string, userId: string) => boolean);

export interface Activity {
  key: string;
  title: string;
  intro: string;
  instructions: string[];
  samples?: SampleSet;
  tools: StegoTool[];
  fields: Field[];
  expect: Record<string, Expect>;
  /** To'g'ri bajarilgandan keyin ko'rsatiladigan tahlil hisoboti. */
  report: string[];
}
export type PublicActivity = Omit<Activity, 'expect' | 'report'>;
export const publicActivity = ({ expect: _e, report: _r, ...rest }: Activity): PublicActivity => rest;

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toUpperCase();
const is = (want: string | ((u: string) => string)) => (v: string, u: string) => norm(v) === norm(typeof want === 'string' ? want : want(u));
const q = (text: string, options: string[], correct: number, explanation: string) => ({ q: text, options, correct, explanation });

// ---------------------------------------------------------------------------
// Modullar (nazariya va viktorina umumiy kurs dvigateli orqali beriladi)
// ---------------------------------------------------------------------------
interface StegoModule extends CourseModule {
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  durationMin: number;
  tools: StegoTool[];
  samples: SampleSet;
}
const base = { datasets: [], vulnerable: null, secure: null, testCases: [] };

export const MODULES: StegoModule[] = [
  {
    ...base,
    key: 'intro', order: 1, title: 'Steganografiyaga kirish', difficulty: 'EASY', durationMin: 10, tools: [], samples: 'gallery',
    summary: "Ma'lumot borligining o'zini yashirish san'ati: tarix, atamalar va kriptografiyadan farqi.",
    objectives: ['Steganografiya maqsadini tushuntirish', 'Uni kriptografiyadan farqlash', 'Tashuvchi, yuk va stego fayl atamalarini qo\'llash'],
    theory: [
      "Steganografiya — xabar mavjudligining o'zini yashirish usuli. Yunoncha «steganos» (yopiq) va «graphein» (yozmoq) so'zlaridan olingan. Tashqi kuzatuvchi oddiy rasm, musiqa yoki matnni ko'radi va ichida boshqa ma'lumot borligini sezmaydi.",
      "Tarixda ko'rinmas siyoh, mum ostiga yozilgan taxtachalar va nuqta kattaligidagi mikrofotolar ishlatilgan. Bugun shu g'oya raqamli fayllarda uchraydi: mualliflik belgisi (raqamli suv belgisi) kabi qonuniy maqsadlarda ham, nazoratdan yashirin ma'lumot chiqarish uchun ham.",
      "Kriptografiya xabarning mazmunini himoya qiladi: shifrlangan matnni hamma ko'radi, lekin o'qiy olmaydi. Steganografiya xabar borligini yashiradi, lekin topilsa, uni hamma o'qiy oladi. Shuning uchun ular ko'pincha birga ishlatiladi: avval shifrlash, keyin yashirish.",
      "Uchta asosiy atama: tashuvchi (cover) — oddiy ko'rinadigan asl fayl; yuk (payload) — yashiriladigan ma'lumot; stego fayl — yuk joylangan tashuvchi.",
      "Turlari: rasm (piksel bitlari), audio (tovush namunalarining kichik bitlari), video (kadrlar va tovush), matn (bo'shliqlar, ko'rinmas belgilar, birinchi harflar). Rasm eng qulay tashuvchi: ma'lumot ko'p va kichik o'zgarish ko'zga ko'rinmaydi.",
    ],
    flow: ['Tashuvchi fayl tanlanadi', 'Yuk bitlarga aylantiriladi', 'Bitlar tashuvchiga joylanadi', 'Stego fayl uzatiladi', "Qabul qiluvchi yukni ajratib oladi"],
    remediation: [
      "Himoyachi uchun asosiy xulosa: shifrlangan trafikni topish yetarli emas, oddiy ko'rinadigan fayllar ham ma'lumot tashishi mumkin.",
      "Kompaniyada chiqayotgan fayllar turi va hajmi uchun qoida bo'lishi kerak (DLP siyosati).",
      "Tergovda asl fayl bilan solishtirish imkoni eng kuchli dalillardan biri — asl nusxalarni saqlang.",
    ],
    quiz: [
      q('Steganografiyaning asosiy maqsadi nima?', ["Xabarni o'qib bo'lmaydigan qilish", "Xabar mavjudligini yashirish", 'Faylni siqish', "Fayl butunligini tekshirish"], 1, "Steganografiya xabar borligini yashiradi; o'qib bo'lmaydigan qilish — kriptografiya vazifasi."),
      q('Yuk joylangan tayyor fayl qanday ataladi?', ['Tashuvchi (cover)', 'Kalit', 'Stego fayl', 'Xesh'], 2, "Tashuvchi + yuk = stego fayl."),
      q("Nima uchun shifrlash va steganografiya birga ishlatiladi?", ["Fayl kichrayadi", "Topilgan taqdirda ham mazmun himoyalangan qoladi", "Rasm sifati oshadi", "Shifrlash metadatani o'chiradi"], 1, "Yashirish fosh bo'lsa, ikkinchi qatlam — shifrlash — mazmunni himoya qiladi."),
      q("Qaysi biri steganografiyaning qonuniy qo'llanishi?", ['Raqamli suv belgisi', 'Parol xeshlash', 'TLS sertifikati', 'Zaxira nusxa'], 0, "Ko'rinmas suv belgisi mualliflik huquqini isbotlashga yordam beradi."),
    ],
  },
  {
    ...base,
    key: 'metadata', order: 2, title: 'Rasm metadatasi tahlili', difficulty: 'EASY', durationMin: 15, tools: ['inspector', 'compare'], samples: 'gallery',
    summary: "EXIF, kengaytma va MIME turi, o'lcham va rang chuqurligi — rasmni ochmasdan nima bilish mumkin.",
    objectives: ["Rasm metadatasi va EXIF maydonlarini o'qish", 'Kengaytma bilan haqiqiy formatni solishtirish', "G'ayrioddiy fayl xususiyatini aniqlash"],
    theory: [
      "Metadata — fayl haqidagi ma'lumot: qaysi qurilma yoki dastur yaratgan, qachon, qanday o'lchamda. Fotosuratlarda u ko'pincha EXIF standartida saqlanadi: Make, Model, Software, DateTime, Artist.",
      "PNG fayl bo'laklardan (chunk) iborat: IHDR — o'lcham va rang turi, tEXt — matnli izohlar, eXIf — EXIF, IDAT — siqilgan piksellar, IEND — oxiri. IEND dan keyingi baytlarni rasm dasturi ko'rsatmaydi, shuning uchun ular alohida tekshiriladi.",
      "Kengaytma faylning haqiqiy turini bildirmaydi, u shunchaki nomning bir qismi. Haqiqiy tur fayl boshidagi imzo («magic bytes») bilan aniqlanadi: PNG 89 50 4E 47 bilan, JPEG FF D8 FF bilan, BMP 42 4D bilan boshlanadi.",
      "Hajmni baholash: siqilmagan 24 bitli rasm kengligi × balandligi × 3 bayt joy oladi. PNG odatda undan ancha kichik. Kutilganidan katta fayl tekshirishga arziydi, lekin sababi oddiy siqilmaslik ham bo'lishi mumkin.",
      "Metadatani o'zgartirish oson. U tergovda yo'nalish beradi, lekin yakka o'zi isbot emas: vaqt, dastur va muallif boshqa manbalar (jurnallar, pochta serveri) bilan tasdiqlanadi.",
    ],
    flow: ['Imzo baytlarini o\'qish', 'Kengaytma bilan solishtirish', "O'lcham va rang chuqurligini tekshirish", 'EXIF va matn maydonlarini ko\'rish', 'Oxiridagi ortiqcha baytlarni tekshirish'],
    remediation: [
      "Fayl qabul qilishda kengaytmaga emas, imzo va haqiqiy tuzilishga tayaning.",
      "Tashqariga chiqadigan rasmlardan EXIF ni olib tashlang: joylashuv, qurilma va muallif oshkor bo'lishi mumkin.",
      "Tergovda metadatani faqat nusxada oching, asl faylning SHA-256 xeshini oldindan yozib qo'ying.",
    ],
    quiz: [
      q("Faylning haqiqiy formatini nima ishonchliroq ko'rsatadi?", ['Kengaytma', 'Fayl nomi', 'Fayl boshidagi imzo baytlari', 'Fayl sanasi'], 2, 'Imzo baytlari fayl mazmunining bir qismi; kengaytmani istalgancha almashtirish mumkin.'),
      q("160×120 o'lchamli 24 bitli rasm siqilmagan holda taxminan necha bayt?", ['19 200', '57 600', '7 200', '480'], 1, '160 × 120 × 3 = 57 600 bayt.'),
      q('EXIF Software maydoni nimani bildiradi?', ["Faylni yaratgan yoki oxirgi saqlagan dasturni", 'Rasm muallifini', 'Kompyuter nomini', 'Rasm hajmini'], 0, "Software — dastur nomi. Kutilmagan dastur nomi qo'shimcha tekshiruvga sabab bo'ladi."),
      q("Metadatada shubhali dastur nomi topildi. To'g'ri xulosa qaysi?", ["Yashirin xabar isbotlandi", "Fayl zararli", "Bu belgi, boshqa dalillar bilan tasdiqlash kerak", "E'tibor berish shart emas"], 2, "Metadata oson o'zgartiriladi: u yo'nalish beradi, lekin yakka isbot emas."),
    ],
  },
  {
    ...base,
    key: 'lsb', order: 3, title: 'LSB steganografiya', difficulty: 'MEDIUM', durationMin: 20, tools: ['visualizer'], samples: 'cover',
    summary: "Eng kichik bit nima, matn piksellarga qanday yoziladi va nima uchun ko'z buni sezmaydi.",
    objectives: ['RGB qiymatini ikkilik ko\'rinishga o\'tkazish', 'Eng kichik bitni (LSB) ajratish', 'Bitlardan xabarni qayta yig\'ish'],
    theory: [
      "Har bir piksel uchta kanaldan iborat: qizil (R), yashil (G), ko'k (B). Har kanal 0–255 oralig'idagi son, ya'ni 8 bit. Masalan, 180 = 10110100.",
      "Eng o'ngdagi bit — eng kichik bit (Least Significant Bit). U qiymatni faqat 1 ga o'zgartiradi: 10110100 (180) → 10110101 (181). Eng chapdagi bit esa 128 ga o'zgartiradi.",
      "Kodlash: matn baytlarga, baytlar bitlarga aylantiriladi. Har bit navbatdagi kanalning LSB'siga yoziladi. Bitta piksel 3 bit saqlaydi, bitta ASCII harf uchun 8 kanal kerak.",
      "Nega ko'rinmaydi? Kanal qiymati ko'pi bilan 1 birlikka (0,4%) o'zgaradi. Inson ko'zi ham, oddiy monitor ham bu farqni ajrata olmaydi. Bundan tashqari, o'rtacha yarmida bit allaqachon kerakli qiymatda bo'ladi va umuman o'zgarmaydi.",
      "Sig'im: kenglik × balandlik × 3 ÷ 8 bayt. 160×120 rasmga 7200 baytgacha sig'adi. Yuk qancha katta bo'lsa, statistik iz shuncha aniq ko'rinadi.",
    ],
    flow: ['Matn → baytlar', 'Baytlar → bitlar', "Har bit kanal LSB'siga yoziladi", 'Rasm siqishda yo\'qotishsiz formatda saqlanadi', "LSB'lar o'qilib, matn tiklanadi"],
    remediation: [
      "LSB yuk juda mo'rt: JPEG'ga qayta kodlash, o'lchamni o'zgartirish yoki LSB'ni tasodifiylash uni yo'q qiladi.",
      "Pochta va fayl shlyuzida rasmlarni qayta kodlash (Content Disarm & Reconstruction) amaliy himoya hisoblanadi.",
      "Yo'qotishsiz formatlar (PNG, BMP) LSB uchun qulay — ular tashqariga ommaviy chiqsa, e'tibor bering.",
    ],
    quiz: [
      q("10110100 sonining LSB'si qaysi?", ["Chapdagi 1", "O'ngdagi 0", "O'rtadagi 1", 'Hammasi'], 1, "LSB — eng o'ngdagi bit. Bu yerda u 0."),
      q("LSB o'zgarsa, kanal qiymati ko'pi bilan qanchaga o'zgaradi?", ['1', '8', '128', '255'], 0, 'Eng kichik bitning vazni 1.'),
      q('Bitta ASCII harfni yashirish uchun nechta rang kanali kerak (kanaliga 1 bit)?', ['1', '3', '8', '24'], 2, 'ASCII harf 1 bayt = 8 bit, har kanal 1 bit saqlaydi.'),
      q("Nega LSB xabar JPEG'ga aylantirilganda yo'qoladi?", ["JPEG parol qo'yadi", "JPEG yo'qotishli siqadi va kichik qiymatlarni o'zgartiradi", "JPEG faqat kulrang", "JPEG'da piksel yo'q"], 1, "Yo'qotishli siqish aynan ko'zga sezilmaydigan kichik farqlarni tashlab yuboradi."),
    ],
  },
  {
    ...base,
    key: 'hide-extract', order: 4, title: 'Xabarni yashirish va ajratib olish', difficulty: 'MEDIUM', durationMin: 20, tools: ['simulator'], samples: 'cover',
    summary: "Izolyatsiyalangan simulyatorda to'liq aylana: rasm tanlash, kodlash, solishtirish, ajratish.",
    objectives: ['Namuna rasmga matn kodlash', "Asl va o'zgargan piksellarni solishtirish", 'Yaratilgan rasmdan xabarni tiklash'],
    theory: [
      "Simulyator faqat labning sintetik rasmlari bilan ishlaydi. Matn ko'pi bilan 200 belgi. Rasm xotirada qayta ishlanadi, diskka yoki tashqi xizmatga yuborilmaydi.",
      "O'quv formati oddiy: 2 baytli «SL» imzosi, 2 baytli uzunlik, keyin UTF-8 matn. Imzo ajratgichga «bu yerda xabar bor» deb bildiradi, uzunlik esa qayerda to'xtashni ko'rsatadi.",
      "Haqiqiy vositalar boshqacha format, tartib yoki shifrlash ishlatishi mumkin. Shuning uchun ajratgich «xabar topilmadi» desa, bu rasm toza degani emas — faqat shu formatdagi xabar yo'q.",
      "Natijani baholash: o'zgargan piksellar soni, eng katta farq (LSB uchun 1) va PSNR. PSNR 50 dB dan yuqori bo'lsa, farq ko'zga ko'rinmaydi.",
    ],
    flow: ['Rasm tanlash', 'Matn kiritish', 'LSB kodlash', "Piksellarni solishtirish", 'Ajratib olish va tekshirish'],
    remediation: [
      "Ajratish vositasi formatga bog'liq: salbiy natijani hisobotda «shu vosita bilan topilmadi» deb yozing.",
      "Fayl qabul qiladigan xizmatda tur, hajm va o'lchamni serverda tekshiring — bu lab ham shunday qiladi.",
      "Har doim nusxada ishlang; asl dalil faylini o'zgartirmang.",
    ],
    quiz: [
      q("Formatdagi uzunlik maydoni nima uchun kerak?", ["Rasmni siqish uchun", "Ajratgich qayerda to'xtashni bilishi uchun", 'Parol sifatida', "Rang chuqurligi uchun"], 1, "Uzunliksiz ajratgich butun rasm LSB'larini matn deb o'qigan bo'lardi."),
      q("Ajratgich «xabar topilmadi» dedi. Bu nimani anglatadi?", ['Rasm aniq toza', "Rasm buzilgan", "Shu formatdagi xabar yo'q", "Rasm shifrlangan"], 2, "Boshqa format, tartib yoki shifrlash ishlatilgan bo'lishi mumkin."),
      q("LSB kodlashdan keyin eng katta kanal farqi qancha bo'lishi kutiladi?", ['0', '1', '16', '128'], 1, "Faqat eng kichik bit o'zgaradi."),
      q("Yuqori PSNR nimani bildiradi?", ["Rasmlar bir-biriga juda yaqin", 'Rasm katta', "Xabar uzun", 'Fayl zararli'], 0, 'PSNR qanchalik yuqori bo\'lsa, farq shunchalik kichik.'),
    ],
  },
  {
    ...base,
    key: 'detection', order: 5, title: 'Steganografiyani aniqlash', difficulty: 'MEDIUM', durationMin: 25, tools: ['analysis', 'inspector', 'compare'], samples: 'pair',
    summary: "Stegotahlil: LSB tekisligi, hajm va metadata belgilari, statistik g'oya va avtomatik vositalar chegarasi.",
    objectives: ["LSB tekisligini o'qish", 'Shubhali va oddiy rasmni solishtirish', "Nega bitta belgi isbot emasligini tushuntirish"],
    theory: [
      "Stegotahlil (steganalysis) — yashirin ma'lumot borligini aniqlash. U ko'pincha xabarni o'qimaydi, balki «bu fayl oddiy emas» degan ehtimolni baholaydi.",
      "Ko'z bilan tekshirish rasmning o'zida foyda bermaydi, lekin LSB tekisligida beradi. Silliq rasmda LSB tekisligi ham naqshli bo'ladi. Yuk yozilgan joyda esa televizor shovqiniga o'xshash tasodifiy soha paydo bo'ladi.",
      "Statistik g'oya: yonma-yon piksellarda LSB qanchalik tez-tez almashadi? Silliq sohada almashish ulushi 0 ga yaqin, tasodifiy bitlarda 50% atrofida. Rasmni gorizontal bo'laklarga bo'lsak, keskin sakrash yuk joyini ko'rsatadi.",
      "Tuzoq: kamera shovqini bor oddiy fotosuratda butun LSB tekisligi tasodifiy ko'rinadi, ya'ni ulush hamma joyda 50%. Bu toza rasm! Muhimi — mutlaq qiymat emas, rasmning qolgan qismidan farqi.",
      "Hajm ham chalg'itishi mumkin: siqilmagan PNG katta, lekin toza. Avtomatik vositalar ham noto'g'ri musbat va noto'g'ri manfiy natija beradi: qisqa yoki shifrlangan yuk deyarli iz qoldirmaydi. Shuning uchun xulosa bir nechta mustaqil belgiga tayanadi.",
    ],
    flow: ['Metadata va tuzilmani ko\'rish', 'LSB tekisligini ochish', "Bo'laklar statistikasini solishtirish", 'Muqobil izohni tekshirish', 'Ishonch darajasi bilan xulosa yozish'],
    remediation: [
      "Xulosani ishonch darajasi bilan yozing: «ehtimol yuqori», «dalil yetarli emas».",
      "Har bir belgi uchun begunoh izohni ham tekshiring: kamera shovqini, siqilmagan saqlash, tahrirlash dasturi.",
      "Avtomatik skaner natijasi — navbatni saralash vositasi, hukm emas.",
    ],
    quiz: [
      q("Toza, lekin shovqinli fotosuratning LSB tekisligi qanday ko'rinadi?", ["Butunlay qora", "Hamma joyda tasodifiy", "Faqat tepasi tasodifiy", "Faqat qizil"], 1, "Kamera shovqini LSB'larni tabiiy ravishda tasodifiy qiladi — bu klassik noto'g'ri musbat holat."),
      q("Silliq osmon rasmida yuqori 30 qator shovqinli, qolgani naqshli. Ehtimoliy sabab?", ['Kamera shovqini', "O'sha sohaga yozilgan yuk", 'BMP format', 'Past ravshanlik'], 1, "Kamera shovqini butun rasmga tarqaladi; keskin chegara esa ketma-ket yozilgan yukka xos."),
      q("Fayl hajmi kutilganidan katta. To'g'ri keyingi qadam?", ["Xodimni ayblash", "Faylni o'chirish", "Siqish darajasi va oxiridagi baytlarni tekshirish", "E'tiborsiz qoldirish"], 2, "Katta hajmning begunoh sababi ham bor: siqilmagan saqlash."),
      q("Avtomatik detektor «toza» dedi. Nimani unutmaslik kerak?", ["Natija 100% aniq", "Qisqa yoki shifrlangan yuk sezilmasligi mumkin", "Fayl o'chiriladi", "Detektor metadatani o'zgartiradi"], 1, "Noto'g'ri manfiy natija — har bir detektorning chegarasi."),
    ],
  },
  {
    ...base,
    key: 'forensics', order: 6, title: 'Raqamli ekspertiza tergovi', difficulty: 'HARD', durationMin: 35, tools: ['inspector', 'analysis', 'simulator'], samples: 'case',
    summary: "SecureTech ishi: siz raqamli ekspertsiz. To'rtta rasm, bitta savol — ichida nima bor?",
    objectives: ['Tekshiruvni takrorlanadigan tartibda olib borish', "Dalilni chalg'ituvchi belgidan ajratish", 'Dalilga asoslangan hisobot yozish'],
    theory: [
      "VAZIYAT (uydirma). SecureTech kompaniyasining pochta shlyuzi bir xodim hisobidan tashqariga yuborilgan to'rtta rasmni ushlab qoldi. Xavfsizlik bo'limi «ZAFAR» loyihasi haqidagi ma'lumot shu yo'l bilan chiqqan bo'lishi mumkin deb gumon qilmoqda.",
      "ROLINGIZ: raqamli ekspert. Vazifangiz ayblash emas, balki fakt aniqlash: qaysi faylda yashirin ma'lumot bor, buni nima isbotlaydi va qaysi belgilarning begunoh izohi bor.",
      "Dalil saqlanishi: avval har bir faylning SHA-256 xeshi yoziladi, so'ng faqat nusxa bilan ishlanadi. Xesh keyinchalik fayl o'zgarmaganini isbotlaydi. Kim, qachon, nima qilgani yoziladi (chain of custody).",
      "Takrorlanuvchanlik: boshqa ekspert sizning qadamlaringizni bajarib, aynan shu natijani olishi kerak. Shuning uchun vosita, parametr va natijani yozib boring.",
      "Hisobot faktni (nima ko'rindi) xulosadan (bu nimani anglatadi) ajratadi va himoya choralarini taklif qiladi. Muallif metadatadagi nom bilan aniqlanmaydi: uni o'zgartirish mumkin, shaxsni kirish jurnallari tasdiqlaydi.",
    ],
    flow: ['Xeshlarni yozish', 'Metadata va tuzilma', 'LSB tahlili', 'Xabarni ajratish', 'Dalillarni baholash', 'Hisobot'],
    remediation: [
      "Chiquvchi pochtada rasmlarni qayta kodlash (CDR) va metadatani tozalash.",
      "DLP qoidalari: ish vaqtidan tashqari va kutilmagan dastur bilan yaratilgan ilovalar uchun ogohlantirish.",
      "Ish stansiyalarida ruxsat etilgan dasturlar ro'yxati (allowlisting).",
      "Maxfiy loyihalar uchun eng kam huquq tamoyili va kirish jurnallari.",
    ],
    quiz: [
      q('Ekspertizada birinchi qadam qaysi?', ["Faylni tahrirlash", "Xesh olish va nusxada ishlash", "Xodim bilan bahslashish", "Faylni o'chirish"], 1, "Xesh va nusxa dalilning o'zgarmaganini keyin isbotlash imkonini beradi."),
      q("Metadatadagi Artist = «xodim-07» nimani isbotlaydi?", ["Faylni aynan shu odam yaratganini", "Hech narsani mustaqil isbotlamaydi, jurnallar bilan tasdiqlash kerak", "Fayl soxtaligini", "Xabar shifrlanganini"], 1, "Maydonni istalgan odam yozishi mumkin."),
      q('Hisobotda fakt va xulosa nega ajratiladi?', ["Hisobot uzun bo'lishi uchun", "O'quvchi dalilni mustaqil baholay olishi uchun", 'Qonun taqiqlagani uchun', "Farqi yo'q"], 1, "Fakt tekshiriladi, xulosa esa muhokama qilinadi."),
      q("Rasm orqali ma'lumot chiqishiga qarshi eng to'g'ridan-to'g'ri texnik chora?", ['Monitor ravshanligini kamaytirish', "Shlyuzda rasmni qayta kodlash va metadatani tozalash", 'Fayl nomini o\'zgartirish', "Parolni uzaytirish"], 1, "Qayta kodlash LSB yukni yo'q qiladi va metadatani olib tashlaydi."),
    ],
  },
];
export const MODULE_KEYS = MODULES.map((m) => m.key);

// ---------------------------------------------------------------------------
// Modul ichidagi interaktiv vazifalar
// ---------------------------------------------------------------------------
/** `image` maydoni uchun tekshiruvga rasm emas, server undan ajratgan xabar beriladi (topilmasa — bo'sh satr). */
const yesImage = (check: (message: string, userId: string) => boolean): Expect => check;

export const TASKS: Record<string, Activity[]> = {
  intro: [
    {
      key: 'identify', title: 'Qaysi biri steganografiya?', intro: "To'rtta vaziyatdan bittasida xabar borligining o'zi yashirilgan.", instructions: ["Har bir vaziyatda o'zingizdan so'rang: kuzatuvchi xabar borligini biladimi?", 'Bitta javobni tanlang.'], tools: [],
      fields: [{ id: 'a', kind: 'choice', label: 'Steganografiya misolini tanlang', options: ["Hujjat parol bilan ZIP arxivga joylandi", "Xat AES bilan shifrlanib yuborildi", "Uchrashuv vaqti ta'til surati piksellariga yozildi", "Fayl xeshi saytda e'lon qilindi"] }],
      expect: { a: 2 },
      report: ["Arxiv va shifrlangan xatda kuzatuvchi maxfiy narsa borligini ko'radi — bu kriptografik himoya.", "Suratda esa xabar borligi sezilmaydi: aynan shu steganografiya.", "Xesh hech narsani yashirmaydi, u butunlikni tekshiradi."],
    },
    {
      key: 'terms', title: "Atamani ta'rif bilan moslang", intro: "To'rtta asosiy atama va ularning ta'riflari.", instructions: ["Har bir atama uchun mos ta'rifni tanlang."], tools: [],
      fields: [{ id: 'm', kind: 'match', label: "Atama → ta'rif", left: ['Tashuvchi (cover)', 'Yuk (payload)', 'Stego fayl', 'Stegotahlil'], right: ["Yashirin ma'lumot borligini aniqlash jarayoni", "Ichiga ma'lumot joylangan tayyor fayl", "Oddiy ko'rinadigan asl fayl", "Yashiriladigan ma'lumotning o'zi"] }],
      expect: { m: [2, 3, 1, 0] },
      report: ['Tashuvchi + yuk = stego fayl; stegotahlil esa shu bog\'lanishni teskari tomondan izlaydi.', "Bu atamalar ekspert hisobotlarida aynan shu ma'noda ishlatiladi."],
    },
    {
      key: 'classify', title: 'Kriptografiyami yoki steganografiya?', intro: 'Vaziyatlarni uch toifaga ajrating.', instructions: ["Mazmun himoyalangan bo'lsa — kriptografiya, mavjudligi yashirilgan bo'lsa — steganografiya.", "Ikkalasi birga ishlatilgan holat ham bor."], tools: [],
      fields: [{ id: 'm', kind: 'match', label: 'Vaziyat → toifa', left: ["Messenjer xabarlarni boshdan oxir shifrlaydi", "Musiqa faylining kichik bitlariga muallif belgisi yozilgan", "Matn avval shifrlandi, keyin rasm LSB'lariga joylandi", "Xatdagi har qatorning birinchi harfi yashirin so'z hosil qiladi"], right: ['Faqat kriptografiya', 'Faqat steganografiya', 'Ikkalasi birga'] }],
      expect: { m: [0, 1, 2, 1] },
      report: ["Muallif belgisi va birinchi harflar — audio va matn steganografiyasi.", "Shifrlab, so'ng yashirish ikki qatlamni birlashtiradi: aniqlash ham, o'qish ham qiyinlashadi."],
    },
  ],
  metadata: [
    {
      key: 'suspicious', title: 'Shubhali metadatani toping', intro: "Kolleksiyadagi bitta rasmning metadatasi haqiqatga to'g'ri kelmaydi.", instructions: ["Rasmlarni birma-bir tanlab, EXIF va matn maydonlarini o'qing.", "Mantiqan bo'lishi mumkin bo'lmagan qiymatni toping."], samples: 'gallery', tools: ['inspector'],
      fields: [
        { id: 'file', kind: 'choice', label: 'Qaysi fayl?', options: sampleNames('gallery') },
        { id: 'field', kind: 'choice', label: 'Qaysi maydon?', options: ['Make', 'Software', 'DateTime', 'Title'] },
      ],
      expect: { file: 2, field: 2 },
      report: ["tungi-shahar.png: DateTime = 2039:01:01 00:00:00 — kelajakdagi va «dumaloq» sana.", "Ehtimoliy izohlar: qurilma soati sozlanmagan yoki maydon qo'lda yozilgan. Metadata o'zi bu ikkisini ajratmaydi.", "Keyingi qadam: fayl tizimi vaqti va pochta jurnali bilan solishtirish."],
    },
    {
      key: 'compare', title: 'Ikki rasmni solishtiring', intro: "dengiz.bmp va dengiz.png bir xil ko'rinadi. Fayl sifatida ular qanday farq qiladi?", instructions: ["Solishtirish panelida ikkala faylni tanlang.", "To'g'ri bo'lgan BARCHA gaplarni belgilang."], samples: 'gallery', tools: ['compare'],
      fields: [{ id: 's', kind: 'multi', label: "To'g'ri gaplar", options: ["Ikkalasining o'lchami bir xil", "BMP fayl bir necha barobar katta", "BMP ichida yashirin xabar borligi isbotlangan", 'EXIF faqat PNG nusxada bor', "PNG rang chuqurligi kamroq"] }],
      expect: { s: [0, 1, 3] },
      report: ["Hajm farqi formatdan: BMP piksellarni siqmaydi, PNG esa siqadi.", "Rang chuqurligi bir xil — 24 bit. PNG yo'qotishsiz, ya'ni piksellar aynan bir xil.", "Xulosa: hajm farqi formatni hisobga olmasdan talqin qilinmaydi."],
    },
    {
      key: 'unusual', title: "G'ayrioddiy fayl xususiyati", intro: "Bitta faylning kengaytmasi mazmuniga mos emas.", instructions: ['Har bir faylda kengaytma MIME turi bilan haqiqiy formatni solishtiring.', 'Imzo baytlariga qarang.'], samples: 'gallery', tools: ['inspector'],
      fields: [
        { id: 'file', kind: 'choice', label: 'Qaysi fayl?', options: sampleNames('gallery') },
        { id: 'real', kind: 'choice', label: 'Haqiqiy formati', options: ['JPEG', 'PNG', 'BMP', 'GIF'] },
      ],
      expect: { file: 3, real: 1 },
      report: ["hisobot-rasmi.jpg aslida PNG: imzo 89 50 4E 47 bilan boshlanadi.", "Sabab oddiy qayta nomlash bo'lishi mumkin, lekin filtrni chetlab o'tish usuli ham shunday ko'rinadi.", "Shuning uchun xizmatlar fayl turini kengaytmadan emas, imzodan aniqlashi kerak."],
    },
  ],
  lsb: [
    {
      key: 'flip', title: "Bitni almashtiring", intro: "Kanal qiymati 10110100 (180). Unga 1 biti yashirilmoqda.", instructions: ["Vizualizatorda LSB almashganda nima bo'lishini kuzating.", "Yangi ikkilik va o'nlik qiymatni yozing."], tools: ['visualizer'],
      fields: [
        { id: 'bin', kind: 'text', label: 'Yangi ikkilik qiymat (8 bit)', placeholder: '________', maxLength: 8 },
        { id: 'dec', kind: 'text', label: "Yangi o'nlik qiymat", maxLength: 3 },
      ],
      expect: { bin: is('10110101'), dec: is('181') },
      report: ["10110100 → 10110101: faqat oxirgi bit o'zgardi, 180 → 181.", "Agar yashiriladigan bit 0 bo'lganida, qiymat umuman o'zgarmas edi."],
    },
    {
      key: 'letter', title: "Harfni o'qing", intro: "Sakkizta ketma-ket kanal qiymati: 142, 201, 88, 34, 177, 90, 213, 65. LSB'larida bitta ASCII harf bor.", instructions: ["Juft son LSB'si 0, toq son LSB'si 1.", "Sakkiz bitni ketma-ket yozing va ASCII harfga aylantiring."], tools: ['visualizer'],
      fields: [
        { id: 'bits', kind: 'text', label: "Sakkiz bit", placeholder: '________', maxLength: 8 },
        { id: 'ch', kind: 'text', label: 'Harf', maxLength: 1 },
      ],
      expect: { bits: is('01001011'), ch: is('K') },
      report: ["LSB'lar: 0 1 0 0 1 0 1 1 = 01001011 = 75 = «K».", "Qiymatlarning o'zi (142, 201…) muhim emas — faqat juft yoki toqligi ahamiyatli."],
    },
    {
      key: 'capacity', title: "Sig'imni hisoblang", intro: "160×120 o'lchamli RGB rasmga kanaliga 1 bitdan qancha bayt sig'adi?", instructions: ['Piksellar × 3 kanal ÷ 8.', 'Sarlavhani hisobga olmang.'], tools: [],
      fields: [{ id: 'n', kind: 'text', label: 'Bayt soni', maxLength: 8 }],
      expect: { n: (v) => v.replace(/[\s,.]/g, '') === '7200' },
      report: ['160 × 120 × 3 = 57 600 bit, ÷ 8 = 7 200 bayt.', "Kichik rasmga ham bir necha sahifa matn sig'adi — shu sabab oddiy ko'rinadigan ilova ham e'tiborga loyiq."],
    },
  ],
  'hide-extract': [
    {
      key: 'roundtrip', title: "To'liq aylana", intro: "O'zingizning o'quv xabaringizni yashiring va tayyor rasmni topshiring.", instructions: ["Simulyatorda rasm tanlang va kamida 5 belgili xabar yozing (maxfiy ma'lumot yozmang).", '«Yashirish» tugmasini bosing, keyin «Ajratib olish» bilan tekshiring.', "«Yaratilgan rasmni biriktirish» orqali natijani javobga qo'shing."], tools: ['simulator'],
      fields: [{ id: 'img', kind: 'image', label: 'Yaratilgan stego rasm' }],
      expect: { img: yesImage((m) => m.trim().length >= 5) },
      report: ["Server rasmni mustaqil dekod qildi, «SL» imzosi va uzunlik maydonini topdi va xabarni tikladi.", "Xabar yo'qotishsiz PNG tufayli bitma-bit saqlandi."],
    },
    {
      key: 'compare', title: 'Farqni baholang', intro: "Simulyator kodlashdan keyin o'lchov natijalarini ko'rsatadi.", instructions: ["Istalgan xabarni yashiring va «Solishtirish» qismini o'qing.", "Savollarga javob bering."], tools: ['simulator'],
      fields: [
        { id: 'max', kind: 'text', label: 'Bitta kanaldagi eng katta farq', maxLength: 3 },
        { id: 'why', kind: 'choice', label: "Nega o'zgargan kanallar soni yozilgan bitlar sonidan kam?", options: ["Xabar siqiladi", "Ba'zi LSB'lar allaqachon kerakli qiymatda edi", "Simulyator xato qiladi", 'Faqat qizil kanal ishlatiladi'] },
        { id: 'jpeg', kind: 'choice', label: "Stego rasm JPEG sifatida qayta saqlansa nima bo'ladi?", options: ["Xabar katta ehtimol bilan yo'qoladi", "Xabar saqlanadi", 'Xabar shifrlanadi', "Rasm ochilmaydi"] },
      ],
      expect: { max: is('1'), why: 1, jpeg: 0 },
      report: ["Eng katta farq — 1, chunki faqat oxirgi bitga tegiladi.", "O'rtacha bitlarning yarmi tasodifan mos tushadi, shuning uchun o'zgarish yanada kam.", "Himoya uchun xulosa: shlyuzda qayta kodlash LSB kanalini uzadi."],
    },
  ],
  detection: [
    {
      key: 'pair', title: 'Normal va shubhali', intro: "Juftlik A va B ko'zga bir xil. Bittasida yuk bor.", instructions: ["Tahlil panelida ikkala rasmning LSB tekisligini oching.", "Bo'laklar diagrammasidagi sakrashga qarang."], samples: 'pair', tools: ['analysis'],
      fields: [
        { id: 'file', kind: 'choice', label: 'Yuk qaysi rasmda?', options: ['juftlik-A.png', 'juftlik-B.png', 'Ikkalasida', 'Hech birida'] },
        { id: 'where', kind: 'choice', label: 'Rasmning qaysi qismida?', options: ['Pastki qismida', "O'rtasida", 'Yuqori qismida', 'Butun rasmda'] },
      ],
      expect: { file: 1, where: 2 },
      report: ["TAHLIL HISOBOTI. Fayl: juftlik-B.png. Kuzatuv: yuqori 30 qatorda LSB almashish ulushi taxminan 50%, undan keyin 0–1%.", "Solishtirish: juftlik-A.png ning shu qatorlarida ulush 0–1%. Rasm mazmuni bir xil.", "Xulosa: yuqori sohaga ketma-ket yozilgan yuk ehtimoli yuqori. Mazmuni noma'lum."],
    },
    {
      key: 'noise', title: 'Shovqin tuzog\'i', intro: "juftlik-C.png ning butun LSB tekisligi tasodifiy ko'rinadi. Bu yukmi?", instructions: ["Uning bo'laklar diagrammasini B rasmniki bilan solishtiring.", 'Metadatasini ham ko\'ring.'], samples: 'pair', tools: ['analysis', 'inspector'],
      fields: [{ id: 'a', kind: 'choice', label: "Eng asosli xulosa", options: ["Yuk butun rasmga yozilgani isbotlandi", "Shovqin hamma bo'lakda bir xil va kameraga xos; LSB tekisligining o'zi bu yerda hal qiluvchi emas", "Rasm buzilgan", "LSB tekisligi qora bo'lmasa, rasm har doim stego"] }],
      expect: { a: 1 },
      report: ["TAHLIL HISOBOTI. Fayl: juftlik-C.png. Kuzatuv: barcha bo'laklarda almashish ulushi 48–51%, keskin chegara yo'q.", "Muqobil izoh: kamera sensori shovqini; EXIF ham kamera suratiga mos.", "Xulosa: bu usul bilan yuk borligi ham, yo'qligi ham isbotlanmaydi. Ishonch darajasi — past."],
    },
    {
      key: 'indicators', title: 'Belgi va uning begunoh izohi', intro: 'Har bir belgining oddiy, zararsiz sababi ham bor.', instructions: ['Har bir belgini mumkin bo\'lgan begunoh izoh bilan moslang.'], tools: [],
      fields: [{ id: 'm', kind: 'match', label: 'Belgi → begunoh izoh', left: ["PNG fayl kutilganidan 10 barobar katta", "LSB tekisligi hamma joyda tasodifiy", "Kengaytma .jpg, imzo PNG", "EXIF sanasi kelajakda"], right: ["Qurilma soati noto'g'ri sozlangan", "Fayl qo'lda qayta nomlangan", 'Siqish yoqilmagan holda saqlangan', 'Kamera sensori shovqini'] }],
      expect: { m: [2, 3, 1, 0] },
      report: ["TAHLIL HISOBOTI. To'rtta belgining har birida kamida bitta begunoh izoh topildi.", "Shuning uchun ekspert mustaqil belgilarni yig'adi: metadata, tuzilma, statistika va ajratilgan xabar bir-birini tasdiqlashi kerak."],
    },
    {
      key: 'proof', title: 'Nega bitta belgi isbot emas?', intro: "Eng kuchli asoslarni tanlang.", instructions: ["To'g'ri bo'lgan BARCHA sabablarni belgilang."], tools: [],
      fields: [{ id: 's', kind: 'multi', label: 'Sabablar', options: ["Bir xil belgini turli sabablar keltirib chiqarishi mumkin", "Metadatani istalgan odam o'zgartirishi mumkin", "Steganografiyani umuman aniqlab bo'lmaydi", "Detektorlar noto'g'ri musbat natija beradi", "Bitta belgi har doim yetarli"] }],
      expect: { s: [0, 1, 3] },
      report: ["TAHLIL HISOBOTI. Belgi ehtimolni oshiradi, isbot esa mustaqil belgilar mos kelganda paydo bo'ladi.", "Eng kuchli dalil — takrorlanadigan usul bilan ajratib olingan mazmunning o'zi."],
    },
  ],
  forensics: [
    {
      key: 'custody', title: 'Dalilni qayd eting', intro: "Tekshiruvdan oldin dalil fayllarining xeshi yoziladi.", instructions: ["Ish fayllaridan ofis-tabriknoma.png ni inspektorda oching.", "SHA-256 xeshning birinchi 8 belgisini yozing."], samples: 'case', tools: ['inspector'],
      fields: [
        { id: 'hash', kind: 'text', label: 'SHA-256 (birinchi 8 belgi)', maxLength: 8 },
        { id: 'why', kind: 'choice', label: 'Xesh nima uchun yoziladi?', options: ["Faylni shifrlash uchun", "Fayl keyin o'zgarmaganini isbotlash uchun", "Yashirin xabarni topish uchun", "Hajmini kamaytirish uchun"] },
      ],
      expect: { hash: (v, u) => v.trim().toLowerCase() === sha8('c-1', u), why: 1 },
      report: ["Xesh qayd etildi. Bitta bit o'zgarsa ham SHA-256 butunlay boshqacha bo'ladi.", "Endi tergov davomida istalgan vaqtda dalil butunligini qayta tekshirish mumkin."],
    },
    {
      key: 'order', title: 'Tekshiruv tartibi', intro: "To'g'ri tartib dalilni saqlaydi va natijani takrorlanadigan qiladi.", instructions: ['Har bir qadamga tartib raqamini tanlang.'], tools: [],
      fields: [{ id: 'm', kind: 'match', label: 'Qadam → tartib', left: ["Xabarni ajratib olish", "Xesh olish va nusxa yaratish", "Hisobot yozish", "Metadata va tuzilmani ko'rish", 'LSB tekisligini tahlil qilish'], right: ['1-qadam', '2-qadam', '3-qadam', '4-qadam', '5-qadam'] }],
      expect: { m: [3, 0, 4, 1, 2] },
      report: ["Tartib: xesh va nusxa → metadata → LSB tahlili → ajratish → hisobot.", "Endi «Topshiriqlar» bo'limidagi SecureTech ekspertizasini bajarishga tayyorsiz."],
    },
  ],
};
function sha8(id: string, userId: string) {
  return crypto.createHash('sha256').update(buildSample(id, userId)!.file).digest('hex').slice(0, 8);
}

// ---------------------------------------------------------------------------
// 8 ta topshiriq
// ---------------------------------------------------------------------------
interface ExMeta {
  slug: string;
  moduleKey: string;
  title: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  timeLimitMin: number;
  description: string;
  objective: string;
  /** Talabaga ko'rinadigan baholash mezoni. */
  criteria: string;
  hints: [string, string, string];
  remediation: string;
}
// Javob variantlari yo'q: umumiy /answer endpointi bu topshiriqlarni qabul qilmaydi, tekshiruv CHALLENGES orqali.
const ex = (m: ExMeta, explanation: string): ExMeta & CourseExercise => ({ ...m, prompt: m.objective, options: [], correct: -1, explanation });

export const EXERCISES = [
  ex({
    slug: 'stego-concepts', moduleKey: 'intro', title: 'Atamalar detektivi', difficulty: 'EASY', timeLimitMin: 10,
    description: "Steganografiya asoslarini amaliy vaziyatlarda qo'llang: tashuvchi, yuk va himoya turini ajrating.",
    objective: 'Asosiy tushunchalarni vaziyatlarga qo\'llash', criteria: "Uchala bo'lim ham to'liq to'g'ri bo'lishi kerak.",
    hints: ["Avval savol bering: kuzatuvchi maxfiy narsa borligini sezadimi?", "Asl fayl — tashuvchi, ichiga qo'yilgan narsa — yuk, natija — stego fayl.", "Shifrlash mazmunni, steganografiya mavjudlikni, xesh esa butunlikni himoya qiladi."],
    remediation: "Himoya rejasida ikkala xavfni ham hisobga oling: o'qib bo'lmaydigan trafik va oddiy ko'rinadigan fayllar.",
  }, "Vaziyatdagi asl surat — tashuvchi, jadval — yuk, yuborilgan surat — stego fayl. Uch vosita uch xil savolga javob beradi: shifrlash — kim o'qiy oladi, steganografiya — kim biladi, xesh — o'zgarganmi."),
  ex({
    slug: 'stego-metadata', moduleKey: 'metadata', title: 'Sayohat albomidagi iz', difficulty: 'EASY', timeLimitMin: 12,
    description: "Bitta kamerada, bir kunda olingan to'rtta surat. Bittasi boshqa dastur orqali o'tgan.",
    objective: 'Metadata orqali ajralib turgan faylni va maydonni topish', criteria: "Fayl, dastur nomi va qo'shimcha maydon to'g'ri ko'rsatilishi kerak.",
    hints: ["To'rtta faylning bir xil maydonlarini yonma-yon qo'ying.", "Make va Model hammasida bir xil. Software maydoniga qarang.", "Matnli bo'laklarni (tEXt) ham o'qing: bitta izoh inson uchun emas, dastur uchun yozilganga o'xshaydi."],
    remediation: "Chiquvchi rasmlardan metadatani tozalang va kutilmagan Software qiymatlarini jurnalga yozing.",
  }, "sayohat-03.png ning Software maydoni kamera dasturidan farq qiladi, Comment maydonida esa parametrlarga o'xshash yozuv bor. Bu fayl qo'shimcha LSB tahliliga yuboriladi."),
  ex({
    slug: 'stego-file-structure', moduleKey: 'metadata', title: 'Niqoblangan ilova', difficulty: 'EASY', timeLimitMin: 12,
    description: "Pochtadagi to'rtta ilovadan bittasi nomi bilan mazmuni mos emas va oxirida ortiqcha baytlar bor.",
    objective: "Fayl imzosi va tuzilmasini tekshirib, g'ayrioddiy faylni aniqlash", criteria: "Fayl, haqiqiy format va ortiqcha baytlar soni to'g'ri bo'lishi kerak. Baytlar soni har bir talabada boshqacha.",
    hints: ['Kengaytma MIME turi bilan haqiqiy MIME turini solishtiring.', "Eng katta fayl har doim ham shubhali emas: siqilmagan bo'lishi mumkin.", "Inspektordagi «IEND dan keyingi baytlar» qatorini o'qing."],
    remediation: "Fayl qabul qilishda imzoni tekshiring, rasmni qayta kodlang: bu ortiqcha baytlarni ham olib tashlaydi.",
  }, "ilova-2.jpg aslida PNG va rasm tugagandan keyin qo'shimcha baytlarga ega. Katta ilova-3.png esa shunchaki siqilmagan. Bu usul LSB emas, fayl oxiriga qo'shish."),
  ex({
    slug: 'stego-lsb-bits', moduleKey: 'lsb', title: "Bitlardan so'zga", difficulty: 'MEDIUM', timeLimitMin: 15,
    description: "Sakkizta pikselning RGB qiymatlari berilgan. LSB'larida uchta lotin harfi yozilgan.",
    objective: "Piksel qiymatlaridan LSB'larni qo'lda ajratib, matnni tiklash", criteria: "Uchta harf to'g'ri tartibda bo'lishi kerak. Harflar har bir talabada boshqacha.",
    hints: ["Juft son → 0, toq son → 1. Tartib: R, G, B, keyin navbatdagi piksel.", '24 bitni 8 tadan uchta guruhga ajrating.', "Katta lotin harflari ASCII'da 65 (A) dan 90 (Z) gacha: har bir guruh 010 bilan boshlanadi."],
    remediation: "LSB kanalini yopish uchun rasmlarni shlyuzda yo'qotishli formatga qayta kodlang.",
  }, "24 ta kanalning LSB'si uchta baytni beradi, har bir bayt — bitta ASCII harf. Ajratgich dasturlar aynan shu ishni avtomatik bajaradi."),
  ex({
    slug: 'stego-encode-extract', moduleKey: 'hide-extract', title: 'Yashir va top', difficulty: 'MEDIUM', timeLimitMin: 15,
    description: "Ikki qismli topshiriq: xat ilovasidan kodni ajrating va berilgan iborani o'zingiz yashiring.",
    objective: 'LSB kodlash va ajratishni amalda bajarish', criteria: "Ilovadagi kod to'g'ri bo'lishi va biriktirilgan rasmdan server aynan berilgan iborani o'qiy olishi kerak.",
    hints: ["Simulyatorning «Ajratib olish» qismida manba sifatida xat-ilovasi.png ni tanlang.", "Iborani aynan ko'rsatilgandek yozing: bo'shliq va raqamlar muhim.", "Yashirgandan keyin «Yaratilgan rasmni biriktirish» tugmasini bosing."],
    remediation: "Natijani mustaqil dekoder bilan tasdiqlash — ekspertizada ham majburiy qadam.",
  }, "Server sizning rasmingizni alohida dekod qildi va iborani tikladi. Bu takrorlanuvchanlikning amaliy misoli: natijani boshqa vosita ham tasdiqlaydi."),
  ex({
    slug: 'stego-detect', moduleKey: 'detection', title: 'Oltita rasm, ikkita sir', difficulty: 'MEDIUM', timeLimitMin: 20,
    description: "Oltita namunadan ikkitasida noma'lum formatdagi yuk bor. Ajratgich bu yerda yordam bermaydi.",
    objective: "Statistik va vizual tahlil bilan shubhali rasmlarni aniqlash", criteria: "Ikkala fayl ham topilishi, asosiy belgi va chalg'ituvchi namuna to'g'ri izohlanishi kerak.",
    hints: ["Har bir rasmning LSB tekisligini oching va bo'laklar diagrammasiga qarang.", "Hamma joyda bir xil shovqin — kamera belgisi. Keskin chegara — yuk belgisi.", "Yuk har doim ham tepadan boshlanmaydi. O'rtadagi bo'laklarga ham qarang."],
    remediation: "Shubhali fayllarni karantinga oling, qaror uchun ikkinchi mustaqil belgini talab qiling.",
  }, "namuna-2 va namuna-5 da silliq rasm ichida keskin chegarali tasodifiy soha bor. namuna-3 kamera shovqini, namuna-4 esa siqilmagan fayl — ikkalasi ham chalg'ituvchi."),
  ex({
    slug: INVESTIGATION_SLUG, moduleKey: 'forensics', title: "SecureTech ishi: to'liq ekspertiza", difficulty: 'HARD', timeLimitMin: 35,
    description: "To'rtta ushlab qolingan rasmni metadata, tuzilma, LSB va ajratgich bilan tekshiring. Kompaniya va ma'lumotlar uydirma.",
    objective: "Barcha vositalarni birlashtirib, yashirin xabarli faylni isbotlash", criteria: "Beshta bo'limning hammasi to'g'ri bo'lishi kerak. Uchrashuv kodi har bir talabada boshqacha.",
    hints: ["Avval to'rtta faylning Software va DateTime maydonlarini yozib chiqing.", "LSB tekisligida faqat bir qismi shovqinli bo'lgan faylni qidiring.", "Simulyatorning ajratgichiga shubhali ish faylini bering va xabarni oxirigacha o'qing."],
    remediation: "Chiquvchi pochtada CDR, DLP qoidalari va ruxsat etilgan dasturlar ro'yxatini joriy qiling.",
  }, "Uchta mustaqil belgi bitta faylga ishora qiladi: kutilmagan dastur, LSB'dagi chegarali shovqin va ajratilgan xabar. Qolgan fayllardagi g'ayrioddiylikning begunoh izohi bor."),
  ex({
    slug: REPORT_SLUG, moduleKey: 'forensics', title: 'Yakuniy ekspertiza hisoboti', difficulty: 'HARD', timeLimitMin: 40,
    description: "SecureTech rahbariyati uchun dalilga asoslangan hisobot yozing. Hisobot avtomatik baholanadi va mentorga yuboriladi.",
    objective: "Fakt, dalil va xulosani ajratib, himoya choralari bilan hisobot tayyorlash", criteria: "Kamida 70/100 ball; tahlil qilingan fayl va ajratilgan xabar to'g'ri bo'lishi shart.",
    hints: ["Kuzatuvlarda aniq qiymat yozing: dastur nomi, vaqt, qaysi qatorlar.", "Dalillar ro'yxatidan faqat xulosani qo'llaydiganlarini tanlang, begunoh izohi borlarini emas.", "Xulosada ishonch darajasini yozing va shaxsni faqat metadata asosida ayblamang."],
    remediation: "Yaxshi hisobot takrorlanadigan qadamlar, dalil va amaliy choralarni o'z ichiga oladi.",
  }, "Kuchli hisobot faktni xulosadan ajratadi, chalg'ituvchi belgilarni asos bilan rad etadi va amaliy himoya choralarini taklif qiladi."),
];

export const CHALLENGES: Record<string, Activity> = {
  'stego-concepts': {
    key: 'stego-concepts', title: 'Atamalar detektivi',
    intro: "Vaziyat (uydirma): dizayner bog' suratini oldi, uning piksellariga navbatchilik jadvalini yozdi va natijani hamkasbiga yubordi.",
    instructions: ["Vaziyatdagi narsalarni atamalar bilan moslang.", 'Himoya vositalarini savollar bilan moslang.', "Steganografiyaning kuchsiz tomonini tanlang."], tools: [],
    fields: [
      { id: 'roles', kind: 'match', label: 'Vaziyat → atama', left: ["Asl bog' surati", 'Navbatchilik jadvali', 'Hamkasbga yuborilgan surat'], right: ['Yuk', 'Stego fayl', 'Tashuvchi', 'Kalit'] },
      { id: 'goals', kind: 'match', label: 'Vosita → qaysi savolga javob beradi', left: ['Shifrlash', 'Steganografiya', 'Xesh'], right: ["Fayl o'zgarganmi?", "Kim o'qiy oladi?", "Xabar borligini kim biladi?"] },
      { id: 'weak', kind: 'choice', label: "Shifrlanmagan LSB xabarning asosiy kuchsiz tomoni", options: ["Rasm hajmi har doim ikki barobar oshadi", "Usul fosh bo'lsa, xabarni istalgan odam o'qiydi", "Faqat kulrang rasmda ishlaydi", "Xabar internetda avtomatik e'lon qilinadi"] },
    ],
    expect: { roles: [2, 0, 1], goals: [1, 2, 0], weak: 1 }, report: [],
  },
  'stego-metadata': {
    key: 'stego-metadata', title: 'Sayohat albomidagi iz', intro: "To'rtta suratning metadatasini solishtiring.", instructions: ['Har bir faylni inspektorda oching.', "Qolganlaridan ajralib turgan faylni toping.", "Dastur nomini aynan metadatadagidek yozing."], samples: 'meta', tools: ['inspector', 'compare'],
    fields: [
      { id: 'file', kind: 'choice', label: 'Ajralib turgan fayl', options: sampleNames('meta') },
      { id: 'soft', kind: 'text', label: 'Shu faylning Software qiymati', maxLength: 40 },
      { id: 'extra', kind: 'choice', label: 'Yana qaysi maydon dastur parametrlariga o\'xshaydi?', options: ['Make', 'Model', 'Comment', 'Artist'] },
    ],
    expect: { file: 2, soft: is('StegoDemo 0.3'), extra: 2 }, report: [],
  },
  'stego-file-structure': {
    key: 'stego-file-structure', title: 'Niqoblangan ilova', intro: "To'rtta ilovaning tuzilmasini tekshiring.", instructions: ['Kengaytma, imzo va haqiqiy formatni solishtiring.', "IEND dan keyingi baytlar sonini yozing.", "Katta hajmli fayl haqidagi savolga javob bering."], samples: 'struct', tools: ['inspector', 'compare'],
    fields: [
      { id: 'file', kind: 'choice', label: 'Nomi mazmuniga mos kelmagan fayl', options: sampleNames('struct') },
      { id: 'real', kind: 'choice', label: 'Haqiqiy formati', options: ['BMP', 'GIF', 'JPEG', 'PNG'] },
      { id: 'tail', kind: 'text', label: 'IEND dan keyingi baytlar soni', maxLength: 5 },
      { id: 'big', kind: 'choice', label: 'ilova-3.png nega katta?', options: ["Ichida yashirin fayl bor", "Piksellar siqilmasdan saqlangan", "U aslida BMP", "O'lchami boshqalardan katta"] },
    ],
    expect: { file: 1, real: 3, tail: (v, u) => v.trim() === String(trailingCount(u)), big: 1 }, report: [],
  },
  'stego-lsb-bits': {
    key: 'stego-lsb-bits', title: "Bitlardan so'zga", intro: "Quyidagi sakkizta pikselda uchta katta lotin harfi yashirilgan.", instructions: ["Har bir kanal qiymatining LSB'sini yozing: R, G, B tartibida.", "24 bitni uchta baytga ajrating.", 'Baytlarni ASCII harflarga aylantiring.'], tools: [],
    fields: [
      { id: 'first', kind: 'text', label: 'Birinchi bayt (8 bit)', placeholder: '________', maxLength: 8 },
      { id: 'word', kind: 'text', label: 'Uchta harf', placeholder: '___', maxLength: 3 },
    ],
    expect: { first: (v, u) => v.trim() === bitsWord(u).charCodeAt(0).toString(2).padStart(8, '0'), word: is(bitsWord) }, report: [],
  },
  'stego-encode-extract': {
    key: 'stego-encode-extract', title: 'Yashir va top', intro: "xat-ilovasi.png ichida o'quv xabari bor. Sizga berilgan iborani esa o'zingiz yashirasiz.", instructions: ["Ajratgich bilan xat-ilovasi.png dagi kodni toping (QORA-####).", "Pastda berilgan iborani istalgan namuna rasmga yashiring.", 'Yaratilgan rasmni biriktiring.'], samples: 'extract', tools: ['simulator'],
    fields: [
      { id: 'code', kind: 'text', label: 'Topilgan kod', placeholder: 'QORA-####', maxLength: 12 },
      { id: 'img', kind: 'image', label: 'Ibora yashirilgan rasm' },
    ],
    expect: { code: is(extractCode), img: yesImage((m, u) => m === encodePhrase(u)) }, report: [],
  },
  'stego-detect': {
    key: 'stego-detect', title: 'Oltita rasm, ikkita sir', intro: "Yuk noma'lum formatda yozilgan, shuning uchun faqat tahlil yordam beradi.", instructions: ["Har bir namunaning LSB tekisligi va bo'laklar diagrammasini ko'ring.", "Yuk bor fayllarning BARCHASINI belgilang.", "Chalg'ituvchi namunalarni izohlang."], samples: 'detect', tools: ['analysis', 'inspector'],
    fields: [
      { id: 'files', kind: 'multi', label: 'Yuk bor fayllar', options: sampleNames('detect') },
      { id: 'sign', kind: 'choice', label: 'Qaysi belgi hal qiluvchi bo\'ldi?', options: ["Fayl hajmi eng katta", "Silliq rasmda keskin chegarali tasodifiy LSB sohasi", "EXIF maydonlari yo'qligi", 'Rasm ranglari yorqin'] },
      { id: 'traps', kind: 'match', label: "Chalg'ituvchi namuna → izoh", left: ['namuna-3.png', 'namuna-4.png'], right: ['Siqilmasdan saqlangan', 'Kamera shovqini', 'Kengaytmasi soxta', "Oxirida ortiqcha baytlar bor"] },
      { id: 'one', kind: 'choice', label: "Nega bitta belgi isbot emas?", options: ["Chunki belgilar har doim yolg'on", "Chunki bir belgining bir nechta, jumladan begunoh sababi bo'lishi mumkin", "Chunki LSB'ni o'lchab bo'lmaydi", 'Chunki qonun taqiqlaydi'] },
    ],
    expect: { files: [1, 4], sign: 1, traps: [1, 0], one: 1 }, report: [],
  },
  [INVESTIGATION_SLUG]: {
    key: INVESTIGATION_SLUG, title: "SecureTech ishi: to'liq ekspertiza", intro: "Pochta shlyuzi ushlab qolgan to'rtta rasm. Rolingiz — raqamli ekspert.", instructions: ["Har bir faylning metadatasi va tuzilmasini ko'ring.", "LSB tekisligi va bo'laklar statistikasini solishtiring.", "Shubhali fayldan ajratgich bilan xabarni oling.", "G'ayrioddiy, lekin toza fayllarni izohlang."], samples: 'case', tools: ['inspector', 'analysis', 'simulator'],
    fields: [
      { id: 'file', kind: 'choice', label: 'Yashirin xabar qaysi faylda?', options: sampleNames('case') },
      { id: 'soft', kind: 'text', label: 'Shu faylning Software qiymati', maxLength: 40 },
      { id: 'region', kind: 'choice', label: 'LSB shovqini rasmning qaysi qismida?', options: ['Yuqori qatorlarida', "O'rtasida", 'Pastki qatorlarida', 'Butun rasmda'] },
      { id: 'code', kind: 'text', label: 'Xabardagi uchrashuv kodi', placeholder: 'ST-####', maxLength: 12 },
      { id: 'clear', kind: 'match', label: "G'ayrioddiy, lekin toza fayl → izoh", left: ['jamoa-tadbiri.png', 'hisobot-grafigi.png'], right: ['Siqilmasdan saqlangan, shuning uchun katta', "Kamera shovqini butun LSB tekisligini tasodifiy qilgan", "Kengaytmasi soxta"] },
    ],
    expect: { file: 1, soft: is('PixHide Demo 2.1'), region: 0, code: is(caseCode), clear: [1, 0] }, report: [],
  },
};

// ---------------------------------------------------------------------------
// Yakuniy hisobot
// ---------------------------------------------------------------------------
export const REPORT_FORM = {
  files: sampleNames('case'),
  evidence: [
    "Software maydonida «PixHide Demo 2.1» dasturi ko'rsatilgan",
    "jamoa-tadbiri.png ning butun LSB tekisligi tasodifiy",
    "Fayl 23:47 da, ish vaqtidan tashqari o'zgartirilgan",
    "LSB tekisligining faqat yuqori qatorlari tasodifiy, chegarasi keskin",
    "hisobot-grafigi.png hajmi boshqalardan katta",
    "Ajratgich yordamida o'qiladigan xabar tiklandi",
    "ofis-tabriknoma.png «ChizmaPro» dasturida yaratilgan",
  ],
  verdicts: [
    "Dalil yetarli emas, tekshiruv to'xtatilsin",
    "Faylda yashirin xabar borligi bir nechta mustaqil dalil bilan tasdiqlandi; yuborgan shaxs jurnallar orqali aniqlanishi kerak",
    "Metadatadagi «xodim-07» aybdorligi isbotlandi",
    "To'rtta faylning hammasida yashirin xabar bor",
  ],
  measures: [
    "Chiquvchi rasmlarni shlyuzda qayta kodlash va metadatani tozalash (CDR)",
    "Barcha rasmlarni butunlay taqiqlash va jurnallarni o'chirish",
    "DLP qoidalari va ish vaqtidan tashqari ilovalar uchun ogohlantirish",
    "Ruxsat etilgan dasturlar ro'yxati (allowlisting)",
    "Xodimlarning shaxsiy qurilmalarini yashirincha kuzatish",
  ],
};
const REPORT_KEY = { file: 1, evidence: [0, 2, 3, 5], verdict: 1, measures: [0, 2, 3] };
export const REPORT_PASS = 70;

export interface ReportInput {
  file: number;
  observations: string;
  evidence: number[];
  message: string;
  verdict: number;
  conclusion: string;
  measures: number[];
  recommendations: string;
}
const TOPICS: [string, RegExp][] = [
  ['metadata', /metadata|exif|software|datetime|dastur|pixhide/i],
  ['LSB tahlili', /lsb|bit|shovqin|tekislik/i],
  ['ajratilgan xabar', /xabar|ajrat|kod/i],
  ['chalg\'ituvchi fayllar', /kamera|siqil|jamoa|grafi|toza/i],
];
const picks = (chosen: number[], right: number[], max: number) => {
  const set = new Set(chosen);
  const hit = right.filter((i) => set.has(i)).length;
  const wrong = [...set].filter((i) => !right.includes(i)).length;
  return Math.max(0, Math.round((max * (hit - wrong)) / right.length));
};

/** Takroriy belgilar bilan to'ldirilgan matnni hisobga olmaydi. */
const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}']{3,}/gu) ?? []).size;

export function scoreReport(r: ReportInput, userId: string) {
  const fileOk = r.file === REPORT_KEY.file;
  const messageOk = norm(r.message).includes(caseCode(userId));
  const topics = TOPICS.filter(([, re]) => re.test(r.observations)).length;
  const rubric = [
    { label: 'Tahlil qilingan fayl', max: 15, score: fileOk ? 15 : 0 },
    { label: 'Kuzatuvlar', max: 15, score: words(r.observations) < 10 ? 0 : Math.min(15, topics * 5) },
    { label: 'Dalillar', max: 20, score: picks(r.evidence, REPORT_KEY.evidence, 20) },
    { label: 'Ajratilgan xabar', max: 20, score: messageOk ? 20 : 0 },
    { label: 'Xulosa', max: 15, score: (r.verdict === REPORT_KEY.verdict ? 10 : 0) + (words(r.conclusion) >= 8 ? 5 : 0) },
    { label: 'Himoya choralari', max: 15, score: picks(r.measures, REPORT_KEY.measures, 10) + (words(r.recommendations) >= 8 ? 5 : 0) },
  ];
  const total = rubric.reduce((a, x) => a + x.score, 0);
  return { rubric, total, fileOk, messageOk, passed: total >= REPORT_PASS && fileOk && messageOk };
}
