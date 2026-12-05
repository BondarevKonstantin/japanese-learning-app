import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { useAuth } from '@/app/providers/auth/useAuth';
import { getCoursesByTeacher } from '@/entities/course/api/getCoursesByTeacher';
import { updateCourseStatus } from '@/entities/course/api/updateCourseStatus';
import type { Course, CourseStatus } from '@/entities/course/model/types';
import { getFinalizedGachaCourseIds } from '@/features/gacha/api/getFinalizedGachaCourseIds';
import {
  getTeacherPendingSubmissionCounts,
  type TeacherPendingSubmissionCounts,
} from '@/features/lesson-submission/api/getTeacherPendingSubmissionCounts';
import { routes } from '@/shared/config/routes';
import { TeacherCourseCard } from '@/pages/teacher/courses/ui/TeacherCourseCard';

const primaryActionClassName =
  'inline-flex min-h-11 w-full shrink-0 items-center justify-center break-words rounded-2xl bg-primary px-4 py-3 text-center font-medium text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-auto';

const pendingWorksLabel = (count: number): string => {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) {
    return 'непроверенная работа';
  }

  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'непроверенные работы';
  }

  return 'непроверенных работ';
};

const readErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
};

type CoursesView = {
  userId: string;
  requestId: number;
  courses: Course[];
  finalizedGachaCourseIds: readonly string[];
  errorMessage: string;
  hasLoaded: boolean;
};

type PendingCountsView = {
  userId: string;
  requestId: number;
  errorMessage: string;
  data: TeacherPendingSubmissionCounts | null;
};

const statusUpdateKey = (activeUserId: string, courseId: string) => `${activeUserId}:${courseId}`;

const ReviewIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    className="h-5 w-5"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="7" y="3" width="10" height="4" rx="1" />
    <path d="M8 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1" />
    <path d="M9 13l2 2 4-4" />
  </svg>
);

