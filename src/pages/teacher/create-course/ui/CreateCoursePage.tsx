import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { useAuth } from '@/app/providers/auth/useAuth';
import { createCourse } from '@/entities/course/api/createCourse';
import { routes } from '@/shared/config/routes';

export const CreateCoursePage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!user?.id) {
      setErrorMessage('Пользователь не найден');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      await createCourse({
        title: title.trim(),
        description,
        createdBy: user.id,
      });

      navigate(routes.teacherCourses);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось создать курс';
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppLayout allowPageScroll>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-accent">Teacher panel</p>
            <h1 className="mt-2 break-words text-3xl font-bold text-text-primary">Создание курса</h1>
            <p className="mt-2 break-words text-text-secondary">
              Создай новый курс, чтобы позже добавлять в него уроки и гача-карты
            </p>
          </div>

        </div>

        <div className="mt-8 w-full max-w-3xl rounded-3xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="break-words text-xl font-semibold text-text-primary">Новый курс</h2>

          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
            <label className="flex min-w-0 flex-col gap-2">
              <span className="break-words text-sm font-medium text-text-primary">Название</span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                placeholder="Например, Японский N5"
                required
              />
            </label>

            <label className="flex min-w-0 flex-col gap-2">
              <span className="break-words text-sm font-medium text-text-primary">Описание</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={6}
                className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                placeholder="Кратко опиши, о чем этот курс"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting || !title.trim()}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-primary px-5 py-3 font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isSubmitting ? 'Создание...' : 'Создать курс'}
              </button>
            </div>
          </form>

          {errorMessage ? (
            <p className="mt-4 break-words rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
              {errorMessage}
            </p>
          ) : null}
        </div>
      </div>
    </AppLayout>
  );
};
