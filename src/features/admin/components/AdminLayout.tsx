import { Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

type Section = {
  to: '/admin' | '/admin/reservations' | '/admin/resources' | '/admin/residents' | '/admin/settings';
  labelKey: 'nav.overview' | 'nav.reservations' | 'nav.resources' | 'nav.residents' | 'nav.settings';
};

const SECTIONS: readonly Section[] = [
  { to: '/admin', labelKey: 'nav.overview' },
  { to: '/admin/reservations', labelKey: 'nav.reservations' },
  { to: '/admin/resources', labelKey: 'nav.resources' },
  { to: '/admin/residents', labelKey: 'nav.residents' },
  { to: '/admin/settings', labelKey: 'nav.settings' },
];

/** Admin area: section tabs above the page (mockup admin-*). Every action is authorised in Postgres. */
export function AdminLayout() {
  const { t } = useTranslation('admin');

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <nav aria-label={t('nav.label')} className="-mx-1 overflow-x-auto">
        <ul className="flex gap-1 px-1">
          {SECTIONS.map(({ to, labelKey }) => (
            <li key={to}>
              <Link
                to={to}
                activeOptions={{ exact: to === '/admin' }}
                className="flex min-h-11 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-secondary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
              >
                {t(labelKey)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet />
    </div>
  );
}
