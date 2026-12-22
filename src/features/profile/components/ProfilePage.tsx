import { useMutation } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormAlert } from '@/components/ui/form-alert';
import { signOut, useAccount } from '@/features/auth/api';

/**
 * Own account and sign-out (FR-PROF-001, FR-AUTH-004). Editing, language, theme and data export
 * follow in the profile phase.
 */
export function ProfilePage() {
  const { t } = useTranslation(['profile', 'common']);
  const { data: account } = useAccount();
  const signOutMutation = useMutation({ mutationFn: signOut });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('profile:title')}</h1>
      {account ? (
        <Card>
          <dl className="grid gap-4 sm:grid-cols-[auto_1fr] sm:gap-x-6">
            <dt className="text-sm text-muted-foreground">{t('profile:fullName')}</dt>
            <dd className="-mt-3 font-medium sm:mt-0">{account.fullName}</dd>
            <dt className="text-sm text-muted-foreground">{t('profile:email')}</dt>
            <dd className="-mt-3 font-medium break-all sm:mt-0">{account.email}</dd>
            {account.apartmentCode ? (
              <>
                <dt className="text-sm text-muted-foreground">{t('profile:apartmentCode')}</dt>
                <dd className="-mt-3 font-medium sm:mt-0">{account.apartmentCode}</dd>
              </>
            ) : null}
          </dl>
        </Card>
      ) : null}
      {signOutMutation.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
      <Button
        variant="outline"
        size="lg"
        className="self-start"
        disabled={signOutMutation.isPending}
        onClick={() => signOutMutation.mutate()}
      >
        <LogOut aria-hidden />
        {t('common:actions.signOut')}
      </Button>
    </div>
  );
}
