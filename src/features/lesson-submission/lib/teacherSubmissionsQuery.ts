import type { LessonSubmissionStatus } from '@/entities/lesson-submission/model/types';

export const TEACHER_SUBMISSIONS_PAGE_SIZE = 30;

export const TEACHER_SUBMISSIONS_MAX_PAGE = 10_000;

export const teacherSubmissionReviewReturnKey = 'teacherSubmissionReviewReturn';

const teacherSubmissionReviewSource = 'teacher-submissions';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TeacherSubmissionStatusFilter = LessonSubmissionStatus | 'all';

export type TeacherSubmissionsQuery = {
  courseId: string | null;
  lessonId: string | null;
  status: TeacherSubmissionStatusFilter;
  page: number;
};

export type TeacherSubmissionsEmptyState =
  'no-courses' | 'no-submissions' | 'no-pending' | 'no-filter-results';

const statusFilters: readonly TeacherSubmissionStatusFilter[] = ['submitted', 'reviewed', 'all'];

const returnStateKeys = ['source', 'courseId', 'lessonId', 'status', 'page'] as const;

export const isUuid = (value: string): boolean => uuidPattern.test(value);

const isStatusFilter = (value: unknown): value is TeacherSubmissionStatusFilter =>
  statusFilters.some((status) => status === value);

const readUuidParam = (value: string | null): string | null => {
  if (!value || !isUuid(value)) {
    return null;
  }

  return value.toLowerCase();
};

export const parseTeacherSubmissionsPage = (value: string | null): number => {
  if (value === null || value.trim() === '') {
    return 1;
  }

  if (!/^[1-9]\d*$/.test(value)) {
    return 1;
  }

  const page = Number(value);

  if (!Number.isSafeInteger(page) || page < 1) {
    return 1;
  }

  return Math.min(page, TEACHER_SUBMISSIONS_MAX_PAGE);
};

export const parseTeacherSubmissionsSearchParams = (
  params: URLSearchParams,
): TeacherSubmissionsQuery => {
  const courseId = readUuidParam(params.get('courseId'));
  const statusParam = params.get('status');
  const status = isStatusFilter(statusParam) ? statusParam : 'submitted';

  return {
    courseId,
    lessonId: courseId ? readUuidParam(params.get('lessonId')) : null,
    status,
    page: parseTeacherSubmissionsPage(params.get('page')),
  };
};

export const serializeTeacherSubmissionsSearchParams = (query: TeacherSubmissionsQuery): string => {
  const params = new URLSearchParams();

  if (query.courseId) {
    params.set('courseId', query.courseId);
  }

  if (query.courseId && query.lessonId) {
    params.set('lessonId', query.lessonId);
  }

  if (query.status !== 'submitted') {
    params.set('status', query.status);
  }

  if (query.page > 1) {
    params.set('page', String(query.page));
  }

  return params.toString();
};

const normalizeSearchParams = (params: URLSearchParams): string => {
  const entries = [...params.entries()].sort((left, right) => {
    const keyOrder = left[0].localeCompare(right[0]);

    return keyOrder === 0 ? left[1].localeCompare(right[1]) : keyOrder;
  });
  const normalized = new URLSearchParams();

  for (const [key, value] of entries) {
    normalized.append(key, value);
  }

  return normalized.toString();
};

export const isCanonicalTeacherSubmissionsSearch = (
  params: URLSearchParams,
  query: TeacherSubmissionsQuery,
): boolean => {
  const canonical = new URLSearchParams(serializeTeacherSubmissionsSearchParams(query));

  return normalizeSearchParams(params) === normalizeSearchParams(canonical);
};

export const buildTeacherSubmissionsPath = (
  pathname: string,
  query: TeacherSubmissionsQuery,
): string => {
  const search = serializeTeacherSubmissionsSearchParams(query);

  return search ? `${pathname}?${search}` : pathname;
};

export const resolveTeacherSubmissionsQuery = (
  query: TeacherSubmissionsQuery,
  ownedCourseIds: ReadonlySet<string>,
  lessonIdsForCourse: ReadonlySet<string>,
): TeacherSubmissionsQuery => {
  const courseId = query.courseId && ownedCourseIds.has(query.courseId) ? query.courseId : null;
  const lessonId =
    courseId && query.lessonId && lessonIdsForCourse.has(query.lessonId) ? query.lessonId : null;

  return {
    courseId,
    lessonId,
    status: query.status,
    page: query.page,
  };
};

export const submissionQueueScopeCourseIds = (
  ownedCourseIds: readonly string[],
  courseId: string | null,
): string[] => {
  if (!courseId) {
    return [...ownedCourseIds];
  }

  return ownedCourseIds.includes(courseId) ? [courseId] : [];
};

export const clampTeacherSubmissionsPage = (
  page: number,
  total: number,
  pageSize: number,
): number => {
  if (total <= 0 || pageSize <= 0) {
    return 1;
  }

  const pageCount = Math.ceil(total / pageSize);
  const normalizedPage = Number.isInteger(page) && page > 0 ? page : 1;

  return Math.min(normalizedPage, pageCount);
};

export const changeTeacherSubmissionsCourse = (
  query: TeacherSubmissionsQuery,
  courseId: string | null,
): TeacherSubmissionsQuery => ({
  courseId,
  lessonId: null,
  status: query.status,
  page: 1,
});

