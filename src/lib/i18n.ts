import en from '../../messages/en.json';
import hi from '../../messages/hi.json';
import mr from '../../messages/mr.json';

export type Lang = 'en' | 'hi' | 'mr';

export const LANGS: readonly Lang[] = ['en', 'hi', 'mr'] as const;

export const LANG_LABELS: Record<Lang, string> = {
  en: 'English',
  hi: 'हिन्दी',
  mr: 'मराठी',
};

export const LOCALES: Record<Lang, string> = {
  en: 'en-IN',
  hi: 'hi-IN-u-nu-latn',
  mr: 'mr-IN-u-nu-latn',
};

const DICTS: Record<Lang, Record<string, string>> = {
  en,
  hi,
  mr,
};

export function normalizeLang(value: string | undefined | null): Lang {
  if (value === 'hi' || value === 'mr' || value === 'en') {
    return value;
  }
  return 'en';
}

export function t(
  lang: Lang,
  key: string,
  vars?: Record<string, string | number>
): string {
  const dict = DICTS[lang] ?? DICTS.en;
  let template = dict[key] ?? DICTS.en[key] ?? key;

  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}

export function createTranslator(lang: Lang) {
  return (key: string, vars?: Record<string, string | number>) =>
    t(lang, key, vars);
}
