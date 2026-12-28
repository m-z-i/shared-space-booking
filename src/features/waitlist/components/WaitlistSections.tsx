import { Link, useNavigate } from '@tanstack/react-router';
import { BellRing, Hourglass } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { whenText } from '@/features/reservations/components/when-text';
import { ResourceIcon } from '@/features/resources/components/ResourceIcon';
import { localizedText, type Resource } from '@/features/resources/model';
import { formatTime } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { useOnline } from '@/lib/use-online';
import { cn } from '@/lib/utils';
import { useAcceptOfferMutation, useDeclineOfferMutation, useLeaveWaitlistMutation, useMyWaitlistQuery } from '../api';
import { splitWaitlist, type WaitlistEntry } from '../model';

type SectionProps = {
  entries: readonly WaitlistEntry[];
  resources: readonly Resource[];
  now: Date;
  announce: (message: string) => void;
};

/** "A place opened up": open offers first on my reservations (FR-BOOK-008, FR-NOTIF-008). */
export function OfferSection({
  entries,
  resources,
  now,
  announce,
  highlightedId,
}: SectionProps & { highlightedId?: string | undefined }) {
  const { t } = useTranslation('reservations');
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="offers-heading" className="flex flex-col gap-2">
      <h2 id="offers-heading" className="flex items-center gap-2 text-lg font-semibold">
        <BellRing aria-hidden className="size-5 text-primary" />
        {t('waitlist.offersTitle')}
      </h2>
      <ul className="flex flex-col gap-3">
        {entries.map((entry) => (
          <li key={entry.id}>
            <OfferCard
              entry={entry}
              resources={resources}
              now={now}
              announce={announce}
              highlighted={entry.id === highlightedId}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function OfferCard({
  entry,
  resources,
  now,
  announce,
  highlighted = false,
}: Omit<SectionProps, 'entries'> & { entry: WaitlistEntry; highlighted?: boolean }) {
  const { t, i18n } = useTranslation(['reservations', 'errors']);
  const navigate = useNavigate();
  const accept = useAcceptOfferMutation();
  const decline = useDeclineOfferMutation();
  const resource = resources.find((r) => r.id === entry.resourceId);
  const name = resource ? localizedText(resource.name, i18n.language) : t('reservations:unknownResource');
  const online = useOnline();
  const pending = accept.isPending || decline.isPending || !online;
  const failed = accept.isError ? accept.error : decline.isError ? decline.error : null;

  return (
    <article
      id={`offer-${entry.id}`}
      tabIndex={highlighted ? -1 : undefined}
      className={cn(
        'flex scroll-mt-16 flex-col gap-3 rounded-xl border-2 border-primary bg-card p-4 shadow-sm outline-none',
        highlighted && 'ring-[3px] ring-accent',
      )}
    >
      <EntryHead entry={entry} resource={resource} name={name} now={now}>
        {entry.offerExpiresAt ? (
          <small>
            {t('reservations:waitlist.answerBy', { time: formatTime(entry.offerExpiresAt, i18n.language) })}
          </small>
        ) : null}
      </EntryHead>
      {failed ? <FormAlert>{t(rpcErrorKey(failed))}</FormAlert> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          disabled={pending}
          aria-label={t('reservations:actionFor', { action: t('reservations:waitlist.accept'), resource: name })}
          onClick={() =>
            accept.mutate(entry.id, {
              onSuccess: (result) => {
                if ('reservationId' in result)
                  void navigate({ to: '/booked/$reservationId', params: { reservationId: result.reservationId } });
                else
                  announce(
                    `${t(rpcErrorKey({ code: result.declinedCode }))} ${t('reservations:waitlist.passedOn', { resource: name })}`,
                  );
              },
            })
          }
        >
          {t('reservations:waitlist.accept')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          aria-label={t('reservations:actionFor', { action: t('reservations:waitlist.decline'), resource: name })}
          onClick={() =>
            decline.mutate(entry.id, {
              onSuccess: () => announce(t('reservations:waitlist.declined', { resource: name })),
            })
          }
        >
          {t('reservations:waitlist.decline')}
        </Button>
      </div>
    </article>
  );
}

/** Waiting entries with "Leave the waitlist" (FR-BOOK-008). */
export function WaitingSection({ entries, resources, now, announce }: SectionProps) {
  const { t } = useTranslation('reservations');
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="waiting-heading" className="flex flex-col gap-2">
      <h2 id="waiting-heading" className="text-lg font-semibold">
        {t('waitlist.waitingTitle')}
      </h2>
      <ul className="flex flex-col gap-3">
        {entries.map((entry) => (
          <li key={entry.id}>
            <WaitingCard entry={entry} resources={resources} now={now} announce={announce} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function WaitingCard({ entry, resources, now, announce }: Omit<SectionProps, 'entries'> & { entry: WaitlistEntry }) {
  const { t, i18n } = useTranslation(['reservations', 'errors']);
  const leave = useLeaveWaitlistMutation();
  const online = useOnline();
  const resource = resources.find((r) => r.id === entry.resourceId);
  const name = resource ? localizedText(resource.name, i18n.language) : t('reservations:unknownResource');

  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <EntryHead entry={entry} resource={resource} name={name} now={now}>
        <small className="flex items-center gap-1 text-muted-foreground">
          <Hourglass aria-hidden className="size-3.5" />
          {t('reservations:waitlist.waitingInfo')}
        </small>
      </EntryHead>
      {leave.isError ? <FormAlert>{t(rpcErrorKey(leave.error))}</FormAlert> : null}
      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={leave.isPending || !online}
        aria-label={t('reservations:actionFor', { action: t('reservations:waitlist.leave'), resource: name })}
        onClick={() =>
          leave.mutate(entry.id, { onSuccess: () => announce(t('reservations:waitlist.left', { resource: name })) })
        }
      >
        {t('reservations:waitlist.leave')}
      </Button>
    </article>
  );
}

type HeadProps = {
  entry: WaitlistEntry;
  resource: Resource | undefined;
  name: string;
  now: Date;
  children: React.ReactNode;
};

function EntryHead({ entry, resource, name, now, children }: HeadProps) {
  const { t, i18n } = useTranslation(['reservations', 'booking']);
  return (
    <div className="flex items-start gap-3">
      {resource ? <ResourceIcon resource={resource} className="mt-0.5 size-6 shrink-0 text-primary" /> : null}
      <div className="flex flex-col gap-0.5">
        <h3 className="font-semibold">{name}</h3>
        <p className="text-lg font-bold">{whenText(t, entry.start, entry.end, now, i18n.language)}</p>
        <small className="text-muted-foreground">
          {entry.exclusive && resource?.booking_mode !== 'exclusive'
            ? t('reservations:private')
            : t('booking:confirmation.party', { count: entry.partySize })}
        </small>
        {children}
      </div>
    </div>
  );
}

/** Home: an open offer links to my reservations, where it can be accepted (FR-NOTIF-008 in-app). */
export function OfferBanner({ resources, now }: { resources: readonly Resource[]; now: Date }) {
  const { t, i18n } = useTranslation('reservations');
  const waitlist = useMyWaitlistQuery();
  const offer = splitWaitlist(waitlist.data ?? [], now).offers[0];
  if (!offer) return null;
  const resource = resources.find((r) => r.id === offer.resourceId);
  const name = resource ? localizedText(resource.name, i18n.language) : t('unknownResource');
  return (
    <section
      aria-labelledby="offer-banner-heading"
      className="flex flex-col gap-2 rounded-xl border-2 border-primary bg-card p-4 shadow-sm"
    >
      <h2 id="offer-banner-heading" className="flex items-center gap-2 font-semibold">
        <BellRing aria-hidden className="size-5 text-primary" />
        {t('waitlist.offersTitle')}
      </h2>
      <p>
        <b>{name}</b>, {whenText(t, offer.start, offer.end, now, i18n.language)}
        {offer.offerExpiresAt
          ? `. ${t('waitlist.answerBy', { time: formatTime(offer.offerExpiresAt, i18n.language) })}`
          : null}
      </p>
      <Button asChild className="self-start">
        <Link to="/reservations">{t('waitlist.seeOffer')}</Link>
      </Button>
    </section>
  );
}
