import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { AppLayout } from '@/app/layouts/AppLayout';
import { useAuth } from '@/app/providers/auth/useAuth';
import type { LessonSubmissionStatus } from '@/entities/lesson-submission/model/types';
import {
  getTeacherSubmissions,
  type GetTeacherSubmissionsResult,
  type TeacherSubmissionCourseOption,
  type TeacherSubmissionLessonOption,
} from '@/features/lesson-submission/api/getTeacherSubmissions';
import { getStudentDisplayName } from '@/features/lesson-submission/lib/getStudentDisplayName';
import {
  buildTeacherLessonSubmissionReviewPath,
  buildTeacherSubmissionReviewLinkState,
  changeTeacherSubmissionsCourse,
  changeTeacherSubmissionsLesson,
  changeTeacherSubmissionsPage,
  changeTeacherSubmissionsStatus,
  isCanonicalTeacherSubmissionsSearch,
  parseTeacherSubmissionsSearchParams,
  resolveTeacherSubmissionsEmptyState,
  serializeTeacherSubmissionsSearchParams,
  type TeacherSubmissionStatusFilter,
  type TeacherSubmissionsEmptyState,
  type TeacherSubmissionsQuery,
} from '@/features/lesson-submission/lib/teacherSubmissionsQuery';
import { routes } from '@/shared/config/routes';
import { BackButton } from '@/shared/ui/BackButton';

const submissionStatusLabel: Record<LessonSubmissionStatus, string> = {
  submitted: 'На проверке',
  reviewed: 'Проверено',
};

const statusFilterOptions: { value: TeacherSubmissionStatusFilter; label: string }[] = [
  { value: 'submitted', label: 'На проверке' },
  { value: 'reviewed', label: 'Проверенные' },
  { value: 'all', label: 'Все' },
];

const emptyStateCopy: Record<TeacherSubmissionsEmptyState, string> = {
  'no-courses': 'У тебя пока нет курсов. Когда появится курс, работы учеников соберутся здесь.',
  'no-submissions': 'Пока нет отправленных работ.',
  'no-pending': 'Непроверенных работ нет.',
  'no-filter-results': 'Нет работ по выбранным фильтрам.',
};

const selectClassName =
  'min-h-11 w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light disabled:cursor-not-allowed disabled:opacity-60';

type CatalogState = {
  userId: string;
  courses: TeacherSubmissionCourseOption[];
  lessons: TeacherSubmissionLessonOption[];
  lessonsCourseId: string | null;
};

type ViewState = {
  userId: string;
  queryKey: string;
  requestId: number;
  errorMessage: string;
  data: GetTeacherSubmissionsResult | null;
};

const readErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Не удалось загрузить работы';
};

const formatDateTime = (value: string | null): string | null => {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleString();
};

const displayTitle = (value: string): string => {
  const title = value.trim();

  return title || 'Без названия';
};

