export interface LearningResource {
  title: string;
  url: string;
  type: 'OWASP' | 'PortSwigger' | 'CWE' | 'Guide';
  description: string;
}

export interface ChallengeLearningInfo {
  mechanismExplanation: string;
  remediationSummary: string;
  cwe: string;
  resources: LearningResource[];
}

export const CATEGORY_RESOURCES: Record<string, { cwe: string; resources: LearningResource[] }> = {
  "SQL in'eksiya": {
    cwe: 'CWE-89: SQL Injection',
    resources: [
      {
        title: 'OWASP SQL Injection Prevention Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html',
        type: 'OWASP',
        description: "Parametrlangan so'rovlar (Prepared Statements) va xavfsiz DB amallari bo'yicha rasmiy qo'llanma.",
      },
      {
        title: 'PortSwigger Web Security Academy: SQL Injection',
        url: 'https://portswigger.net/web-security/sql-injection',
        type: 'PortSwigger',
        description: "Turli SQLi turlari (UNION-based, Blind, Error-based) bo'yicha interaktiv darslik.",
      },
      {
        title: 'CWE-89: Improper Neutralization of Special Elements used in an SQL Command',
        url: 'https://cwe.mitre.org/data/definitions/89.html',
        type: 'CWE',
        description: "MITRE taksonomiyasidagi SQL in'eksiya zaifligi tavsifi.",
      },
    ],
  },
  'XSS': {
    cwe: 'CWE-79: Cross-Site Scripting',
    resources: [
      {
        title: 'OWASP Cross-Site Scripting (XSS) Prevention Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html',
        type: 'OWASP',
        description: "Kontekstga mos HTML, JavaScript va CSS escape qilish usullari.",
      },
      {
        title: 'PortSwigger Web Security Academy: Cross-Site Scripting',
        url: 'https://portswigger.net/web-security/cross-site-scripting',
        type: 'PortSwigger',
        description: 'Stored, Reflected va DOM-based XSS turlarini amalda tahlil qilish.',
      },
      {
        title: 'MDN Web Docs: Content Security Policy (CSP)',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP',
        type: 'Guide',
        description: "Brauzerda ruxsatsiz skriptlar bajarilishini to'xtatuvchi xavfsizlik sarlavhasi.",
      },
    ],
  },
  'IDOR': {
    cwe: 'CWE-639: Authorization Bypass Through User-Controlled Key',
    resources: [
      {
        title: 'OWASP Insecure Direct Object References Prevention',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html',
        type: 'OWASP',
        description: "Har bir resursga kirishda foydalanuvchi huquqlarini tekshirish qoidalari.",
      },
      {
        title: 'PortSwigger: Insecure Direct Object References',
        url: 'https://portswigger.net/web-security/access-control/idor',
        type: 'PortSwigger',
        description: "IDOR zaifliklarini aniqlash va himoyalash bo'yicha amaliy mashg'ulotlar.",
      },
    ],
  },
  'Kirish nazorati buzilishi': {
    cwe: 'CWE-285: Improper Authorization',
    resources: [
      {
        title: 'OWASP Authorization Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
        type: 'OWASP',
        description: "RBAC (Role-Based Access Control) va ABAC arxitekturasini to'g'ri joriy qilish.",
      },
    ],
  },
  'SSRF': {
    cwe: 'CWE-918: Server-Side Request Forgery',
    resources: [
      {
        title: 'OWASP Server-Side Request Forgery Prevention Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html',
        type: 'OWASP',
        description: "Ichki tarmoqlarni (RFC 1918) himoyalash va DNS re-binding hujumlarini to'xtatish.",
      },
      {
        title: 'PortSwigger: Server-Side Request Forgery',
        url: 'https://portswigger.net/web-security/ssrf',
        type: 'PortSwigger',
        description: "SSRF orqali ichki bulut metama'lumotlari va xizmatlariga kirishni oldini olish.",
      },
    ],
  },
  'Path Traversal': {
    cwe: 'CWE-22: Improper Limitation of a Pathname to a Restricted Directory',
    resources: [
      {
        title: 'OWASP Path Traversal',
        url: 'https://owasp.org/www-community/attacks/Path_Traversal',
        type: 'OWASP',
        description: "Fayl yo'llarini kanonik shaklga keltirish va ota-kataloglarga chiqishni bloklash.",
      },
      {
        title: 'PortSwigger: File Path Traversal',
        url: 'https://portswigger.net/web-security/file-path-traversal',
        type: 'PortSwigger',
        description: "Turli operatsion tizimlarda directory traversal ekspluatatsiyasini tushunish.",
      },
    ],
  },
  'Autentifikatsiya zaifliklari': {
    cwe: 'CWE-287: Improper Authentication',
    resources: [
      {
        title: 'OWASP Authentication Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html',
        type: 'OWASP',
        description: "Parol siyosati, sessiyalar boshqaruvi va hisoblar xavfsizligi.",
      },
    ],
  },
  'Xavfsiz bo\'lmagan fayl yuklash': {
    cwe: 'CWE-434: Unrestricted Upload of File with Dangerous Type',
    resources: [
      {
        title: 'OWASP File Upload Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html',
        type: 'OWASP',
        description: "Fayl kengaytmalari, MIME turlari va magic baytlarni to'liq tekshirish strategiyasi.",
      },
    ],
  },
  'Poyga holati (Race Condition)': {
    cwe: 'CWE-362: Concurrent Execution using Shared Resource with Improper Synchronization',
    resources: [
      {
        title: 'PortSwigger: Race Conditions',
        url: 'https://portswigger.net/web-security/race-conditions',
        type: 'PortSwigger',
        description: "Limit-overrun va sub-state race condition turlarini o'rganish.",
      },
    ],
  },
  'Biznes mantiq xatolari': {
    cwe: 'CWE-840: Business Logic Errors',
    resources: [
      {
        title: 'PortSwigger: Business Logic Vulnerabilities',
        url: 'https://portswigger.net/web-security/logic-flaws',
        type: 'PortSwigger',
        description: "Ilova mantig'idagi xatoliklar va ulardan himoyalanish.",
      },
    ],
  },
};

