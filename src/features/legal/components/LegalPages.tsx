import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { parseController } from '../model';

const controller = parseController(import.meta.env);

const DATA_ITEMS = ['account', 'profile', 'visibility', 'identity', 'reservations', 'push', 'logs'] as const;

/** Publicly reachable pages required by the identity providers (FR-AUTH-006). */
export function PrivacyPage() {
  const { t } = useTranslation('legal');
  return (
    <LegalArticle title={t('privacy.title')}>
      <p>{t('privacy.intro')}</p>
      <ControllerSection />
      <Section title={t('privacy.dataTitle')}>
        <ul className="list-disc space-y-2 pl-5">
          {DATA_ITEMS.map((item) => (
            <li key={item}>{t(`privacy.data.${item}`)}</li>
          ))}
        </ul>
        <p>{t('privacy.location')}</p>
      </Section>
      <Section title={t('privacy.processorsTitle')}>
        <p>{t('privacy.processors')}</p>
      </Section>
      <Section title={t('privacy.retentionTitle')}>
        <p>{t('privacy.retention')}</p>
      </Section>
      <Section title={t('privacy.rightsTitle')}>
        <p>{t('privacy.rights')}</p>
        <p>
          <Link to="/data-deletion" className="inline-flex min-h-11 items-center text-primary underline">
            {t('privacy.deletionLink')}
          </Link>
        </p>
      </Section>
    </LegalArticle>
  );
}

export function DataDeletionPage() {
  const { t } = useTranslation('legal');
  return (
    <LegalArticle title={t('dataDeletion.title')}>
      <p>{t('dataDeletion.intro')}</p>
      <p>{t('dataDeletion.inApp')}</p>
      <p>{t('dataDeletion.byEmail')}</p>
      <p>{t('dataDeletion.provider')}</p>
      <ControllerSection />
    </LegalArticle>
  );
}

export function ImprintPage() {
  const { t } = useTranslation('legal');
  return (
    <LegalArticle title={t('imprint.title')}>
      <p>{t('imprint.intro')}</p>
      <ControllerSection title={t('imprint.operator')} />
      <p>{t('imprint.hosting')}</p>
    </LegalArticle>
  );
}

function ControllerSection({ title }: { title?: string }) {
  const { t } = useTranslation('legal');
  return (
    <Section title={title ?? t('controller.title')}>
      {controller ? (
        <address className="not-italic">
          <p className="font-medium">{controller.name}</p>
          {controller.address ? <p>{controller.address}</p> : null}
          {controller.email ? (
            <p>
              {t('controller.email')}:{' '}
              <a href={`mailto:${controller.email}`} className="text-primary underline">
                {controller.email}
              </a>
            </p>
          ) : null}
        </address>
      ) : (
        <p className="text-muted-foreground">{t('controller.missing')}</p>
      )}
    </Section>
  );
}

function LegalArticle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="flex flex-col gap-4 leading-relaxed">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
