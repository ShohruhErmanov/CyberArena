import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Play, Search, KeyRound, Send, ShieldCheck, Lightbulb, ListChecks, AlertTriangle,
  ArrowRight, FlaskConical, MousePointerClick, Network, Cookie, Code2, Terminal, CheckCircle2,
  Clock, RotateCcw, Bug, ChevronDown, HelpCircle, Target, Eye,
} from 'lucide-react';
import { Badge, Button, Card, PageHeader, cn } from '../../components/ui';
import { LAB_GUIDES, LAB_ORDER } from '../../lib/labGuides';

const STEPS = [
  {
    n: 1,
    icon: Play,
    title: 'Labni ishga tushiring',
    color: 'from-brand-600/30 to-brand-500/10 text-brand-300',
    body: (
      <>
        <p>Laboratoriya sahifasida <b>«Labni boshlash»</b> tugmasini bosing. Sizga shaxsiy, izolyatsiyalangan muhit yaratiladi va yangi oynada avtomatik ochiladi.</p>
        <ul className="mt-2 space-y-1 text-slate-400">
          <li>• Muhit odatda <b>60 daqiqa</b> ishlaydi, keyin avtomatik o‘chadi.</li>
          <li>• Yangi oyna ochilmasa, brauzer popup’ni bloklagan bo‘ladi — ruxsat bering yoki <b>«Labni ochish»</b> tugmasini bosing.</li>
          <li>• Labni yopib qo‘ysangiz ham, sessiya tugamaguncha <b>«Labni ochish»</b> orqali qaytishingiz mumkin.</li>
        </ul>
      </>
    ),
  },
  {
    n: 2,
    icon: MousePointerClick,
    title: 'Muhitni o‘rganib chiqing',
    color: 'from-sky-500/30 to-sky-500/10 text-sky-300',
    body: (
      <>
        <p>Shoshilmang. Avval sayt qanday ishlashini tushuning: qanday sahifalar, formalar va tugmalar bor?</p>
        <ul className="mt-2 space-y-1 text-slate-400">
          <li>• Har bir sahifani oching va manzil qatoridagi parametrlarni yozib chiqing.</li>
          <li>• Formani to‘ldirib yuboring va <b>DevTools → Network</b> da qanday so‘rov ketganini ko‘ring.</li>
          <li>• Sahifa manbasini (<b>Ctrl+U</b>) va yashirin izohlarni tekshiring.</li>
          <li>• Cookie va Local Storage’da nima saqlanayotganini ko‘ring.</li>
        </ul>
      </>
    ),
  },
  {
    n: 3,
    icon: Search,
    title: 'Zaiflikni toping',
    color: 'from-amber-500/30 to-amber-500/10 text-amber-300',
    body: (
      <>
        <p>Har bir topshiriq tavsifida nima qidirish kerakligi aytiladi. Maslahatlar bosqichma-bosqich ochiladi — avval o‘zingiz urinib ko‘ring.</p>
        <ul className="mt-2 space-y-1 text-slate-400">
          <li>• Kiritilgan ma’lumot qayerda ishlatilishini kuzating (URL, HTML, SQL, cookie).</li>
          <li>• «Agar men bu qiymatni o‘zgartirsam nima bo‘ladi?» deb savol bering.</li>
          <li>• Kutilmagan xato, boshqa foydalanuvchi ma’lumoti yoki ortiqcha ruxsat — bu belgi.</li>
        </ul>
      </>
    ),
  },
  {
    n: 4,
    icon: KeyRound,
    title: 'Flagni toping',
    color: 'from-fuchsia-500/30 to-fuchsia-500/10 text-fuchsia-300',
    body: (
      <>
        <p>Zaiflikdan foydalanib, tizim ichida yashiringan <b>flagni</b> o‘qing. Flag har doim bir xil formatda bo‘ladi:</p>
        <pre className="mt-2 overflow-x-auto rounded-xl bg-ink-950 px-3 py-2 font-mono text-sm text-mint-300 ring-1 ring-mint-500/20">CA{'{'}topshiriq_nomi_kalit{'}'}</pre>
        <ul className="mt-2 space-y-1 text-slate-400">
          <li>• Flag <b>faqat sizga</b> tegishli — boshqa talabaning flagi sizda ishlamaydi.</li>
          <li>• Flagni topish uchun zaiflikdan <b>haqiqatan</b> foydalanish kerak, taxmin qilish emas.</li>
        </ul>
      </>
    ),
  },
  {
    n: 5,
    icon: Send,
    title: 'Flagni yuboring',
    color: 'from-mint-500/30 to-mint-500/10 text-mint-400',
    body: (
      <>
        <p>Topshiriq kartasidagi maydonga flagni to‘liq nusxalab qo‘ying va <b>«Yuborish»</b> tugmasini bosing.</p>
        <ul className="mt-2 space-y-1 text-slate-400">
          <li>• To‘g‘ri bo‘lsa: <b>XP</b> qo‘shiladi, birinchi bo‘lsangiz <b>«Birinchi qon»</b> bonusi beriladi.</li>
          <li>• Noto‘g‘ri bo‘lsa: flag qabul qilinmaydi — maslahatlarni ochib, qayta urinib ko‘ring.</li>
          <li>• Yechilgandan keyin <b>«Tuzatish»</b> bo‘limida himoya usuli ko‘rsatiladi.</li>
        </ul>
      </>
    ),
  },
];

