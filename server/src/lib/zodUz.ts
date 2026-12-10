import { z, ZodIssueCode } from 'zod';

/** Validatsiya xabarlari o'zbek tilida. */
z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      return { message: issue.received === 'undefined' ? "Majburiy maydon" : "Noto'g'ri tur" };
    case ZodIssueCode.too_small:
      return { message: issue.type === 'string' ? `Kamida ${issue.minimum} ta belgi bo'lishi kerak` : issue.type === 'array' ? `Kamida ${issue.minimum} ta element kerak` : `Qiymat kamida ${issue.minimum} bo'lishi kerak` };
    case ZodIssueCode.too_big:
      return { message: issue.type === 'string' ? `Ko'pi bilan ${issue.maximum} ta belgi bo'lishi mumkin` : issue.type === 'array' ? `Ko'pi bilan ${issue.maximum} ta element bo'lishi mumkin` : `Qiymat ko'pi bilan ${issue.maximum} bo'lishi mumkin` };
    case ZodIssueCode.invalid_string:
      if (issue.validation === 'email') return { message: "Email manzili noto'g'ri" };
      if (issue.validation === 'url') return { message: "Havola noto'g'ri" };
      return { message: "Format noto'g'ri" };
    case ZodIssueCode.invalid_enum_value:
      return { message: `Ruxsat etilgan qiymatlar: ${issue.options.join(', ')}` };
    default:
      return { message: ctx.defaultError };
  }
});
