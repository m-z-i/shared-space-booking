import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { signInWithProvider } from '../api';
import { OAUTH_PROVIDERS } from '../model';
import { ProviderIcon } from './ProviderIcon';

/** Login page: social providers. FR-AUTH-001 (e-mail + password, FR-AUTH-007, is not built yet) */
export function LoginPage() {
  const { t } = useTranslation(['auth', 'common']);
  const oauth = useMutation({ mutationFn: signInWithProvider });

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-8">
      <header className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight">{t('auth:title')}</h1>
        <p className="text-muted-foreground">{t('auth:subtitle')}</p>
      </header>

      <Card>
        <div className="flex flex-col gap-3">
          {OAUTH_PROVIDERS.map((provider) => (
            <Button
              key={provider.id}
              variant="outline"
              size="lg"
              disabled={oauth.isPending}
              onClick={() => oauth.mutate(provider.id)}
            >
              <ProviderIcon provider={provider.id} />
              {t('auth:continueWith', { provider: provider.label })}
            </Button>
          ))}
        </div>

        {oauth.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t('common:states.error')}
          </p>
        ) : null}
      </Card>

      <p className="text-center text-sm text-muted-foreground">{t('auth:residentsOnly')}</p>
    </div>
  );
}
