import { useState } from 'react';
import { useNavigate } from 'react-router';
import { registerUser } from '@/features/auth-by-email/model/registerUser';
import { getAuthErrorMessage } from '@/features/auth-by-email/lib/getAuthErrorMessage';
import { AppLayout } from '@/app/layouts/AppLayout';
import { routes } from '@/shared/config/routes';

export const RegisterPage = () => {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setErrorMessage('');
    setSuccessMessage('');
    setIsLoading(true);

    try {
      const authData = await registerUser({
        email,
        password,
        displayName,
      });

      if (authData.session) {
        navigate(routes.courses, { replace: true });
        return;
      }

      setSuccessMessage('Регистрация прошла успешно. Проверьте почту и подтвердите email.');
      setDisplayName('');
      setEmail('');
      setPassword('');
    } catch (error) {
      console.error('Registration failed', error);
      setErrorMessage(getAuthErrorMessage(error, 'signup'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AppLayout allowPageScroll>
      <div className="flex min-h-[calc(100dvh-4px-2rem)] flex-col sm:min-h-[calc(100dvh-4px-3rem)]">
        <div className="mx-auto my-auto w-full min-w-0 max-w-md rounded-3xl border border-border bg-surface p-8 shadow-sm">
          <div className="text-center">
            <p className="text-sm font-medium text-accent">Japanese Learning</p>
            <h1 className="mt-2 break-words text-3xl font-bold text-text-primary">Регистрация</h1>
            <p className="mt-2 break-words text-sm text-text-secondary">
              Тестовая страница регистрации пользователя
            </p>
          </div>

          <form className="mt-8 flex flex-col gap-5" onSubmit={handleSubmit}>
            <label className="flex min-w-0 flex-col gap-2">
              <span className="break-words text-sm font-medium text-text-primary">Имя</span>
              <input
                type="text"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                placeholder="Например, Anna"
              />
            </label>

            <label className="flex min-w-0 flex-col gap-2">
              <span className="break-words text-sm font-medium text-text-primary">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                placeholder="email@example.com"
                required
              />
            </label>

            <label className="flex min-w-0 flex-col gap-2">
              <span className="break-words text-sm font-medium text-text-primary">Пароль</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                placeholder="Минимум 6 символов"
                required
              />
            </label>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-primary px-4 py-3 font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? 'Регистрация...' : 'Зарегистрироваться'}
            </button>
          </form>

          {errorMessage ? (
            <p className="mt-5 break-words rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
              {errorMessage}
            </p>
          ) : null}

          {successMessage ? (
            <p className="mt-5 break-words rounded-2xl border border-primary bg-primary-light px-4 py-3 text-sm text-text-primary">
              {successMessage}
            </p>
          ) : null}
        </div>
      </div>
    </AppLayout>
  );
};