export const TeacherSubmissionsPage = () => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [searchParams, setSearchParams] = useSearchParams();
  const [requestId, setRequestId] = useState(0);
  const [viewState, setViewState] = useState<ViewState | null>(null);
  const [catalog, setCatalog] = useState<CatalogState | null>(null);
  const viewStateRef = useRef<ViewState | null>(null);

  const parsedQuery = useMemo(
    () => parseTeacherSubmissionsSearchParams(searchParams),
    [searchParams],
  );
  const queryKey = serializeTeacherSubmissionsSearchParams(parsedQuery);

  useEffect(() => {
    if (!userId) {
      return;
    }

    const commitView = (next: ViewState) => {
      viewStateRef.current = next;
      setViewState(next);
    };
    const activeUserId = userId;
    const activeRequestId = requestId;
    const activeSearchParams = searchParams;
    const parsed = parseTeacherSubmissionsSearchParams(activeSearchParams);
    const parsedKey = serializeTeacherSubmissionsSearchParams(parsed);
    const cached = viewStateRef.current;

    // The same requestId is not a cache. This only skips the extra effect run after
    // replace() writes the canonical URL for the request that just finished.
    if (
      cached?.data &&
      cached.userId === activeUserId &&
      cached.requestId === activeRequestId &&
      cached.queryKey === parsedKey &&
      isCanonicalTeacherSubmissionsSearch(activeSearchParams, parsed)
    ) {
      return;
    }

    let cancelled = false;

    const loadSubmissions = async () => {
      try {
        const result = await getTeacherSubmissions(parsed);

        if (cancelled) {
          return;
        }

        if (result.teacherId !== activeUserId) {
          commitView({
            userId: activeUserId,
            queryKey: parsedKey,
            requestId: activeRequestId,
            errorMessage: 'Не удалось загрузить работы для текущего преподавателя.',
            data: null,
          });
          return;
        }

        const appliedKey = serializeTeacherSubmissionsSearchParams(result.applied);
        const nextView = {
          userId: activeUserId,
          queryKey: appliedKey,
          requestId: activeRequestId,
          errorMessage: '',
          data: result,
        };

        commitView(nextView);
        setCatalog({
          userId: activeUserId,
          courses: result.courses,
          lessons: result.lessons,
          lessonsCourseId: result.applied.courseId,
        });

        if (!isCanonicalTeacherSubmissionsSearch(activeSearchParams, result.applied)) {
          setSearchParams(new URLSearchParams(appliedKey), { replace: true });
        }
      } catch (error) {
        if (cancelled) {
          return;
        }

        commitView({
          userId: activeUserId,
          queryKey: parsedKey,
          requestId: activeRequestId,
          errorMessage: readErrorMessage(error),
          data: null,
        });
      }
    };

    void loadSubmissions();

    return () => {
      cancelled = true;
    };
  }, [requestId, searchParams, setSearchParams, userId]);

  const matchingView =
    viewState?.userId === userId &&
    viewState.queryKey === queryKey &&
    viewState.requestId === requestId
      ? viewState
      : null;
  const phase = matchingView?.errorMessage ? 'error' : matchingView?.data ? 'ready' : 'loading';
  const readyData = phase === 'ready' ? (matchingView?.data ?? null) : null;
  const visibleCatalog = catalog?.userId === userId ? catalog : null;
  const courseOptions = visibleCatalog?.courses ?? [];
  const lessonOptions =
    visibleCatalog && visibleCatalog.lessonsCourseId === parsedQuery.courseId
      ? visibleCatalog.lessons
      : [];
  const selectedCourseId = courseOptions.some((course) => course.id === parsedQuery.courseId)
    ? parsedQuery.courseId
    : '';
  const selectedLessonId = lessonOptions.some((lesson) => lesson.id === parsedQuery.lessonId)
    ? parsedQuery.lessonId
    : '';

  const pushQuery = (next: TeacherSubmissionsQuery) => {
    const nextKey = serializeTeacherSubmissionsSearchParams(next);

    if (nextKey !== queryKey) {
      setRequestId((current) => current + 1);
    }

    setSearchParams(new URLSearchParams(nextKey));
  };

  const reload = () => {
    setRequestId((current) => current + 1);
  };

  const emptyState = readyData
    ? resolveTeacherSubmissionsEmptyState({
        hasCourses: readyData.courses.length > 0,
        courseId: readyData.applied.courseId,
        lessonId: readyData.applied.lessonId,
        status: readyData.applied.status,
        submittedCount: readyData.submittedCount,
        reviewedCount: readyData.reviewedCount,
      })
    : null;
  const pageCount = readyData ? Math.max(1, Math.ceil(readyData.total / readyData.pageSize)) : 1;
  const rangeStart =
    readyData && readyData.total > 0 ? (readyData.page - 1) * readyData.pageSize + 1 : 0;
  const rangeEnd = readyData ? Math.min(readyData.page * readyData.pageSize, readyData.total) : 0;

  return (
    <AppLayout allowPageScroll>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-accent">Teacher panel</p>
            <h1 className="mt-2 break-words text-3xl font-bold text-text-primary">
              Проверка работ
            </h1>
            <p className="mt-2 break-words text-text-secondary">
              Домашние задания учеников по твоим курсам
            </p>
          </div>

          <div className="flex w-full min-w-0 flex-col gap-3 sm:w-auto sm:shrink-0 sm:flex-row sm:flex-wrap sm:items-center">
            <BackButton fallbackTo={routes.teacherCourses} label="К учительской панели" />
            <button
              type="button"
              onClick={reload}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-border bg-surface px-4 py-3 text-center font-medium text-text-primary transition hover:bg-background sm:w-auto"
            >
              Обновить
            </button>
          </div>
        </div>

        {phase === 'loading' && courseOptions.length === 0 ? (
          <p className="mt-8 text-text-secondary">Загрузка...</p>
        ) : null}

        {phase === 'error' ? (
          <div className="mt-8 rounded-3xl border border-accent bg-secondary px-4 py-4 text-sm text-accent">
            <p>{matchingView?.errorMessage}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-2xl bg-primary px-4 py-2 font-medium text-white transition hover:opacity-90"
            >
              Повторить
            </button>
          </div>
        ) : null}

        {readyData && readyData.courses.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-border bg-surface p-8 text-center">
            <p className="text-text-primary">{emptyStateCopy['no-courses']}</p>
            <Link
              to={routes.teacherCreateCourse}
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-2xl bg-primary px-4 py-3 font-medium text-white transition hover:opacity-90"
            >
              Создать курс
            </Link>
          </div>
        ) : null}

        {courseOptions.length > 0 && !(readyData && readyData.courses.length === 0) ? (
          <div className="mt-8 rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-6">
            {readyData ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <p className="rounded-full border border-accent bg-secondary px-3 py-1 text-sm text-accent">
                  На проверке: <span className="font-semibold">{readyData.submittedCount}</span>
                </p>
                <p className="rounded-full border border-border bg-background px-3 py-1 text-sm text-text-secondary">
                  Проверено:{' '}
                  <span className="font-semibold text-text-primary">{readyData.reviewedCount}</span>
                </p>
              </div>
            ) : null}

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-2" htmlFor="teacher-submissions-course">
                <span className="text-sm font-medium text-text-primary">Курс</span>
                <select
                  id="teacher-submissions-course"
                  value={selectedCourseId ?? ''}
                  onChange={(event) => {
                    pushQuery(
                      changeTeacherSubmissionsCourse(parsedQuery, event.target.value || null),
                    );
                  }}
                  className={selectClassName}
                >
                  <option value="">Все курсы</option>
                  {courseOptions.map((course) => (
                    <option key={course.id} value={course.id}>
                      {displayTitle(course.title)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex min-w-0 flex-col gap-2" htmlFor="teacher-submissions-lesson">
                <span className="text-sm font-medium text-text-primary">Урок</span>
                <select
                  id="teacher-submissions-lesson"
                  value={selectedLessonId ?? ''}
                  disabled={!selectedCourseId}
                  onChange={(event) => {
                    pushQuery(
                      changeTeacherSubmissionsLesson(parsedQuery, event.target.value || null),
                    );
                  }}
                  className={selectClassName}
                >
                  <option value="">
                    {!selectedCourseId
                      ? 'Сначала выбери курс'
                      : phase === 'loading' && lessonOptions.length === 0
                        ? 'Загрузка уроков...'
                        : 'Все уроки'}
                  </option>
                  {lessonOptions.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {displayTitle(lesson.title)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4" role="group" aria-label="Статус работ">
              <p className="text-sm font-medium text-text-primary">Статус</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {statusFilterOptions.map((option) => {
                  const isSelected = parsedQuery.status === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        pushQuery(changeTeacherSubmissionsStatus(parsedQuery, option.value));
                      }}
                      className={`inline-flex min-h-11 items-center justify-center rounded-2xl px-4 py-2 text-center text-sm font-medium transition ${
                        isSelected
                          ? 'bg-primary text-white'
                          : 'border border-border bg-background text-text-primary hover:bg-surface'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6" aria-busy={phase === 'loading'}>
              {phase === 'loading' ? <p className="text-text-secondary">Загрузка...</p> : null}

              {readyData && emptyState && emptyState !== 'no-courses' ? (
                <p className="text-text-secondary">{emptyStateCopy[emptyState]}</p>
              ) : null}

              {readyData && readyData.items.length > 0 ? (
                <>
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="text-lg font-semibold text-text-primary">Работы</h2>
                    <p className="text-sm text-text-secondary">
                      {rangeStart}–{rangeEnd} из {readyData.total}
                    </p>
                  </div>
                  <ul className="mt-2 divide-y divide-border">
                    {readyData.items.map((submission) => {
                      const reviewPath = buildTeacherLessonSubmissionReviewPath(
                        routes.teacherLessonSubmissionReview,
                        submission.course_id,
                        submission.lesson_id,
                        submission.id,
                      );
                      const submittedAt = formatDateTime(submission.submitted_at);
                      const reviewedAt = formatDateTime(submission.reviewed_at);

                      return (
                        <li
                          key={submission.id}
                          className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="break-words font-semibold text-text-primary">
                                {getStudentDisplayName(submission.student_profile)}
                              </p>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                  submission.status === 'reviewed'
                                    ? 'border-primary bg-primary-light text-text-primary'
                                    : 'border-accent bg-secondary text-accent'
                                }`}
                              >
                                {submissionStatusLabel[submission.status]}
                              </span>
                            </div>
                            <p className="mt-1 break-words text-sm text-text-secondary">
                              {displayTitle(submission.course_title)}
                              <span aria-hidden="true"> · </span>
                              {displayTitle(submission.lesson_title)}
                            </p>
                            <p className="mt-1 break-words text-sm text-text-secondary">
                              Отправлено: {submittedAt ?? '—'}
                              {reviewedAt ? ` · Проверено: ${reviewedAt}` : ''}
                            </p>
                          </div>

                          {reviewPath ? (
                            <Link
                              to={reviewPath}
                              state={buildTeacherSubmissionReviewLinkState(readyData.applied)}
                              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-2xl bg-primary px-4 py-2.5 text-center font-medium text-white transition hover:opacity-90 sm:w-auto"
                            >
                              {submission.status === 'reviewed' ? 'Посмотреть' : 'Проверить'}
                            </Link>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : null}

              {readyData && readyData.total > readyData.pageSize ? (
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-text-secondary">
                    Страница {readyData.page} из {pageCount}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <button
                      type="button"
                      disabled={readyData.page <= 1}
                      onClick={() => {
                        pushQuery(changeTeacherSubmissionsPage(parsedQuery, readyData.page - 1));
                      }}
                      className="inline-flex min-h-11 items-center justify-center rounded-2xl border border-border bg-background px-4 py-2 text-sm font-medium text-text-primary transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Назад
                    </button>
                    <button
                      type="button"
                      disabled={readyData.page >= pageCount}
                      onClick={() => {
                        pushQuery(changeTeacherSubmissionsPage(parsedQuery, readyData.page + 1));
                      }}
                      className="inline-flex min-h-11 items-center justify-center rounded-2xl border border-border bg-background px-4 py-2 text-sm font-medium text-text-primary transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Дальше
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </AppLayout>
  );
};