export const changeTeacherSubmissionsLesson = (
  query: TeacherSubmissionsQuery,
  lessonId: string | null,
): TeacherSubmissionsQuery => ({
  ...query,
  lessonId: query.courseId ? lessonId : null,
  page: 1,
});

export const changeTeacherSubmissionsStatus = (
  query: TeacherSubmissionsQuery,
  status: TeacherSubmissionStatusFilter,
): TeacherSubmissionsQuery => ({
  ...query,
  status,
  page: 1,
});

export const changeTeacherSubmissionsPage = (
  query: TeacherSubmissionsQuery,
  page: number,
): TeacherSubmissionsQuery => ({
  ...query,
  page,
});

export const resolveTeacherSubmissionsEmptyState = (input: {
  hasCourses: boolean;
  courseId: string | null;
  lessonId: string | null;
  status: TeacherSubmissionStatusFilter;
  submittedCount: number;
  reviewedCount: number;
}): TeacherSubmissionsEmptyState | null => {
  if (!input.hasCourses) {
    return 'no-courses';
  }

  const visibleCount =
    input.status === 'all'
      ? input.submittedCount + input.reviewedCount
      : input.status === 'submitted'
        ? input.submittedCount
        : input.reviewedCount;

  if (visibleCount > 0) {
    return null;
  }

  if (input.status === 'submitted' && input.reviewedCount > 0) {
    return 'no-pending';
  }

  if (!input.courseId && !input.lessonId && input.submittedCount + input.reviewedCount === 0) {
    return 'no-submissions';
  }

  return 'no-filter-results';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNullableUuid = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && isUuid(value));

export const parseTeacherSubmissionReviewReturn = (
  state: unknown,
): TeacherSubmissionsQuery | null => {
  if (!isRecord(state) || !(teacherSubmissionReviewReturnKey in state)) {
    return null;
  }

  const value = state[teacherSubmissionReviewReturnKey];

  if (!isRecord(value)) {
    return null;
  }

  const keys = Object.keys(value);

  if (
    keys.length !== returnStateKeys.length ||
    returnStateKeys.some((key) => !keys.includes(key))
  ) {
    return null;
  }

  if (value.source !== teacherSubmissionReviewSource) {
    return null;
  }

  if (!isNullableUuid(value.courseId) || !isNullableUuid(value.lessonId)) {
    return null;
  }

  const courseId = value.courseId ? value.courseId.toLowerCase() : null;
  const lessonId = value.lessonId ? value.lessonId.toLowerCase() : null;

  if (lessonId && !courseId) {
    return null;
  }

  if (!isStatusFilter(value.status)) {
    return null;
  }

  if (
    typeof value.page !== 'number' ||
    !Number.isInteger(value.page) ||
    value.page < 1 ||
    value.page > TEACHER_SUBMISSIONS_MAX_PAGE
  ) {
    return null;
  }

  return {
    courseId,
    lessonId,
    status: value.status,
    page: value.page,
  };
};

export const buildTeacherSubmissionReviewLinkState = (query: TeacherSubmissionsQuery) => ({
  [teacherSubmissionReviewReturnKey]: {
    source: teacherSubmissionReviewSource,
    courseId: query.courseId,
    lessonId: query.lessonId,
    status: query.status,
    page: query.page,
  },
});

export const buildTeacherLessonSubmissionReviewPath = (
  pattern: string,
  courseId: string,
  lessonId: string,
  submissionId: string,
): string | null => {
  if (![courseId, lessonId, submissionId].every((value) => isUuid(value))) {
    return null;
  }

  if (
    !pattern.includes(':courseId') ||
    !pattern.includes(':lessonId') ||
    !pattern.includes(':submissionId')
  ) {
    return null;
  }

  return pattern
    .replace(':courseId', courseId)
    .replace(':lessonId', lessonId)
    .replace(':submissionId', submissionId);
};

const isSafeNavigationTarget = (value: string): boolean => {
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.includes('://')
  ) {
    return false;
  }

  const pathname = value.split('?')[0] ?? '';

  return pathname.startsWith('/') && !pathname.includes('#');
};

export const resolveSubmissionReviewBackPath = (input: {
  state: unknown;
  courseId: string | null;
  lessonId: string | null;
  teacherSubmissionsPath: string;
  lessonSubmissionsPattern: string;
  fallbackPath: string;
}): string => {
  const queueReturn = parseTeacherSubmissionReviewReturn(input.state);

  if (queueReturn && isSafeNavigationTarget(input.teacherSubmissionsPath)) {
    const queuePath = buildTeacherSubmissionsPath(input.teacherSubmissionsPath, queueReturn);

    if (isSafeNavigationTarget(queuePath)) {
      return queuePath;
    }
  }

  if (
    input.courseId &&
    input.lessonId &&
    isUuid(input.courseId) &&
    isUuid(input.lessonId) &&
    isSafeNavigationTarget(input.lessonSubmissionsPattern) &&
    input.lessonSubmissionsPattern.includes(':courseId') &&
    input.lessonSubmissionsPattern.includes(':lessonId')
  ) {
    const lessonPath = input.lessonSubmissionsPattern
      .replace(':courseId', input.courseId)
      .replace(':lessonId', input.lessonId);

    if (isSafeNavigationTarget(lessonPath)) {
      return lessonPath;
    }
  }

  return isSafeNavigationTarget(input.fallbackPath) ? input.fallbackPath : '/';
};
