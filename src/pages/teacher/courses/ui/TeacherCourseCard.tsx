import { useId } from 'react';
import { Link } from 'react-router-dom';
import { courseStatusClassMap, courseStatusLabelMap } from '@/entities/course/model/status';
import type { Course, CourseStatus } from '@/entities/course/model/types';
import { buildTeacherSubmissionsPath } from '@/features/lesson-submission/lib/teacherSubmissionsQuery';
import { isCourseStoryEnabled } from '@/shared/config/courseStory';
import { routes } from '@/shared/config/routes';

const courseStatuses = [
  'draft',
  'published',
  'archived',
] as const satisfies readonly CourseStatus[];

type TeacherCourseCardProps = {
  course: Course;
  isGachaFinalized: boolean;
  isStatusUpdating: boolean;
  pendingCount: number | null;
  onStatusChange: (courseId: string, status: CourseStatus) => void;
};

const isCourseStatus = (value: string): value is CourseStatus =>
  courseStatuses.some((status) => status === value);

const coursePath = (pattern: string, courseId: string) => pattern.replace(':courseId', courseId);

const EyeIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    className="h-4 w-4 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const PencilIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    className="h-4 w-4"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
  </svg>
);

const primaryActionClassName =
  'inline-flex min-h-11 min-w-0 items-center justify-center break-words whitespace-normal rounded-2xl bg-primary px-3 py-2 text-center text-sm font-medium leading-5 text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

const secondaryActionClassName =
  'inline-flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-2 break-words whitespace-normal rounded-2xl border border-border bg-background px-3 py-2 text-center text-sm font-medium leading-5 text-text-primary transition hover:border-primary/30 hover:bg-primary-light/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export const TeacherCourseCard = ({
  course,
  isGachaFinalized,
  isStatusUpdating,
  pendingCount,
  onStatusChange,
}: TeacherCourseCardProps) => {
  const selectId = useId();
  const publishHintId = useId();
  const publicationBlocked = !isGachaFinalized;
  const showPendingCount = typeof pendingCount === 'number' && pendingCount > 0;
  const submissionsPath = buildTeacherSubmissionsPath(routes.teacherSubmissions, {
    courseId: course.id,
    lessonId: null,
    status: 'submitted',
    page: 1,
  });
  const createdAtLabel = new Date(course.created_at).toLocaleDateString();

  return (
    <article className="@container flex h-full min-w-0 flex-col rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex min-w-0 flex-col gap-3 @md:flex-row @md:items-start @md:justify-between">
        <div className="min-w-0 @md:flex-1">
          <h3 className="break-words text-lg font-semibold leading-snug text-text-primary">
            {course.title}
          </h3>
          <p className="mt-1 break-words text-sm leading-5 text-text-secondary">
            {course.description?.trim() || 'Без описания'}
          </p>
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 @md:w-auto @md:shrink-0">
          <label htmlFor={selectId} className="min-w-0 flex-1 @md:flex-none">
            <span className="sr-only">Статус курса {course.title}</span>
            <select
              id={selectId}
              value={course.status}
              disabled={isStatusUpdating}
              aria-busy={isStatusUpdating}
              aria-describedby={publicationBlocked ? publishHintId : undefined}
              onChange={(event) => {
                const nextStatus = event.target.value;

                if (
                  !isCourseStatus(nextStatus) ||
                  nextStatus === course.status ||
                  isStatusUpdating
                ) {
                  return;
                }

                onStatusChange(course.id, nextStatus);
              }}
              className={`min-h-11 w-full min-w-0 cursor-pointer rounded-xl border px-3 text-base font-medium outline-none transition focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60 @md:w-44 ${courseStatusClassMap[course.status]}`}
            >
              {courseStatuses.map((status) => (
                <option
                  key={status}
                  value={status}
                  disabled={
                    status === 'published' && publicationBlocked && course.status !== 'published'
                  }
                >
                  {courseStatusLabelMap[status]}
                </option>
              ))}
            </select>
          </label>

          <Link
            to={coursePath(routes.teacherEditCourse, course.id)}
            aria-label={`Редактировать курс ${course.title}`}
            title="Редактировать"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-text-primary transition hover:border-primary/30 hover:bg-primary-light/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <PencilIcon />
          </Link>
        </div>
      </div>

      {publicationBlocked ? (
        <p id={publishHintId} className="mt-3 break-words text-sm text-accent">
          Чтобы опубликовать курс, сначала финализируйте коллекцию gacha.
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-2 @sm:grid-cols-2">
        <Link
          to={coursePath(routes.teacherCourseLessons, course.id)}
          className={primaryActionClassName}
        >
          Уроки курса
        </Link>
        <Link
          to={submissionsPath}
          className={`${secondaryActionClassName} ${showPendingCount ? 'border-primary/40' : ''}`}
        >
          <span>Проверка работ</span>
          {showPendingCount ? (
            <span className="inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-white">
              {pendingCount}
            </span>
          ) : null}
        </Link>
        <Link
          to={coursePath(routes.teacherGachaCards, course.id)}
          className={secondaryActionClassName}
        >
          Гача-карты
        </Link>
        {isCourseStoryEnabled(course.id) ? (
          <Link
            to={coursePath(routes.teacherCourseGifts, course.id)}
            className={secondaryActionClassName}
          >
            Подарки ученикам
          </Link>
        ) : null}
      </div>

      <div className="mt-4 flex min-w-0 flex-1 flex-col justify-end">
        <div className="flex min-w-0 flex-col gap-1 border-t border-border pt-3 @sm:flex-row @sm:items-center @sm:justify-between">
          <Link
            to={coursePath(routes.teacherCoursePreview, course.id)}
            className="inline-flex min-h-11 min-w-0 items-center gap-2 break-words text-sm font-medium text-text-secondary transition hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <EyeIcon />
            Предпросмотр
          </Link>
          <p className="break-words text-xs text-text-secondary">Создан: {createdAtLabel}</p>
        </div>
      </div>
    </article>
  );
};
