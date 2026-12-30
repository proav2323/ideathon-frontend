import { SPEECH_LANG } from './i18n.js';

export function uid(prefix = 's') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

// Shrink a photo in the browser and return a JPEG File plus a preview URL.
export async function shrinkPhoto(file, maxSize = 1024, quality = 0.86) {
  const dataUrl = await fileToDataUrl(file);
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  const outFile = new File([blob], (file.name || 'crop').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  return { file: outFile, preview: canvas.toDataURL('image/jpeg', 0.7) };
}

export function formatDate(iso, lang = 'en') {
  if (!iso) return '—';
  try {
    const locale = lang === 'pa' ? 'pa-IN' : lang === 'hi' || lang === 'do' ? 'hi-IN' : 'en-IN';
    return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return String(iso).slice(0, 10);
  }
}

export function formatDateShort(iso, lang = 'en') {
  if (!iso) return '—';
  try {
    const locale = lang === 'pa' ? 'pa-IN' : lang === 'hi' || lang === 'do' ? 'hi-IN' : 'en-IN';
    return new Date(iso).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  } catch {
    return String(iso).slice(0, 10);
  }
}

export function speak(text, lang, onEnd) {
  if (!('speechSynthesis' in window) || !text) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text));
  u.lang = SPEECH_LANG[lang] || 'en-IN';
  u.rate = 0.92;
  const voices = window.speechSynthesis.getVoices();
  const match =
    voices.find((v) => v.lang === u.lang) ||
    voices.find((v) => v.lang && v.lang.startsWith(u.lang.slice(0, 2)));
  if (match) u.voice = match;
  if (onEnd) {
    u.onend = onEnd;
    u.onerror = onEnd;
  }
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeak() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

export function inr(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

export function num(n, digits = 1) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toFixed(digits).replace(/\.0$/, '');
}

export function titleCase(s) {
  if (!s) return '';
  return String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function severityKey(s) {
  const v = String(s || '').toLowerCase();
  if (v === 'high' || v === 'severe' || v === 'critical') return 'high';
  if (v === 'medium' || v === 'moderate') return 'medium';
  return 'low';
}

// Frontend-only irrigation planner. It uses the live 7-day weather forecast.
// No AI and no database call: a simple water-balance rule.
const CROP_NEED_MM = { wheat: 4.2, paddy: 6.5, rice: 6.5, maize: 4.8, potato: 5.0, tomato: 4.8, sugarcane: 5.5 };
const SOIL_FACTOR = { sandy: 1.2, loam: 1.0, clay: 0.88 };
const SOIL_INTERVAL = { sandy: 4, loam: 6, clay: 8 };

export function planIrrigation({ crop = 'wheat', soil = 'loam', daysSince = 3, acres = 1 }, forecast) {
  const need = CROP_NEED_MM[String(crop).toLowerCase()] || 4.5;
  const sf = SOIL_FACTOR[soil] || 1;
  const interval = SOIL_INTERVAL[soil] || 6;
  const rain = (forecast?.precipitation_sum || []).map((x) => Number(x) || 0);
  const next3 = rain.slice(0, 3).reduce((a, b) => a + b, 0);
  const next1 = rain[0] || 0;
  const next2 = rain[1] || 0;

  let when = 'now';
  let days = 0;
  if (daysSince < interval) {
    when = 'wait';
    days = Math.max(1, interval - daysSince);
  }
  if (next1 >= 6) {
    when = 'wait';
    days = 2;
  } else if (when === 'now' && next2 >= 5) {
    when = 'wait';
    days = 1;
  }
  if (when === 'wait' && days === 1 && next2 >= 8) days = 2;

  const depthMm = need * sf * Math.max(2, Math.min(interval, Math.max(days, interval)));
  const litres = depthMm * 4046.86 * Math.max(0.1, Number(acres) || 1);
  const m3 = litres / 1000;

  let tip = 'normal';
  if (next3 >= 10) tip = 'rain';
  else if (daysSince >= interval + 2) tip = 'late';
  else if (next3 < 1) tip = 'dry';

  return { when, days, depthMm: Math.round(depthMm), m3: Math.round(m3), interval, tip, next3: Math.round(next3 * 10) / 10 };
}