export const TeacherCoursesPage = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const [coursesRequestId, setCoursesRequestId] = useState(0);
  const [pendingCountsRequestId, setPendingCountsRequestId] = useState(0);
  const [coursesView, setCoursesView] = useState<CoursesView | null>(null);
  const [pendingCountsView, setPendingCountsView] = useState<PendingCountsView | null>(null);
  const updatingStatusKeysRef = useRef(new Set<string>());
  const [updatingStatusKeys, setUpdatingStatusKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  useEffect(() => {
    if (!userId) {
      return;
    }

    let cancelled = false;
    const activeUserId = userId;
    const activeRequestId = coursesRequestId;

    const loadCourses = async () => {
      try {
        const nextCourses = await getCoursesByTeacher(activeUserId);
        const nextFinalizedGachaCourseIds = await getFinalizedGachaCourseIds(
          nextCourses.map((course) => course.id),
        );

        if (cancelled) {
          return;
        }

        setCoursesView({
          userId: activeUserId,
          requestId: activeRequestId,
          courses: nextCourses,
          finalizedGachaCourseIds: nextFinalizedGachaCourseIds,
          errorMessage: '',
          hasLoaded: true,
        });
      } catch (error) {
        if (cancelled) {
          return;
        }

        setCoursesView({
          userId: activeUserId,
          requestId: activeRequestId,
          courses: [],
          finalizedGachaCourseIds: [],
          errorMessage: readErrorMessage(error, 'Не удалось загрузить курсы'),
          hasLoaded: false,
        });
      }
    };

    void loadCourses();

    return () => {
      cancelled = true;
    };
  }, [coursesRequestId, userId]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    let cancelled = false;
    const activeUserId = userId;
    const activeRequestId = pendingCountsRequestId;

    const loadPendingCounts = async () => {
      try {
        const result = await getTeacherPendingSubmissionCounts();

        if (cancelled) {
          return;
        }

        if (result.teacherId !== activeUserId) {
          setPendingCountsView({
            userId: activeUserId,
            requestId: activeRequestId,
            errorMessage: 'Не удалось загрузить количество работ для текущего преподавателя.',
            data: null,
          });
          return;
        }

        setPendingCountsView({
          userId: activeUserId,
          requestId: activeRequestId,
          errorMessage: '',
          data: result,
        });
      } catch (error) {
        if (cancelled) {
          return;
        }

        setPendingCountsView({
          userId: activeUserId,
          requestId: activeRequestId,
          errorMessage: readErrorMessage(error, 'Не удалось загрузить количество работ'),
          data: null,
        });
      }
    };

    void loadPendingCounts();

    return () => {
      cancelled = true;
    };
  }, [pendingCountsRequestId, userId]);

  const visibleCourses =
    userId && coursesView?.userId === userId && coursesView.requestId === coursesRequestId
      ? coursesView
      : null;
  const visibleCounts =
    userId &&
    pendingCountsView?.userId === userId &&
    pendingCountsView.requestId === pendingCountsRequestId
      ? pendingCountsView
      : null;
  const isCoursesLoading = Boolean(userId) && !visibleCourses;
  const courses = visibleCourses?.courses ?? [];
  const courseError = visibleCourses?.errorMessage ?? '';
  const hasLoadedCourses = visibleCourses?.hasLoaded ?? false;
  const finalizedGachaCourseIds = new Set(visibleCourses?.finalizedGachaCourseIds ?? []);
  const countsPhase = !visibleCounts
    ? 'loading'
    : visibleCounts.errorMessage
      ? 'error'
      : visibleCounts.data
        ? 'ready'
        : 'loading';
  const pendingTotal = countsPhase === 'ready' ? (visibleCounts?.data?.total ?? null) : null;

  const pendingCountForCourse = (courseId: string): number | null => {
    const counts = visibleCounts?.data?.countsByCourseId;

    if (!counts) {
      return null;
    }

    const count = counts[courseId.toLowerCase()];

    return typeof count === 'number' ? count : null;
  };

  const setCourseStatusUpdating = (key: string, isUpdating: boolean) => {
    if (isUpdating) {
      updatingStatusKeysRef.current.add(key);
    } else {
      updatingStatusKeysRef.current.delete(key);
    }

    setUpdatingStatusKeys(new Set(updatingStatusKeysRef.current));
  };

  const handleUpdateStatus = async (courseId: string, status: CourseStatus) => {
    if (!userId) {
      return;
    }

    const activeUserId = userId;
    const updateKey = statusUpdateKey(activeUserId, courseId);

    if (updatingStatusKeysRef.current.has(updateKey)) {
      return;
    }

    if (status === 'published' && !finalizedGachaCourseIds.has(courseId)) {
      setCoursesView((current) => {
        if (!current || current.userId !== activeUserId) {
          return current;
        }

        return {
          ...current,
          errorMessage: 'Сначала финализируйте коллекцию gacha для этого курса.',
        };
      });
      return;
    }

    setCourseStatusUpdating(updateKey, true);
    setCoursesView((current) => {
      if (!current || current.userId !== activeUserId) {
        return current;
      }

      return {
        ...current,
        errorMessage: '',
      };
    });

    try {
      const updatedCourse = await updateCourseStatus({ courseId, status });

      setCoursesView((current) => {
        if (!current || current.userId !== activeUserId) {
          return current;
        }

        if (!current.courses.some((course) => course.id === updatedCourse.id)) {
          return current;
        }

        return {
          ...current,
          errorMessage: '',
          courses: current.courses.map((course) =>
            course.id === updatedCourse.id ? updatedCourse : course,
          ),
        };
      });
    } catch (error) {
      setCoursesView((current) => {
        if (!current || current.userId !== activeUserId) {
          return current;
        }

        return {
          ...current,
          errorMessage: readErrorMessage(error, 'Не удалось обновить статус курса'),
        };
      });
    } finally {
      setCourseStatusUpdating(updateKey, false);
    }
  };

  const courseCountLabel = hasLoadedCourses
    ? `Всего: ${courses.length}`
    : isCoursesLoading
      ? 'Загрузка...'
      : 'Список недоступен';

  return (
    <AppLayout allowPageScroll>
      <div className="flex min-w-0 flex-col">
        <header className="min-w-0">
          <h1 className="break-words text-3xl font-bold text-text-primary">Учительская панель</h1>
          <p className="mt-2 break-words text-text-secondary">
            Управляй курсами и проверяй работы учеников
          </p>
        </header>

        <section
          aria-labelledby="teacher-review-heading"
          className="mt-6 min-w-0 rounded-3xl border border-primary/30 bg-primary-light/40 p-4 shadow-sm sm:p-5"
        >
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-primary/30 bg-surface text-primary">
                <ReviewIcon />
              </span>
              <div className="min-w-0">
                <h2
                  id="teacher-review-heading"
                  className="break-words text-xl font-semibold text-text-primary"
                >
                  Проверка работ
                </h2>
                <div aria-live="polite">
                  {countsPhase === 'loading' ? (
                    <p className="mt-1 break-words text-sm text-text-secondary">
                      Загрузка количества работ...
                    </p>
                  ) : null}
                  {countsPhase === 'error' ? (
                    <div className="mt-1">
                      <p className="break-words text-sm text-accent">
                        {visibleCounts?.errorMessage}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPendingCountsRequestId((current) => current + 1)}
                        className="mt-3 inline-flex min-h-11 items-center justify-center rounded-2xl border border-primary/40 bg-surface px-4 py-2 text-sm font-medium text-text-primary transition hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        Повторить
                      </button>
                      <p className="mt-2 break-words text-sm text-text-secondary">
                        Общая очередь доступна и без счётчика.
                      </p>
                    </div>
                  ) : null}
                  {countsPhase === 'ready' && pendingTotal !== null && pendingTotal > 0 ? (
                    <>
                      <p className="mt-1 break-words text-text-primary">
                        <span className="text-3xl font-bold text-primary tabular-nums">
                          {pendingTotal}
                        </span>{' '}
                        <span className="font-medium">{pendingWorksLabel(pendingTotal)}</span>
                      </p>
                      <p className="mt-1 break-words text-sm text-text-secondary">
                        Эти работы ждут проверки.
                      </p>
                    </>
                  ) : null}
                  {countsPhase === 'ready' && pendingTotal === 0 ? (
                    <>
                      <p className="mt-1 break-words font-medium text-text-primary">
                        Нет работ на проверке
                      </p>
                      <p className="mt-1 break-words text-sm text-text-secondary">
                        В очереди нет работ, которые ещё ждут проверки.
                      </p>
                    </>
                  ) : null}
                </div>
              </div>
            </div>

            <Link to={routes.teacherSubmissions} className={primaryActionClassName}>
              Перейти к проверке
            </Link>
          </div>
        </section>

        <div className="mt-8 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="break-words text-2xl font-bold text-text-primary">Мои курсы</h2>
            <p className="mt-1 break-words text-sm text-text-secondary">{courseCountLabel}</p>
          </div>
          <Link to={routes.teacherCreateCourse} className={primaryActionClassName}>
            Создать курс
          </Link>
        </div>

        {courseError ? (
          <div className="mt-4 rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
            <p className="break-words">{courseError}</p>
            {!hasLoadedCourses ? (
              <button
                type="button"
                onClick={() => setCoursesRequestId((current) => current + 1)}
                className="mt-3 inline-flex min-h-11 items-center justify-center rounded-2xl bg-primary px-4 py-2 font-medium text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Повторить
              </button>
            ) : null}
          </div>
        ) : null}

        {isCoursesLoading ? <p className="mt-4 text-text-secondary">Загрузка...</p> : null}

        {hasLoadedCourses && courses.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-dashed border-border bg-surface px-4 py-8 text-center">
            <p className="break-words text-text-primary">У тебя пока нет курсов.</p>
            <p className="mt-2 break-words text-sm text-text-secondary">
              Создай первый курс кнопкой «Создать курс», чтобы добавить уроки и проверять работы
              учеников.
            </p>
          </div>
        ) : null}

        {hasLoadedCourses && courses.length > 0 ? (
          <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
            {courses.map((course) => (
              <TeacherCourseCard
                key={course.id}
                course={course}
                isGachaFinalized={finalizedGachaCourseIds.has(course.id)}
                isStatusUpdating={Boolean(
                  userId && updatingStatusKeys.has(statusUpdateKey(userId, course.id)),
                )}
                pendingCount={pendingCountForCourse(course.id)}
                onStatusChange={(courseId, status) => {
                  void handleUpdateStatus(courseId, status);
                }}
              />
            ))}
          </div>
        ) : null}
      </div>
    </AppLayout>
  );
};
