import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { useAuth } from '@/app/providers/auth/useAuth';
import { getCoursesByTeacher } from '@/entities/course/api/getCoursesByTeacher';
import { updateCourseStatus } from '@/entities/course/api/updateCourseStatus';
import { courseStatusClassMap, courseStatusLabelMap } from '@/entities/course/model/status';
import type { Course, CourseStatus } from '@/entities/course/model/types';
import { getFinalizedGachaCourseIds } from '@/features/gacha/api/getFinalizedGachaCourseIds';
import { routes } from '@/shared/config/routes';
import { isCourseStoryEnabled } from '@/shared/config/courseStory';
import { BackButton } from '@/shared/ui/BackButton';

const buildTeacherCourseLessonsRoute = (courseId: string) =>
  routes.teacherCourseLessons.replace(':courseId', courseId);

const buildTeacherGachaCardsRoute = (courseId: string) =>
  routes.teacherGachaCards.replace(':courseId', courseId);

const buildTeacherCourseGiftsRoute = (courseId: string) =>
  routes.teacherCourseGifts.replace(':courseId', courseId);

const buildTeacherCoursePreviewRoute = (courseId: string) =>
  routes.teacherCoursePreview.replace(':courseId', courseId);

export const TeacherCoursesPage = () => {
  const { user } = useAuth();
  const userId = user?.id;

  const [courses, setCourses] = useState<Course[]>([]);
  const [finalizedGachaCourseIds, setFinalizedGachaCourseIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [statusUpdatingCourseId, setStatusUpdatingCourseId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!userId) {
      return;
    }

    const loadCourses = async () => {
      try {
        const nextCourses = await getCoursesByTeacher(userId);
        const nextFinalizedGachaCourseIds = await getFinalizedGachaCourseIds(
          nextCourses.map((course) => course.id),
        );

        setErrorMessage('');
        setCourses(nextCourses);
        setFinalizedGachaCourseIds(new Set(nextFinalizedGachaCourseIds));
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Не удалось загрузить курсы';
        setErrorMessage(message);
      } finally {
        setIsLoading(false);
      }
    };

    void loadCourses();
  }, [userId]);

  const handleUpdateStatus = async (courseId: string, status: CourseStatus) => {
    if (status === 'published' && !finalizedGachaCourseIds.has(courseId)) {
      setErrorMessage('Сначала финализируйте коллекцию gacha для этого курса.');
      return;
    }

    setErrorMessage('');
    setStatusUpdatingCourseId(courseId);

    try {
      const updatedCourse = await updateCourseStatus({ courseId, status });

      setCourses((prevCourses) =>
        prevCourses.map((course) => (course.id === updatedCourse.id ? updatedCourse : course)),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось обновить статус курса';
      setErrorMessage(message);
    } finally {
      setStatusUpdatingCourseId(null);
    }
  };

  return (
    <AppLayout>
      <div className="flex h-full min-h-0 min-w-0 flex-col max-lg:overflow-y-auto">
        <div className="flex shrink-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-accent">Teacher panel</p>
            <h1 className="mt-2 break-words text-3xl font-bold text-text-primary">Мои курсы</h1>
            <p className="mt-2 break-words text-text-secondary">
              Создавай курсы и переходи к урокам, гаче и коллекции
            </p>
          </div>

          <div className="flex w-full min-w-0 flex-col gap-3 sm:w-auto sm:shrink-0 sm:flex-row sm:flex-wrap sm:items-center">
            <BackButton fallbackTo={routes.home} />
            <Link
              to={routes.teacherSubmissions}
              className="inline-flex min-h-11 w-full items-center justify-center break-words rounded-2xl bg-primary px-4 py-3 text-center font-medium text-white transition hover:opacity-90 sm:w-auto"
            >
              Проверка работ
            </Link>
            <Link
              to={routes.teacherCreateCourse}
              className="inline-flex min-h-11 w-full items-center justify-center break-words rounded-2xl bg-primary px-4 py-3 text-center font-medium text-white transition hover:opacity-90 sm:w-auto"
            >
              Создать курс
            </Link>
          </div>
        </div>

        <div className="mt-8 flex flex-col rounded-3xl border border-border bg-surface p-6 shadow-sm max-lg:flex-none lg:min-h-0 lg:flex-1">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold text-text-primary">Список курсов</h2>
            <p className="text-sm text-text-secondary">Всего: {courses.length}</p>
          </div>

          {errorMessage ? (
            <p className="mt-4 rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
              {errorMessage}
            </p>
          ) : null}

          {isLoading ? (
            <p className="mt-6 text-text-secondary">Загрузка...</p>
          ) : courses.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-border bg-background p-8 text-center">
              <p className="text-text-primary">У тебя пока нет курсов.</p>
              <p className="mt-2 text-sm text-text-secondary">
                Создай первый курс, чтобы позже добавить в него уроки и гача-карты
              </p>

              <Link
                to={routes.teacherCreateCourse}
                className="mt-6 inline-flex rounded-2xl bg-primary px-4 py-3 font-medium text-white transition hover:opacity-90"
              >
                Создать курс
              </Link>
            </div>
          ) : (
            <div className="mt-6 min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-auto lg:pr-2">
              <div className="grid gap-4 xl:grid-cols-2">
                {courses.map((course) => {
                  const isStatusUpdating = statusUpdatingCourseId === course.id;
                  const isGachaFinalized = finalizedGachaCourseIds.has(course.id);

                  return (
                    <div
                      key={course.id}
                      className="rounded-3xl border border-border bg-background p-5"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <h3 className="text-xl font-semibold text-text-primary">
                            {course.title}
                          </h3>

                          <p className="mt-2 text-sm text-text-secondary">
                            {course.description?.trim() || 'Без описания'}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${courseStatusClassMap[course.status]}`}
                        >
                          {courseStatusLabelMap[course.status]}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(course.id, 'draft')}
                          disabled={isStatusUpdating || course.status === 'draft'}
                          className="rounded-2xl border border-border bg-surface px-4 py-2 text-sm font-medium text-text-primary transition hover:bg-background disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          В черновик
                        </button>

                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(course.id, 'published')}
                          disabled={
                            isStatusUpdating || course.status === 'published' || !isGachaFinalized
                          }
                          title={
                            isGachaFinalized ? undefined : 'Сначала финализируйте коллекцию gacha'
                          }
                          className="rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Опубликовать
                        </button>

                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(course.id, 'archived')}
                          disabled={isStatusUpdating || course.status === 'archived'}
                          className="rounded-2xl border border-accent px-4 py-2 text-sm font-medium text-accent transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          В архив
                        </button>
                        <Link
                          to={routes.teacherEditCourse.replace(':courseId', course.id)}
                          className="rounded-2xl border border-border bg-surface px-4 py-3 text-center font-medium text-text-primary transition hover:bg-background"
                        >
                          Редактировать
                        </Link>
                      </div>

                      {!isGachaFinalized ? (
                        <p className="mt-3 text-sm text-accent">
                          Чтобы опубликовать курс, сначала финализируйте коллекцию gacha.
                        </p>
                      ) : null}

                      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Link
                          to={buildTeacherCoursePreviewRoute(course.id)}
                          className="rounded-2xl border border-primary bg-primary-light px-4 py-3 text-center font-medium text-text-primary transition hover:opacity-90"
                        >
                          Предпросмотр
                        </Link>

                        <Link
                          to={buildTeacherCourseLessonsRoute(course.id)}
                          className="rounded-2xl bg-primary px-4 py-3 text-center font-medium text-white transition hover:opacity-90"
                        >
                          Уроки
                        </Link>

                        <Link
                          to={buildTeacherGachaCardsRoute(course.id)}
                          className="rounded-2xl border border-border bg-surface px-4 py-3 text-center font-medium text-text-primary transition hover:bg-background"
                        >
                          Гача-карты
                        </Link>

                        {isCourseStoryEnabled(course.id) ? (
                          <Link
                            to={buildTeacherCourseGiftsRoute(course.id)}
                            className="rounded-2xl border border-border bg-surface px-4 py-3 text-center font-medium text-text-primary transition hover:bg-background"
                          >
                            Подарки ученикам
                          </Link>
                        ) : null}
                      </div>

                      <p className="mt-4 text-xs text-text-secondary">
                        Создан: {new Date(course.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