const TECHNIQUES = [
  { icon: Eye, title: 'Kuzatish', text: 'Har bir forma, havola va so‘rovni kuzating. Zaiflik ko‘pincha oddiy detalda yashiringan.' },
  { icon: Network, title: 'So‘rovlarni o‘zgartirish', text: 'DevTools → Network’da so‘rovni ko‘ring: parametr, sarlavha yoki tanani o‘zgartirib qayta yuboring.' },
  { icon: Code2, title: 'Manbani o‘qish', text: 'Sahifa manbasi, izohlar va yashirin maydonlar (hidden input) ko‘p narsani oshkor qiladi.' },
  { icon: Cookie, title: 'Cookie va tokenlar', text: 'Sessiya qanday saqlanadi? Cookie yoki JWT ichida nima bor? Uni o‘zgartirsangiz nima bo‘ladi?' },
  { icon: Terminal, title: 'To‘g‘ridan-to‘g‘ri so‘rov', text: 'Interfeys cheklovlariga ishonmang — curl yoki Postman bilan so‘rovni o‘zingiz tuzing.' },
  { icon: Lightbulb, title: 'Maslahatlardan foydalanish', text: 'Qotib qolsangiz, topshiriqdagi maslahatlarni birma-bir oching — ular yo‘nalish beradi, javobni bermaydi.' },
];

const FAQ = [
  {
    q: 'Lab ochilmadi yoki oq sahifa chiqdi.',
    a: 'Avval «Labni ochish» tugmasini qayta bosing. Oyna ochilmasa — brauzer popup’ni bloklagan. Muammo davom etsa, «Qayta tiklash» tugmasini bosing; u muhitni dastlabki holatiga qaytaradi.',
  },
  {
    q: 'Vaqtim tugadi, nima bo‘ladi?',
    a: 'Sessiya avtomatik yopiladi va ichidagi o‘zgarishlar yo‘qoladi. Yechilgan flaglar va XP saqlanib qoladi. «Labni boshlash» bilan yangi sessiya ochishingiz mumkin.',
  },
  {
    q: 'Flag noto‘g‘ri deb chiqyapti.',
    a: 'Flagni to‘liq nusxalaganingizga ishonch hosil qiling: bo‘sh joy, qo‘shimcha belgi yoki noto‘g‘ri registr bo‘lmasin. Flag CA{...} ko‘rinishida bo‘ladi. Baribir ishlamasa — maslahatlarni ochib, zaiflikni qayta tekshiring.',
  },
  {
    q: 'Boshqa talabaning flagini ishlatsam bo‘ladimi?',
    a: 'Yo‘q. Har bir flag faqat bitta talaba uchun yaratiladi va serverda tekshiriladi. Birovning flagi sizda qabul qilinmaydi.',
  },
  {
    q: 'Labda topgan zaiflikni flagdan tashqari qanday topshiraman?',
    a: 'Agar flag bilan bog‘liq bo‘lmagan qo‘shimcha zaiflik topsangiz, uni «Bug Bounty» bo‘limida hisobot sifatida yuboring: tavsif, ta’sir va tuzatish tavsiyasi bilan.',
  },
  {
    q: 'Qaysi labdan boshlashim kerak?',
    a: 'VulnShop’dan boshlang — u eng tushunarli va asosiy zaiflik turlarini (XSS, IDOR, SQLi, biznes mantiq) qamrab oladi. Keyin VulnAPI, VulnBlog, VulnAuth, VulnFiles va VulnBank.',
  },
];

