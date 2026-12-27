import i18n, { type BackendModule } from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import type enAdmin from '@/locales/en/admin.json';
import type enAuth from '@/locales/en/auth.json';
import type enBooking from '@/locales/en/booking.json';
import type enCommon from '@/locales/en/common.json';
import type enErrors from '@/locales/en/errors.json';
import type enLegal from '@/locales/en/legal.json';
import type enProfile from '@/locales/en/profile.json';
import type enReservations from '@/locales/en/reservations.json';

export const SUPPORTED_LANGUAGES = ['hu', 'en', 'de', 'fr', 'es'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'hu';

/** Native language names – intentionally not translated. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  hu: 'Magyar',
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
};

export const NAMESPACES = ['common', 'admin', 'auth', 'booking', 'errors', 'legal', 'profile', 'reservations'] as const;

type LocaleModule = { default: Record<string, unknown> };

/** Turn `../locales/<lng>/<ns>.json` modules into an i18next resources object. */
export function buildResources(modules: Record<string, LocaleModule>) {
  const resources: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const [filePath, mod] of Object.entries(modules)) {
    const match = /locales\/([a-z]{2})\/([a-zA-Z]+)\.json$/.exec(filePath);
    if (!match?.[1] || !match[2]) continue;
    const [, lng, ns] = match;
    resources[lng] ??= {};
    resources[lng][ns] = mod.default;
  }
  return resources;
}

/**
 * Namespaces loaded on first use instead of being bundled into the initial JS (NFR-PERF-002):
 * the legal texts are long, exist in five languages and are only needed on the legal pages.
 */
export const LAZY_NAMESPACES = ['legal'] as const;

const modules = import.meta.glob<LocaleModule>(['../locales/*/*.json', '!../locales/*/legal.json'], { eager: true });
const lazyModules = import.meta.glob<LocaleModule>('../locales/*/legal.json');

/** i18next backend that serves only the lazy namespaces, each from its own chunk. */
const lazyBackend: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read(lng, ns, callback) {
    const load = lazyModules[`../locales/${lng}/${ns}.json`];
    if (!load) {
      callback(null, {});
      return;
    }
    load().then(
      (mod) => callback(null, mod.default),
      (error: unknown) => callback(error instanceof Error ? error : new Error(String(error)), false),
    );
  },
};

/** Load the lazy legal namespace, e.g. in a route loader before a legal page renders. */
export function loadLegalNamespace() {
  return i18n.loadNamespaces('legal');
}

export function isSupportedLanguage(value: string | undefined): value is Language {
  return SUPPORTED_LANGUAGES.includes(value as Language);
}

void i18n
  .use(LanguageDetector)
  .use(lazyBackend)
  .use(initReactI18next)
  .init({
    resources: buildResources(modules),
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: SUPPORTED_LANGUAGES,
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    ns: NAMESPACES.filter((ns) => !(LAZY_NAMESPACES as readonly string[]).includes(ns)),
    partialBundledLanguages: true,
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'ssb.language',
      caches: ['localStorage'],
    },
  });

i18n.on('languageChanged', (lng) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
});

declare module 'i18next' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- module augmentation requires interface
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: {
      common: typeof enCommon;
      admin: typeof enAdmin;
      auth: typeof enAuth;
      booking: typeof enBooking;
      errors: typeof enErrors;
      legal: typeof enLegal;
      profile: typeof enProfile;
      reservations: typeof enReservations;
    };
  }
}

export default i18n;