export function getIncorrectFeedback(attempts: number, hintsUnlocked: number, totalHints: number) {
  const tips = [
    "Flag formati har doim CA{...} ko'rinishida bo'ladi.",
    "Har bir talabaga alohida shaxsiy flag beriladi — boshqa foydalanuvchilarning flaglari sizda ishlamaydi.",
    "Zaiflikni to'g'ri ishga tushirganingizni va faol lab sessiyangizdan javob olganingizni tekshiring.",
    "Flag matnida ortiqcha probel yoki qo'shtirnoqlar qolib ketmaganligiga e'tibor bering.",
  ];

  let hintAdvice = '';
  if (hintsUnlocked < totalHints) {
    hintAdvice = `Hozircha ${hintsUnlocked}/${totalHints} ta maslahat ochilgan. Agar qiyinchilik bo'lsa, keyingi maslahatni ochib ko'rishingiz mumkin.`;
  } else {
    hintAdvice = "Barcha maslahatlar ochilgan. Qadamlarni qaytadan tekshirib chiqing va vositalar tavsiyasiga qarang.";
  }

  return {
    correct: false,
    reason: "Kiritilgan flag tasdiqlanmadi.",
    tips,
    hintAdvice,
    attemptsCount: attempts + 1,
  };
}

export function getCorrectFeedback(challenge: {
  title: string;
  category: string;
  learningObjective?: string | null;
  remediation?: string | null;
}) {
  const categoryInfo = CATEGORY_RESOURCES[challenge.category] || {
    cwe: 'CWE-699: Software Development Security',
    resources: [
      {
        title: 'OWASP Top 10 Security Risks',
        url: 'https://owasp.org/www-project-top-ten/',
        type: 'OWASP' as const,
        description: "Veb ilovalardagi asosiy xavfsizlik muammolari umumiy ro'yxati.",
      },
    ],
  };

  return {
    correct: true,
    summary: `Tabriklaymiz! «${challenge.title}» topshirig'i muvaffaqiyatli yechildi.`,
    learningObjective: challenge.learningObjective || "Zaiflik mexanizmi va uning oqibatlarini tushunish.",
    remediation: challenge.remediation || "Xavfsiz kodlash amaliyotlariga rioya qiling va kirish ma'lumotlarini serverda tekshiring.",
    cwe: categoryInfo.cwe,
    resources: categoryInfo.resources,
  };
}
