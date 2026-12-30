// UI text in English, Hindi, Punjabi and Dogri. Missing keys fall back to English.
import en from './i18n/en.js';
import hi from './i18n/hi.js';
import pa from './i18n/pa.js';
import do_ from './i18n/do.js';

export const LANGS = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hi', label: 'हिंदी', short: 'हिं' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ', short: 'ਪੰ' },
  { code: 'do', label: 'डोगरी', short: 'डो' },
];

export const SPEECH_LANG = { en: 'en-IN', hi: 'hi-IN', pa: 'pa-IN', do: 'hi-IN' };

const MAP = { en, hi, pa, do: do_ };

export function translate(lang, key) {
  return MAP[lang]?.[key] ?? en[key] ?? key;
}

export function makeT(lang) {
  const l = MAP[lang] ? lang : 'en';
  return (key) => translate(l, key);
}
