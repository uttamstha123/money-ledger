import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enTranslations from './locales/en.json';

const STORAGE_LANG_KEY = 'hisab_lang';

export function detectInitialLanguage() {
  const saved = localStorage.getItem(STORAGE_LANG_KEY);
  if (saved === 'en' || saved === 'ne') return saved;
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ne')) {
    return 'ne';
  }
  return 'en';
}

const loadedLanguages = new Set(['en']);

function buildPseudoTranslations(obj) {
  if (typeof obj === 'string') {
    return `[${obj} · लामो पाठ परीक्षण]`;
  }
  if (Array.isArray(obj)) {
    return obj.map(buildPseudoTranslations);
  }
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = buildPseudoTranslations(v);
    }
    return out;
  }
  return obj;
}

export async function loadAndSetLanguage(lng) {
  const target = lng === 'ne' ? 'ne' : lng === 'pseudo' && import.meta.env.DEV ? 'pseudo' : 'en';

  if (!loadedLanguages.has(target)) {
    if (target === 'ne') {
      const mod = await import('./locales/ne.json');
      i18n.addResourceBundle('ne', 'translation', mod.default || mod, true, true);
      loadedLanguages.add('ne');
    } else if (target === 'pseudo') {
      i18n.addResourceBundle('pseudo', 'translation', buildPseudoTranslations(enTranslations), true, true);
      loadedLanguages.add('pseudo');
    }
  }

  await i18n.changeLanguage(target);

  if (target === 'en' || target === 'ne') {
    localStorage.setItem(STORAGE_LANG_KEY, target);
  }

  syncDocumentLanguageMetadata(target);
}

export function syncDocumentLanguageMetadata(lng) {
  if (typeof document === 'undefined') return;
  const htmlLang = lng === 'ne' ? 'ne' : 'en';
  document.documentElement.setAttribute('lang', htmlLang);

  const title = i18n.t('app.name');
  document.title = title;

  let metaDesc = document.querySelector('meta[name="description"]');
  if (!metaDesc) {
    metaDesc = document.createElement('meta');
    metaDesc.setAttribute('name', 'description');
    document.head.appendChild(metaDesc);
  }
  metaDesc.setAttribute('content', i18n.t('app.metaDescription'));
}

const initialLng = detectInitialLanguage();

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: enTranslations },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  saveMissing: import.meta.env.DEV,
  missingKeyHandler: import.meta.env.DEV
    ? (lngs, ns, key) => {
        console.warn(`[i18n missing key] "${key}" for [${lngs.join(', ')}]`);
      }
    : undefined,
});

// Load Nepali immediately on startup if detected as initial language
if (initialLng === 'ne') {
  loadAndSetLanguage('ne');
} else {
  syncDocumentLanguageMetadata('en');
}

export default i18n;
