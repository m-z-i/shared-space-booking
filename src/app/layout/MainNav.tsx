import { Link } from '@tanstack/react-router';
import { CalendarCheck, House, SlidersHorizontal, UserRound, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

type Item = {
  to: '/' | '/reservations' | '/profile' | '/admin';
  labelKey: 'nav.home' | 'nav.myReservations' | 'nav.profile' | 'nav.admin';
  icon: LucideIcon;
};

const ITEMS: Item[] = [
  { to: '/', labelKey: 'nav.home', icon: House },
  { to: '/reservations', labelKey: 'nav.myReservations', icon: CalendarCheck },
  { to: '/profile', labelKey: 'nav.profile', icon: UserRound },
];

const ADMIN_ITEM: Item = { to: '/admin', labelKey: 'nav.admin', icon: SlidersHorizontal };

type Props = { isAdmin: boolean; hideOnMobile?: boolean };

/** Bottom navigation on phones and tablets, side navigation from 1024 px (10-ui-ux-guidelines). */
export function MainNav({ isAdmin, hideOnMobile = false }: Props) {
  const { t } = useTranslation();
  const items = isAdmin ? [...ITEMS, ADMIN_ITEM] : ITEMS;

  return (
    <nav
      aria-label={t('nav.main')}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-24 lg:border-0 lg:bg-transparent lg:pb-0',
        hideOnMobile && 'max-lg:hidden',
      )}
    >
      <ul className="flex lg:grid lg:gap-1">
        {items.map(({ to, labelKey, icon: Icon }) => (
          <li key={to} className="flex-1">
            <Link
              to={to}
              activeOptions={{ exact: to === '/' }}
              className="flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-center text-xs text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-primary lg:min-h-12 lg:flex-row lg:justify-start lg:gap-2.5 lg:rounded-xl lg:px-3 lg:text-base lg:hover:bg-secondary lg:aria-[current=page]:bg-secondary"
            >
              <Icon aria-hidden className="size-6 shrink-0 lg:size-5" />
              <span>{t(labelKey)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