export default function Guide() {
  return (
    <div className="space-y-6">
      <PageHeader
        icon={<HelpCircle className="size-5" />}
        title="Labdan qanday foydalanish kerak"
        subtitle="Zaiflik qidirishdan oldin bu qo‘llanmani to‘liq o‘qing: lab → izlanish → flag → topshirish."
        actions={<Link to="/labs"><Button><FlaskConical className="size-4" /> Laboratoriyalarga o‘tish</Button></Link>}
      />

      <Card className="relative overflow-hidden ring-1 ring-brand-500/20">
        <div className="absolute -right-20 -top-20 size-64 rounded-full bg-brand-600/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600/40 to-mint-500/20 ring-1 ring-white/10">
            <ShieldCheck className="size-6 text-mint-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-white">Boshlashdan oldin bilib oling</h2>
            <p className="mt-1 text-sm text-slate-300">
              Har bir lab — bu <b>ataylab zaiflashtirilgan</b> o‘quv ilovasi. Maqsad uni buzish emas, <b>zaiflikni topish va tushuntirish</b>.
              Muhit faqat sizga tegishli, tashqi internetga chiqmaydi va boshqa talabalarga ta’sir qilmaydi. Xavfsiz tajriba qiling.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge tone="green"><CheckCircle2 className="size-3" /> Xavfsiz muhit</Badge>
              <Badge tone="blue"><Clock className="size-3" /> 60 daqiqa</Badge>
              <Badge tone="purple"><KeyRound className="size-3" /> Shaxsiy flag</Badge>
              <Badge tone="amber"><RotateCcw className="size-3" /> Qayta tiklash mumkin</Badge>
            </div>
          </div>
        </div>
      </Card>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white"><ListChecks className="size-5 text-brand-400" /> 5 qadamda lab ishlash</h2>
        <div className="space-y-3">
          {STEPS.map((s, i) => (
            <motion.div key={s.n} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className="relative overflow-hidden">
                <div className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ring-1 ring-white/10', s.color)}>
                      <s.icon className="size-5" />
                    </div>
                    {i < STEPS.length - 1 && <div className="mt-2 w-px flex-1 bg-gradient-to-b from-white/15 to-transparent" />}
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <h3 className="font-semibold text-white"><span className="mr-1.5 text-slate-500">{s.n}.</span>{s.title}</h3>
                    <div className="mt-1 text-sm text-slate-300">{s.body}</div>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="ring-1 ring-mint-500/20">
          <h3 className="flex items-center gap-2 font-semibold text-white"><KeyRound className="size-4 text-mint-400" /> Flag nima va u qanday ko‘rinadi?</h3>
          <p className="mt-2 text-sm text-slate-300">
            Flag — bu zaiflikdan foydalanib topiladigan maxfiy matn. U <code className="rounded bg-ink-950 px-1.5 py-0.5 font-mono text-mint-300">CA{'{'}...{'}'}</code> shaklida bo‘ladi.
            Har bir talaba uchun alohida yaratiladi.
          </p>
          <div className="mt-3 rounded-xl bg-ink-950 p-3 ring-1 ring-white/10">
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Misol</p>
            <p className="mt-1 break-all font-mono text-sm text-mint-300">CA{'{'}shop_sqli_7f3a91c2d4e8b6a0f1c3{'}'}</p>
            <p className="mt-2 text-[11px] text-slate-500">Bu faqat namuna — sizning flaggingiz boshqacha bo‘ladi.</p>
          </div>
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-200 ring-1 ring-amber-500/20">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> Flagni taxmin qilish yoki boshqadan olish mumkin emas. Faqat haqiqiy zaiflik orqali topiladi.
          </p>
        </Card>

        <Card>
          <h3 className="flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-400" /> Topganingizni qanday topshiraman?</h3>
          <div className="mt-3 space-y-3">
            <div className="rounded-xl bg-mint-500/5 p-3 ring-1 ring-mint-500/20">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-mint-300"><FlagIcon /> 1-usul: Flag (topshiriq uchun)</p>
              <p className="mt-1 text-xs text-slate-400">Topshiriq kartasidagi maydonga flagni qo‘ying → «Yuborish». To‘g‘ri bo‘lsa XP va yechim qayd etiladi.</p>
            </div>
            <div className="rounded-xl bg-sky-500/5 p-3 ring-1 ring-sky-500/20">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-sky-300"><Bug className="size-4" /> 2-usul: Bug Bounty (qo‘shimcha zaiflik)</p>
              <p className="mt-1 text-xs text-slate-400">Flag bilan bog‘liq bo‘lmagan zaiflikni tavsif, ta’sir va tuzatish tavsiyasi bilan «Bug Bounty» bo‘limida yuboring.</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link to="/challenges"><Button variant="secondary" className="w-full"><Target className="size-4" /> Topshiriqlar</Button></Link>
            <Link to="/bounty"><Button variant="secondary" className="w-full"><Bug className="size-4" /> Bug Bounty</Button></Link>
          </div>
        </Card>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white"><Search className="size-5 text-brand-400" /> Zaiflikni qanday topaman?</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TECHNIQUES.map((t) => (
            <Card key={t.title} hover className="h-full">
              <div className="grid size-9 place-items-center rounded-xl bg-brand-600/15 text-brand-300 ring-1 ring-brand-500/20"><t.icon className="size-4" /></div>
              <h3 className="mt-3 font-semibold text-white">{t.title}</h3>
              <p className="mt-1 text-sm text-slate-400">{t.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white"><FlaskConical className="size-5 text-brand-400" /> Har bir labda nimadan boshlash kerak?</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {LAB_ORDER.map((slug) => {
            const g = LAB_GUIDES[slug];
            if (!g) return null;
            return (
              <Card key={slug} className="h-full">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold capitalize text-white">{slug.replace('vuln', 'Vuln')}</h3>
                  <Link to={`/labs/${slug}`} className="text-xs font-semibold text-brand-400 hover:underline">Labni ochish <ArrowRight className="inline size-3" /></Link>
                </div>
                <p className="mt-2 text-sm text-slate-300"><b className="text-slate-200">Birinchi qadam:</b> {g.firstStep}</p>
                <div className="mt-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">E’tibor bering</p>
                  <ul className="mt-1 space-y-1 text-sm text-slate-400">
                    {g.focus.slice(0, 3).map((f) => <li key={f}>• {f}</li>)}
                  </ul>
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-200/90"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {g.watchOut}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <Card className="ring-1 ring-brand-500/20">
        <h2 className="flex items-center gap-2 font-bold text-white"><ListChecks className="size-5 text-brand-400" /> 5 daqiqalik tekshiruv ro‘yxati</h2>
        <p className="mt-1 text-sm text-slate-400">Labni ochgach, zaiflik qidirishdan oldin shu ro‘yxatni o‘zingizcha o‘tkazing:</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {[
            'Saytning barcha sahifalarini ochib chiqdim',
            'Har bir formani to‘ldirib, so‘rovni Network’da ko‘rdim',
            'URL parametrlarini va ularni o‘zgartirishni sinab ko‘rdim',
            'Sahifa manbasida yashirin maydon/izohlarni qidirdim',
            'Cookie va tokenlarda nima saqlanishini ko‘rdim',
            'Topshiriq tavsifi va maslahatlarni o‘qib chiqdim',
          ].map((t) => (
            <label key={t} className="flex cursor-pointer items-start gap-2 rounded-xl bg-ink-900/60 p-2.5 text-sm text-slate-300 ring-1 ring-white/5 hover:bg-ink-800/60">
              <input type="checkbox" className="mt-0.5 size-4 accent-mint-500" />
              {t}
            </label>
          ))}
        </div>
      </Card>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white"><HelpCircle className="size-5 text-brand-400" /> Ko‘p beriladigan savollar</h2>
        <div className="space-y-2">
          {FAQ.map((f) => (
            <details key={f.q} className="group glass rounded-xl px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-200">
                {f.q}
                <ChevronDown className="size-4 shrink-0 text-slate-500 transition group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <Card className="flex flex-wrap items-center justify-between gap-3 ring-1 ring-mint-500/20">
        <div>
          <h3 className="font-bold text-white">Tayyormisiz?</h3>
          <p className="text-sm text-slate-400">Eng oson labdan boshlang — keyin qiyinroqlariga o‘ting.</p>
        </div>
        <Link to="/labs"><Button variant="success" size="lg"><FlaskConical className="size-4" /> Laboratoriyani boshlash <ArrowRight className="size-4" /></Button></Link>
      </Card>
    </div>
  );
}

function FlagIcon() {
  return <span className="grid size-4 place-items-center rounded bg-mint-500/20 text-[10px] font-bold text-mint-300">F</span>;
}
