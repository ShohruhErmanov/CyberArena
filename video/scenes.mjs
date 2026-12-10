// Video ssenariysi: har bir sahna — ovoz matni (say) va ekrandagi harakat (run).
// Ovoz matni ElevenLabs uchun ham shu yerdan olinadi (text.mjs), shuning uchun video va ovoz doim mos.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BASE, DIR, cardHtml, sleep } from './lib.mjs';

let cardNo = 0;
import { STUDENT, SAMPLE_FLAG } from './setup.mjs';

// Slaydlar faylga yoziladi va oddiy sahifa sifatida ochiladi (to'liq kadr o'lchami uchun).
const card = (opts) => async ({ page }) => {
  const dir = path.join(DIR, 'out', 'cards');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `card${++cardNo}.html`);
  fs.writeFileSync(file, cardHtml(opts));
  await page.goto(pathToFileURL(file).href, { waitUntil: 'networkidle' });
  await sleep(300);
};
const nav = (name) => async ({ page, u }) => {
  await u.click(page.getByRole('link', { name, exact: true }).first());
  await page.waitForLoadState('networkidle').catch(() => {});
  await sleep(600);
};
const glass = (page, text) => page.locator('main').getByText(text, { exact: true }).first().locator('xpath=ancestor::div[contains(@class,"glass")][1]');

export const SCENES = [
  {
    id: '01',
    title: 'Kirish',
    auth: false,
    beats: [
      {
        say: "Assalomu alaykum! Bu videoda CyberArena platformasidan boshidan oxirigacha qanday foydalanishni ko'rsatib beraman.",
        run: card({ kicker: "Talabalar uchun qo'llanma", title: "CyberArena'dan<br><span>to'liq foydalanish</span>", subtitle: "Ro'yxatdan o'tishdan jonli janggacha — hammasi bitta videoda" }),
      },
      {
        say: "CyberArena kiberxavfsizlikni amalda o'rganish platformasi. Bu yerda siz ataylab zaif qilingan veb-ilovalarni buzasiz, yashirin flaglarni topasiz, zaifliklar haqida hisobot yozasiz va guruhdoshlaringiz bilan jonli viktorinalarda bellashasiz.",
        run: async ({ page, u }) => {
          await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
          await sleep(1200);
          await u.point(page.locator('h1').first(), 1800);
        },
      },
      {
        say: "Har bir to'g'ri harakat uchun tajriba ballari, ya'ni XP olasiz. XP yig'ilgan sari darajangiz oshadi va yangi yutuqlar ochiladi.",
        run: async ({ page, u }) => {
          await u.point(page.getByText('Izolyatsiyalangan labolar').locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 1200);
          await u.point(page.getByText('Reytinglar', { exact: true }).locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 1200);
          await u.unring();
        },
      },
      {
        say: "Boshlashdan oldin eng muhim qoida: bu yerda o'rgangan usullarni faqat CyberArena laboratoriyalarida qo'llang. Boshqa saytlarga yoki tizimlarga ruxsatsiz hujum qilish qonunga zid. Platformaning o'ziga hujum qilish ham taqiqlanadi.",
        run: card({
          kicker: 'Muhim qoida',
          title: 'Faqat <span>ruxsat etilgan</span> labolarda',
          steps: ['Hujumlar faqat CyberArena laboratoriyalarida', "Boshqa sayt va tizimlarga hujum qilish — qonunga zid", 'Platformaning o\'ziga hujum qilish taqiqlanadi'],
        }),
      },
    ],
  },
  {
    id: '02',
    title: 'Platformaga ulanish',
    auth: false,
    beats: [
      {
        say: "Platformaga kirishning ikki yo'li bor. Agar sinfda bo'lsangiz va kompyuteringiz sinf tarmog'iga ulangan bo'lsa, brauzerda ekrandagi manzilni oching.",
        run: card({ kicker: '1-yo\'l: sinfda', title: 'Sinf tarmog\'idan <span>kirish</span>', big: 'http://192.168.100.88:8090', subtitle: "Kompyuteringiz sinfdagi Wi-Fi yoki kabel tarmog'iga ulangan bo'lishi kerak" }),
      },
      {
        say: "Agar uydan yoki boshqa joydan kirmoqchi bo'lsangiz, Tailscale degan bepul dastur kerak bo'ladi. Uni tailscale nuqta com saytidan yuklab olib o'rnating va Google akkauntingiz bilan kiring. Keyin mentoringiz yuborgan maxsus havolani oching va Accept tugmasini bosing. Dastur yoqilgan bo'lishi kerak, buni ekranning pastki o'ng burchagidagi belgisidan bilasiz.",
        run: card({
          kicker: '2-yo\'l: uydan',
          title: 'Tailscale <span>orqali</span>',
          steps: ["tailscale.com saytidan dasturni yuklab, o'rnating", 'Google yoki boshqa akkauntingiz bilan kiring', 'Mentor yuborgan havolani oching va «Accept» ni bosing', 'Tailscale yoqilganiga ishonch hosil qiling'],
        }),
      },
      {
        say: "Shundan so'ng brauzerda ekrandagi manzilni oching. Bu manzil faqat Tailscale yoqilgan bo'lsa ishlaydi.",
        run: card({ kicker: '2-yo\'l: uydan', title: 'Tailscale <span>manzili</span>', big: 'http://100.68.107.60:8090', note: 'Bu manzil faqat Tailscale yoqilgan bo\'lsa ochiladi' }),
      },
    ],
  },
  {
    id: '03',
    title: "Ro'yxatdan o'tish va kirish",
    auth: false,
    beats: [
      {
        say: "Birinchi marta kirayotgan bo'lsangiz, avval ro'yxatdan o'tishingiz kerak. Kirish sahifasining pastidagi Akkaunt yarating havolasini bosing.",
        run: async ({ page, u }) => {
          await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
          await sleep(800);
          await u.click(page.getByRole('link', { name: 'Akkaunt yarating' }));
          await sleep(600);
        },
      },
      {
        say: "Email manzilingizni kiriting. Uni to'g'ri yozing, chunki keyinchalik shu email bilan ham tizimga kirishingiz mumkin.",
        run: async ({ page, u }) => u.type(page.locator('input[type=email]'), STUDENT.email),
      },
      {
        say: "Keyin foydalanuvchi nomini tanlang. U uchdan yigirma to'rttagacha harf, raqam yoki pastki chiziqdan iborat bo'lishi mumkin. Bu nom reytingda hammaga ko'rinadi, shuning uchun munosib nom tanlang.",
        run: async ({ page, u }) => u.type(page.locator('input[pattern]'), STUDENT.username, 90),
      },
      {
        say: "Endi kamida sakkiz belgili parol o'ylab toping. Harflar, raqamlar va belgilarni aralashtirsangiz yaxshiroq. Parolingizni hech kimga aytmang.",
        run: async ({ page, u }) => u.type(page.locator('input[type=password]'), STUDENT.password, 110),
      },
      {
        say: "Akkaunt yaratish tugmasini bosing. Tayyor! Siz avtomatik ravishda tizimga kirdingiz.",
        run: async ({ page, u }) => {
          await u.click(page.getByRole('button', { name: 'Akkaunt yaratish' }));
          await page.waitForURL(/dashboard/);
          await sleep(1500);
        },
      },
      {
        say: "Ishingiz tugagach, yuqori o'ng burchakdagi chiqish tugmasi orqali tizimdan chiqasiz. Keyingi safar esa foydalanuvchi nomingiz yoki emailingizni va parolingizni yozib, Kirish tugmasini bosasiz.",
        run: async ({ page, u }) => {
          await u.click(page.getByTitle('Chiqish'));
          await page.waitForURL(/login/);
          await sleep(500);
          await u.type(page.locator('input[autocomplete=username]'), STUDENT.username, 70);
          await u.type(page.locator('input[type=password]'), STUDENT.password, 70);
          await u.click(page.getByRole('button', { name: 'Kirish', exact: true }));
          await page.waitForURL(/dashboard/);
          await sleep(1200);
        },
      },
    ],
  },
  {
    id: '04',
    title: 'Bosh sahifa',
    auth: true,
    start: '/dashboard',
    beats: [
      {
        say: "Bu bosh sahifa. Yuqorida darajangiz va keyingi darajagacha qancha XP qolgani ko'rsatilgan. Darajalar Skript havaskoridan boshlanib, eng yuqori daraja Kiber afsonagacha boradi.",
        run: async ({ page, u }) => u.point(page.locator('main').getByText(/-daraja ·/).first().locator('xpath=ancestor::div[contains(@class,"max-w-lg")][1]'), 1500),
      },
      {
        say: "Platformada ikki xil ball bor. XP topshiriq yechganingiz, jonli janglar va sifatli hisobotlar uchun beriladi va darajangizni oshiradi. Bounty ballari esa faqat mentor tasdiqlagan zaiflik hisobotlari uchun beriladi. Ular bir-biridan alohida hisoblanadi.",
        run: async ({ page, u }) => {
          await u.point(glass(page, 'Jami XP'), 2500);
          await u.point(glass(page, 'Bounty ballari'), 2500);
        },
      },
      {
        say: "Yonida umumiy reytingdagi o'rningiz va nechta topshiriq yechganingiz ko'rinadi.",
        run: async ({ page, u }) => {
          await u.point(glass(page, "Umumiy o'rin"), 1500);
          await u.point(glass(page, 'Topshiriqlar'), 1500);
          await u.unring();
        },
      },
      {
        say: "Pastroqda so'nggi ikki haftalik XP grafigi, oxirgi faolligingiz, har bir lab bo'yicha natijalaringiz va qo'lga kiritgan yutuqlaringiz bor.",
        run: async ({ u }) => {
          await u.scroll(450);
          await sleep(1500);
          await u.scroll(1100);
          await sleep(1200);
          await u.scroll(0);
        },
      },
      {
        say: "Chap tomondagi menyu orqali barcha bo'limlarga o'tasiz: laboratoriyalar, topshiriqlar, bug bounty, jonli jang, reyting, yutuqlar va profil. Yuqoridagi qo'ng'iroqcha belgisida esa bildirishnomalar chiqadi.",
        run: async ({ page, u }) => {
          await u.point(page.locator('aside nav').first(), 2500);
          await u.click(page.getByLabel('Bildirishnomalar'));
          await sleep(1800);
          await page.keyboard.press('Escape');
          await u.click(page.getByLabel('Bildirishnomalar'), { ring: false });
        },
      },
    ],
  },
  {
    id: '05',
    title: 'Laboratoriyalar',
    auth: true,
    start: '/dashboard',
    beats: [
      { say: 'Endi platformaning eng asosiy qismi, laboratoriyalarga o\'tamiz.', run: nav('Laboratoriyalar') },
      {
        say: "Bu yerda oltita lab bor. VulnShop onlayn do'kon, VulnAPI dasturlar interfeysi, VulnBlog blog tizimi, VulnAuth kirish tizimi, VulnFiles fayl almashish xizmati va VulnBank onlayn bank. Har birida bir nechta zaiflik yashiringan.",
        run: async ({ page, u }) => {
          for (const n of ['VulnShop', 'VulnAPI', 'VulnBlog']) await u.point(page.getByRole('heading', { name: n }).locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 900);
          await u.scroll(500);
          for (const n of ['VulnAuth', 'VulnFiles', 'VulnBank']) await u.point(page.getByRole('heading', { name: n }).locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 900);
          await u.unring();
          await u.scroll(0);
        },
      },
      {
        say: "Har bir kartochkada labning qiyinligi, undagi zaiflik turlari, nechta flag yig'ganingiz va jami qancha XP olish mumkinligi ko'rsatilgan.",
        run: async ({ page, u }) => {
          const c = page.getByRole('heading', { name: 'VulnShop' }).locator('xpath=ancestor::div[contains(@class,"glass")][1]');
          await u.point(c.getByText(/ta flag/), 1500);
          await u.point(c.locator('span.rounded-full').first(), 1200);
          await u.unring();
        },
      },
      { say: 'Keling, VulnShop labini ochamiz.', run: async ({ page, u }) => { await u.click(page.getByRole('heading', { name: 'VulnShop' })); await page.waitForLoadState('networkidle'); await sleep(800); } },
      {
        say: 'Lab sahifasining yuqorisida lab haqida qisqa ma\'lumot va undagi zaiflik turlari yozilgan.',
        run: async ({ page, u }) => { await u.point(page.locator('h1', { hasText: 'VulnShop' }).locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 2000); await u.unring(); },
      },
      {
        say: "O'ng tomondagi panelni albatta o'qing. O'rganish bo'limida labning o'quv maqsadi bor. Kod bo'limida zaif kod namunasi va uning xavfsiz varianti ko'rsatilgan. Tuzatish bo'limida esa bunday zaifliklarni qanday bartaraf etish tushuntirilgan.",
        run: async ({ page, u }) => {
          await u.scroll(380);
          await u.click(page.getByRole('button', { name: "O'rganish" }));
          await sleep(1500);
          await u.click(page.getByRole('button', { name: 'Kod', exact: true }));
          await sleep(2600);
          await u.click(page.getByRole('button', { name: 'Tuzatish', exact: true }));
          await sleep(1800);
          await u.scroll(0);
        },
      },
      {
        say: 'Endi Labni boshlash tugmasini bosamiz. Lab yangi oynada ochiladi.',
        run: async ({ page, u, ctx, shared }) => {
          const [pop] = await Promise.all([ctx.waitForEvent('page'), u.click(page.getByRole('button', { name: 'Labni boshlash' }))]);
          await pop.waitForURL(/\/s\/[a-z0-9]+\/$/, { timeout: 30000 });
          shared.labUrl = pop.url();
          await pop.close();
          await page.goto(shared.labUrl, { waitUntil: 'networkidle' });
          await sleep(800);
        },
      },
      {
        say: "Bu sizning shaxsiy lab muhitingiz. U faqat sizga tegishli, boshqa talabalar unga kira olmaydi va siz ham ularnikiga kira olmaysiz. Lab internetdan to'liq uzilgan, shuning uchun bemalol sinab ko'rishingiz mumkin.",
        run: async ({ page, u }) => { await u.point(page.locator('.grid').first(), 2500); await u.unring(); },
      },
      {
        say: "Avval labni oddiy foydalanuvchi kabi ko'zdan kechiring: qidiruvni, mahsulot sahifalarini va buyurtmalarni ko'ring. Keyin hujumchi kabi o'ylang: kiritilgan ma'lumot qayerda noto'g'ri ishlanishi mumkin?",
        run: async ({ page, u }) => {
          await u.type(page.locator('input[name=q]'), 'Xaker', 110);
          await u.click(page.getByRole('button', { name: 'Qidirish' }));
          await sleep(1200);
          await u.click(page.getByRole('link', { name: 'Xaker xudisi' }));
          await sleep(1800);
          await u.click(page.getByRole('link', { name: 'Buyurtmalarim' }));
          await sleep(1500);
        },
      },
      {
        say: "Platformadagi lab sahifasiga qaytsak, bu yerda faol lab va qolgan vaqt taymeri ko'rinadi. Odatda bir soat beriladi, vaqt tugaganda lab avtomatik o'chadi.",
        run: async ({ page, u }) => {
          await page.goto(`${BASE}/labs/vulnshop`, { waitUntil: 'networkidle' });
          await sleep(900);
          await u.point(page.getByText('Qolgan vaqt').locator('xpath=..'), 2200);
        },
      },
      {
        say: "Lab oynasini yopib qo'ysangiz, Labni ochish tugmasi bilan qaytasiz. Agar labda biror narsani buzib qo'ysangiz, Qayta tiklash uni boshlang'ich holatiga qaytaradi. Ishingiz tugagach, To'xtatish tugmasini bosing. Bir vaqtda faqat bitta lab ishlaydi.",
        run: async ({ page, u }) => {
          await u.point(page.getByRole('button', { name: 'Labni ochish' }), 2200);
          await u.point(page.getByRole('button', { name: 'Qayta tiklash' }), 2200);
          await u.point(page.getByRole('button', { name: "To'xtatish" }), 2000);
          await u.unring();
        },
      },
      {
        say: "Pastda shu labning topshiriqlari. Har birida nomi, qiyinligi, zaiflik turi, tavsiya etilgan vaqt va beriladigan XP ko'rsatilgan. Boshlang'ich topshiriq uchun yuz, oson uchun bir yuz ellik, o'rta uchun uch yuz, qiyin uchun besh yuz XP beriladi. Ekspert va elita darajadagi topshiriqlar bundan ham ko'p ball beradi.",
        run: async ({ page, u }) => {
          await u.scroll(520);
          const first = page.getByText('Sharhlar devori').locator('xpath=ancestor::div[contains(@class,"glass")][1]');
          await u.point(first, 2500);
          await u.point(first.getByText('100 XP'), 2000);
          await u.unring();
        },
      },
      {
        say: "Qiynalsangiz, maslahatni ochishingiz mumkin. Maslahatlar javobni to'g'ridan-to'g'ri aytmaydi, faqat qayerga e'tibor berish kerakligini ko'rsatadi. Avval o'zingiz urinib ko'ring.",
        run: async ({ page, u }) => {
          await u.click(page.getByText(/maslahatni ko'rsatish/).first());
          await sleep(1800);
        },
      },
      {
        say: "Zaiflikni topganingizda lab sizga flag beradi. Flag doim katta C va A harflari bilan boshlanadi va figurali qavs ichida yoziladi. Uni shu maydonga kiritib, Yuborish tugmasini bosasiz.",
        run: async ({ page, u }) => {
          await u.point(page.getByPlaceholder('CA{...}').first(), 2500);
          await u.point(page.getByRole('button', { name: 'Yuborish' }).first(), 1500);
          await u.unring();
        },
      },
      {
        say: 'Hozircha labni to\'xtatib turamiz.',
        run: async ({ page, u }) => {
          await u.scroll(0);
          await u.click(page.getByRole('button', { name: "To'xtatish" }));
          await sleep(1200);
        },
      },
    ],
  },
  {
    id: '06',
    title: 'Topshiriqlar va flag yuborish',
    auth: true,
    start: '/dashboard',
    beats: [
      { say: 'Topshiriqlar bo\'limida barcha labolardagi topshiriqlar bir joyda jamlangan.', run: nav('Topshiriqlar') },
      {
        say: "Yuqoridagi filtrlar yordamida topshiriqlarni nomi, toifasi, qiyinligi yoki yechilgan-yechilmaganiga qarab saralashingiz mumkin.",
        run: async ({ page, u }) => {
          const selects = page.locator('main select');
          await u.select(selects.nth(1), 'BEGINNER');
          await sleep(1500);
          await u.select(selects.nth(1), '');
        },
      },
      {
        say: 'Flag yuborishni ko\'rsatish uchun mentor maxsus namuna topshiriq tayyorlagan. Uni topib ochamiz.',
        run: async ({ page, u }) => {
          await u.type(page.getByPlaceholder('Qidirish…'), 'namuna', 100);
          await sleep(700);
          await u.click(page.getByRole('heading', { name: 'Video uchun namuna topshiriq' }));
          await page.waitForLoadState('networkidle');
          await sleep(800);
        },
      },
      {
        say: 'Topshiriq sahifasida to\'liq tavsif, o\'quv maqsadi va maslahatlar bor.',
        run: async ({ page, u }) => { await u.point(page.locator('h1').first().locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 2200); await u.unring(); },
      },
      {
        say: "Avval ataylab noto'g'ri flag yuborib ko'raylik. Ko'rib turganingizdek, flag noto'g'ri degan xabar chiqdi. Urinishlar soni hisoblanadi, lekin XP kamaymaydi.",
        run: async ({ page, u }) => {
          await u.type(page.getByPlaceholder('CA{...}'), 'CA{xato_flag}', 80);
          await u.click(page.getByRole('button', { name: 'Yuborish' }));
          await sleep(2500);
        },
      },
      {
        say: "Endi to'g'ri flagni yuboramiz. Ajoyib! Flag qabul qilindi va XP berildi. Bu topshiriqni birinchi bo'lib yechganim uchun Birinchi qon yutug'i ham ochildi.",
        run: async ({ page, u }) => {
          const f = page.getByPlaceholder('CA{...}');
          await f.fill('');
          await u.type(f, SAMPLE_FLAG, 80);
          await u.click(page.getByRole('button', { name: 'Yuborish' }));
          await sleep(4500);
        },
      },
      {
        say: "Yuqoridagi XP ko'rsatkichi darhol yangilandi. Yana bir muhim narsa: labolardagi flaglar har bir talaba uchun o'ziga xos. Do'stingizning flagini yuborsangiz, u siz uchun ishlamaydi. Shuning uchun flag almashishdan foyda yo'q, faqat o'zingiz yeching.",
        run: async ({ page, u }) => {
          const overlay = page.getByText('Davom etish uchun istalgan joyni bosing');
          for (let i = 0; i < 3 && (await overlay.isVisible().catch(() => false)); i++) {
            await u.click(overlay, { ring: false });
            await sleep(900);
          }
          await u.point(page.locator('header').getByText(/XP$/).first(), 2500);
          await u.unring();
        },
      },
    ],
  },
  {
    id: '07',
    title: 'Bug Bounty hisoboti',
    auth: true,
    start: '/dashboard',
    beats: [
      {
        say: "Labda flagdan tashqari boshqa zaiflik topsangiz, bu haqda Bug Bounty bo'limida hisobot yozasiz. Hisobotni mentor tekshiradi va tasdiqlasa, Bounty ballari olasiz.",
        run: nav('Bug Bounty'),
      },
      {
        say: 'Avval zaiflik nomini qisqa va aniq yozing.',
        run: async ({ page, u }) => u.type(page.getByPlaceholder(/masalan: Mahsulot/), 'Namuna hisobot: video uchun ko\'rsatma', 45),
      },
      {
        say: 'Keyin zaiflik topilgan labni va zaiflik toifasini tanlang.',
        run: async ({ page, u }) => {
          const s = page.locator('main form select');
          await u.select(s.nth(0), { label: 'VulnShop' });
          await u.select(s.nth(1), 'Boshqa');
        },
      },
      {
        say: "Xavf darajasini tanlang. Kritik zaiflik uchun ming, yuqori uchun yetti yuz, o'rta uchun to'rt yuz, past uchun ikki yuz va ma'lumot darajasi uchun ellik Bounty ball beriladi. Halol baholang, mentor darajani o'zgartirishi mumkin.",
        run: async ({ page, u }) => {
          await u.point(page.getByRole('button', { name: /Kritik/ }), 1800);
          await u.point(page.getByRole('button', { name: /Yuqori/ }), 1300);
          await u.click(page.getByRole('button', { name: /Ma'lumot/ }));
        },
      },
      {
        say: 'Texnik tushuntirishda muammoning asosiy sababini yozing. Yaxshi tushuntirish uchun qo\'shimcha ellik XP beriladi.',
        run: async ({ page, u }) => u.type(page.getByPlaceholder(/Asosiy sabab nima/), "Bu faqat video uchun namuna. Haqiqiy hisobotda muammoning asosiy sababini batafsil yozing.", 25),
      },
      {
        say: "Ta'siri maydonida hujumchi bu zaiflik orqali nimaga erisha olishini yozing. To'g'ri tahlil uchun yigirma besh XP.",
        run: async ({ page, u }) => u.type(page.getByPlaceholder(/Hujumchi nimaga/), "Hujumchi nimaga erisha olishini yozing.", 30),
      },
      {
        say: "Dalillar maydoniga so'rov va javob parchalari yoki qilgan qadamlaringizni yozing.",
        run: async ({ page, u }) => u.type(page.getByPlaceholder(/So'rov\/javob/), '1-qadam: ...  2-qadam: ...  Natija: ...', 30),
      },
      {
        say: 'Oxirida zaiflikni qanday tuzatish kerakligini tavsiya qiling. Yaxshi tavsiya uchun yana yigirma besh XP beriladi.',
        run: async ({ page, u }) => u.type(page.locator('main form textarea').nth(3), "Tuzatish bo'yicha aniq tavsiya yozing.", 30),
      },
      {
        say: "Hisobotni yuborish tugmasini bosamiz. Hisobotingiz o'ng tomonda paydo bo'ldi. U Yuborildi, Ko'rib chiqilmoqda, Tasdiqlandi yoki Rad etildi va Mukofotlandi bosqichlaridan o'tadi. Mentor izoh qoldirsa, shu yerda ko'rinadi. Bir xil hisobotni ikki marta yuborib bo'lmaydi.",
        run: async ({ page, u }) => {
          await u.click(page.getByRole('button', { name: 'Hisobotni yuborish' }));
          await sleep(1500);
          await u.point(page.getByText('Mening hisobotlarim').locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 4500);
          await u.unring();
        },
      },
    ],
  },
  {
    id: '08',
    title: 'Jonli jang',
    auth: true,
    start: '/dashboard',
    battle: true,
    beats: [
      { say: 'Darslarda mentor jonli viktorina o\'tkazadi. Buning uchun Jonli jang bo\'limiga kiring.', run: nav('Jonli jang') },
      {
        say: "Mentor ekranda olti xonali PIN kodni ko'rsatadi. Uni shu maydonga yozing va Jangga qo'shilish tugmasini bosing.",
        run: async ({ page, u, battle }) => {
          await u.type(page.getByPlaceholder('000000'), battle.pin, 160);
          await u.click(page.getByRole('button', { name: "Jangga qo'shilish" }));
          await sleep(1200);
        },
      },
      {
        say: "Siz kutish zalidasiz. Bu yerda boshqa qo'shilgan ishtirokchilar ko'rinadi. Mentor boshlashini kuting.",
        run: async ({ page, u }) => { await u.point(page.getByText('Siz qo\'shildingiz!').locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 2500); await u.unring(); },
      },
      {
        say: 'Mentor jangni boshlaganda ortga sanash, keyin birinchi savol chiqadi.',
        run: async ({ page, battle }) => {
          await battle.start();
          await page.getByText(/Savol 1 \//).waitFor({ timeout: 15000 });
          await sleep(800);
        },
      },
      {
        say: "To'rtta rangli variantdan to'g'risini bosing. Qanchalik tez va to'g'ri javob bersangiz, shuncha ko'p ball olasiz. To'g'ri javob ballning yarmini beradi, tezlik esa qolgan yarmini. Noto'g'ri javob uchun ball berilmaydi.",
        run: async ({ page, u }) => {
          await u.point(page.getByRole('button', { name: /Oddiy matn/ }), 900);
          await u.click(page.getByRole('button', { name: /bcrypt/ }));
          await page.getByText(/To'g'ri javob:/).waitFor({ timeout: 20000 });
          await sleep(800);
        },
      },
      {
        say: 'Hamma javob bergach, natija chiqadi: siz bergan javob to\'g\'rimi, qancha ball oldingiz va jonli reyting.',
        run: async ({ page, u }) => {
          await u.point(page.getByText('Reyting', { exact: true }).locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 3000);
          await u.unring();
        },
      },
      {
        say: 'Keyingi savollarga ham xuddi shunday javob beramiz.',
        run: async ({ page, u, battle }) => {
          await battle.next();
          await page.getByText(/Savol 2 \//).waitFor({ timeout: 15000 });
          await sleep(1200);
          await u.click(page.getByRole('button', { name: /Foydalanuvchi brauzerida/ }));
          await page.getByText(/To'g'ri javob:/).waitFor({ timeout: 20000 });
          await sleep(1500);
          await battle.next();
          await page.getByText(/Savol 3 \//).waitFor({ timeout: 15000 });
          await sleep(1200);
          await u.click(page.getByRole('button', { name: /Uzatilayotgan/ }));
          await page.getByText(/To'g'ri javob:/).waitFor({ timeout: 20000 });
          await sleep(1500);
        },
      },
      {
        say: "Oxirida g'oliblar shohsupasi ko'rsatiladi. To'plagan ballaringiz XP ga aylanib, profilingizga qo'shiladi. Birinchi o'rinni olgan talaba CTF chempioni yutug'ini qo'lga kiritadi.",
        run: async ({ page, u, battle }) => {
          await battle.next();
          await page.getByText('Jang yakunlandi!').waitFor({ timeout: 15000 });
          await sleep(3500);
          const overlay = page.getByText('Davom etish uchun istalgan joyni bosing');
          for (let i = 0; i < 3 && (await overlay.isVisible().catch(() => false)); i++) {
            await sleep(1800);
            await u.click(overlay, { ring: false });
            await sleep(700);
          }
          await sleep(1500);
        },
      },
    ],
  },
  {
    id: '09',
    title: 'Reyting, yutuqlar va profil',
    auth: true,
    start: '/dashboard',
    beats: [
      { say: 'Reyting bo\'limida natijangizni boshqalar bilan solishtirasiz. Eng yaxshi uchta talaba yuqorida alohida ko\'rsatiladi.', run: async (c) => { await nav('Reyting')(c); await sleep(1500); } },
      {
        say: "Umumiy reyting barcha XP bo'yicha tuziladi. Haftalik va oylik reytinglarda faqat shu davrda yig'ilgan XP hisoblanadi. Guruh reytingi faqat sizning guruhingiz ichida. Bug Bounty, CTF va Janglar bo'yicha alohida reytinglar ham bor. Reyting real vaqtda yangilanib boradi.",
        run: async ({ page, u }) => {
          for (const t of ['Haftalik', 'Oylik', 'Guruh', 'Bug Bounty', 'Janglar', 'Umumiy']) {
            await u.click(page.locator('main').getByRole('button', { name: t, exact: true }), { ring: false });
            await sleep(1300);
          }
        },
      },
      {
        say: "Yutuqlar bo'limida jami o'nta yutuq bor. Har biri qanday qo'lga kiritilishi yozilgan va qo'shimcha XP beradi. Pastda esa barcha o'n daraja va ularga kerakli XP miqdori ko'rsatilgan.",
        run: async (c) => {
          await nav('Yutuqlar')(c);
          await sleep(1800);
          await c.u.scroll(900);
          await sleep(2000);
          await c.u.scroll(0);
        },
      },
      { say: 'Profil sahifasida yutuqlaringiz va yechgan topshiriqlaringiz jamlangan.', run: async (c) => { await nav('Profil')(c); await sleep(1500); } },
      {
        say: "Profilni tahrirlash tugmasi orqali avatar rasmi havolasini va o'zingiz haqingizda qisqa ma'lumot qo'shishingiz mumkin.",
        run: async ({ page, u }) => {
          await u.click(page.getByRole('button', { name: 'Profilni tahrirlash' }));
          await sleep(600);
          await u.type(page.locator('main textarea').first(), "Kiberxavfsizlikni o'rganyapman.", 60);
          await u.click(page.getByRole('button', { name: 'Saqlash' }));
          await sleep(1500);
        },
      },
      {
        say: "Sahifa pastida parolingizni o'zgartirish bo'limi bor. Buning uchun joriy va yangi parolni kiritasiz.",
        run: async ({ page, u }) => {
          await u.scroll(2000);
          await u.point(page.getByText("Parolni o'zgartirish").locator('xpath=ancestor::div[contains(@class,"glass")][1]'), 2500);
          await u.unring();
        },
      },
    ],
  },
  {
    id: '10',
    title: 'Qoidalar va yakun',
    auth: false,
    beats: [
      {
        say: "Yakunida to'rtta oddiy qoidani eslab qoling. Birinchi: hujumlarni faqat CyberArena labolarida bajaring. Ikkinchi: flag va yechimlarni boshqalarga bermang. Uchinchi: har bir topshiriqdan keyin Kod va Tuzatish bo'limlarini o'qing, chunki asosiy maqsad himoya qilishni o'rganish. To'rtinchi: lab ochilmasa yoki xato chiqsa, avval Qayta tiklashni sinab ko'ring, keyin mentoringizga yozing.",
        run: card({
          kicker: 'Eslab qoling',
          title: "To'rtta <span>oddiy qoida</span>",
          steps: ['Hujumlarni faqat CyberArena labolarida bajaring', 'Flag va yechimlarni boshqalarga bermang', "Har topshiriqdan keyin «Kod» va «Tuzatish» bo'limlarini o'qing", "Muammo bo'lsa — avval «Qayta tiklash», keyin mentorga yozing"],
        }),
      },
      {
        say: "Mana, endi siz CyberArena'dan to'liq foydalanishni bilasiz. Omad tilayman! Buzing, o'rganing, bellashing va yuting!",
        run: card({ title: "Buz. O'rgan.<br><span>Bellash. Yut.</span>", subtitle: 'CyberArena — IT Live Academy' }),
      },
    ],
  },
];
