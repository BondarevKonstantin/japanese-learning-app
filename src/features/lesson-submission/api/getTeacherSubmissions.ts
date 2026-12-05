import type {
  LessonSubmission,
  LessonSubmissionStatus,
  TeacherSubmissionQueueItem,
} from '@/entities/lesson-submission/model/types';
import { getTeacherSubmissionProfiles } from '@/features/lesson-submission/api/getTeacherSubmissionProfiles';
import {
  TEACHER_SUBMISSIONS_PAGE_SIZE,
  clampTeacherSubmissionsPage,
  isUuid,
  resolveTeacherSubmissionsQuery,
  submissionQueueScopeCourseIds,
  type TeacherSubmissionsQuery,
} from '@/features/lesson-submission/lib/teacherSubmissionsQuery';
import { supabase } from '@/shared/api/supabase/client';

const catalogPageSize = 100;
const maxCatalogPages = 20;

const invalidQueueResponseMessage = 'Некорректный ответ списка работ';
const shiftedQueuePageMessage = 'Список работ изменился. Обновите страницу.';
const courseCatalogOverflowMessage = 'Не удалось загрузить полный список курсов';
const lessonCatalogOverflowMessage = 'Не удалось загрузить полный список уроков';

export type TeacherSubmissionCourseOption = {
  id: string;
  title: string;
};

export type TeacherSubmissionLessonOption = {
  id: string;
  title: string;
};

export type GetTeacherSubmissionsResult = {
  teacherId: string;
  courses: TeacherSubmissionCourseOption[];
  lessons: TeacherSubmissionLessonOption[];
  applied: TeacherSubmissionsQuery;
  items: TeacherSubmissionQueueItem[];
  page: number;
  pageSize: number;
  total: number;
  submittedCount: number;
  reviewedCount: number;
};

const submissionListSelect = `
  id,
  user_id,
  lesson_id,
  course_id,
  status,
  submitted_at,
  reviewed_at,
  reviewed_by,
  created_at,
  updated_at,
  lessons!inner (
    id,
    title,
    course_id
  )
`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNullableString = (value: unknown): value is string | null =>
  value === null || typeof value === 'string';

const isSubmissionStatus = (value: unknown): value is LessonSubmissionStatus =>
  value === 'submitted' || value === 'reviewed';

const readUuid = (value: unknown, message: string): string => {
  if (typeof value !== 'string' || !isUuid(value)) {
    throw new Error(message);
  }

  return value.toLowerCase();
};

const readRequiredString = (value: unknown, message: string): string => {
  if (typeof value !== 'string') {
    throw new Error(message);
  }

  return value;
};

const readSingleEmbedded = (value: unknown): Record<string, unknown> => {
  if (Array.isArray(value)) {
    if (value.length !== 1 || !isRecord(value[0])) {
      throw new Error(invalidQueueResponseMessage);
    }

    return value[0];
  }

  if (!isRecord(value)) {
    throw new Error(invalidQueueResponseMessage);
  }

  return value;
};

const parseCourseOption = (value: unknown): TeacherSubmissionCourseOption => {
  if (!isRecord(value)) {
    throw new Error('Некорректный ответ списка курсов');
  }

  return {
    id: readUuid(value.id, 'Некорректный ответ списка курсов'),
    title: readRequiredString(value.title, 'Некорректный ответ списка курсов'),
  };
};

const parseLessonOption = (value: unknown): TeacherSubmissionLessonOption => {
  if (!isRecord(value)) {
    throw new Error('Некорректный ответ списка уроков');
  }

  return {
    id: readUuid(value.id, 'Некорректный ответ списка уроков'),
    title: readRequiredString(value.title, 'Некорректный ответ списка уроков'),
  };
};

const loadOwnedCourses = async (teacherId: string): Promise<TeacherSubmissionCourseOption[]> => {
  const courses: TeacherSubmissionCourseOption[] = [];
  const seenIds = new Set<string>();

  for (let pageIndex = 0; pageIndex < maxCatalogPages; pageIndex += 1) {
    const from = pageIndex * catalogPageSize;
    const { data, error } = await supabase
      .from('courses')
      .select('id, title')
      .eq('created_by', teacherId)
      .order('id', { ascending: true })
      .range(from, from + catalogPageSize - 1);

    if (error) {
      throw new Error(error.message);
    }

    const rows = data ?? [];

    for (const row of rows) {
      const course = parseCourseOption(row);

      if (seenIds.has(course.id)) {
        throw new Error('Некорректный ответ списка курсов');
      }

      seenIds.add(course.id);
      courses.push(course);
    }

    if (rows.length < catalogPageSize) {
      courses.sort(
        (left, right) =>
          left.title.localeCompare(right.title, 'ru') || left.id.localeCompare(right.id),
      );

      return courses;
    }
  }

  throw new Error(courseCatalogOverflowMessage);
};

const loadCourseLessons = async (
  teacherId: string,
  courseId: string,
): Promise<TeacherSubmissionLessonOption[]> => {
  const lessons: TeacherSubmissionLessonOption[] = [];
  const seenIds = new Set<string>();

  for (let pageIndex = 0; pageIndex < maxCatalogPages; pageIndex += 1) {
    const from = pageIndex * catalogPageSize;
    const { data, error } = await supabase
      .from('lessons')
      .select('id, title, courses!inner(created_by)')
      .eq('course_id', courseId)
      .eq('courses.created_by', teacherId)
      .order('order_index', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + catalogPageSize - 1);

    if (error) {
      throw new Error(error.message);
    }

    const rows = data ?? [];

    for (const row of rows) {
      const lesson = parseLessonOption(row);

      if (seenIds.has(lesson.id)) {
        throw new Error('Некорректный ответ списка уроков');
      }

      seenIds.add(lesson.id);
      lessons.push(lesson);
    }

    if (rows.length < catalogPageSize) {
      return lessons;
    }
  }

  throw new Error(lessonCatalogOverflowMessage);
};

const countSubmissions = async (
  courseIds: readonly string[],
  lessonId: string | null,
  status: LessonSubmissionStatus,
): Promise<number> => {
  const baseQuery =
    courseIds.length === 1
      ? supabase
          .from('lesson_submissions')
          .select('id, lessons!inner(id)', { count: 'exact', head: true })
          .eq('course_id', courseIds[0])
          .eq('lessons.course_id', courseIds[0])
      : supabase
          .from('lesson_submissions')
          .select('id, lessons!inner(id)', { count: 'exact', head: true })
          .in('course_id', [...courseIds])
          .in('lessons.course_id', [...courseIds]);

  const lessonQuery = lessonId ? baseQuery.eq('lesson_id', lessonId) : baseQuery;
  const { count, error } = await lessonQuery.eq('status', status);

  if (error) {
    throw new Error(error.message);
  }

  if (typeof count !== 'number') {
    throw new Error(invalidQueueResponseMessage);
  }

  return count;
};

export const countTeacherCourseSubmissions = (
  courseId: string,
  status: LessonSubmissionStatus,
): Promise<number> => countSubmissions([courseId], null, status);

type ParsedQueueRow = {
  submission: LessonSubmission;
  courseTitle: string;
  lessonTitle: string;
};

const parseQueueRow = (
  value: unknown,
  courseTitles: ReadonlyMap<string, string>,
  scopeCourseIds: ReadonlySet<string>,
): ParsedQueueRow => {
  if (!isRecord(value) || !isSubmissionStatus(value.status)) {
    throw new Error(invalidQueueResponseMessage);
  }

  const courseId = readUuid(value.course_id, invalidQueueResponseMessage);
  const lessonId = readUuid(value.lesson_id, invalidQueueResponseMessage);
  const lesson = readSingleEmbedded(value.lessons);
  const lessonCourseId = readUuid(lesson.course_id, invalidQueueResponseMessage);
  const embeddedLessonId = readUuid(lesson.id, invalidQueueResponseMessage);

  if (
    !scopeCourseIds.has(courseId) ||
    lessonCourseId !== courseId ||
    embeddedLessonId !== lessonId
  ) {
    throw new Error(invalidQueueResponseMessage);
  }

  if (
    !isNullableString(value.submitted_at) ||
    !isNullableString(value.reviewed_at) ||
    !isNullableString(value.reviewed_by)
  ) {
    throw new Error(invalidQueueResponseMessage);
  }

  const courseTitle = courseTitles.get(courseId);

  if (courseTitle === undefined) {
    throw new Error(invalidQueueResponseMessage);
  }

  return {
    courseTitle,
    lessonTitle: readRequiredString(lesson.title, invalidQueueResponseMessage),
    submission: {
      id: readUuid(value.id, invalidQueueResponseMessage),
      user_id: readUuid(value.user_id, invalidQueueResponseMessage),
      lesson_id: lessonId,
      course_id: courseId,
      status: value.status,
      submitted_at: value.submitted_at,
      reviewed_at: value.reviewed_at,
      reviewed_by:
        value.reviewed_by === null
          ? null
          : readUuid(value.reviewed_by, invalidQueueResponseMessage),
      created_at: readRequiredString(value.created_at, invalidQueueResponseMessage),
      updated_at: readRequiredString(value.updated_at, invalidQueueResponseMessage),
    },
  };
};

const loadSubmissionPage = async (
  courseIds: readonly string[],
  lessonId: string | null,
  status: TeacherSubmissionsQuery['status'],
  page: number,
  courseTitles: ReadonlyMap<string, string>,
): Promise<ParsedQueueRow[]> => {
  const from = (page - 1) * TEACHER_SUBMISSIONS_PAGE_SIZE;
  const to = from + TEACHER_SUBMISSIONS_PAGE_SIZE - 1;
  const baseQuery =
    courseIds.length === 1
      ? supabase
          .from('lesson_submissions')
          .select(submissionListSelect)
          .eq('course_id', courseIds[0])
          .eq('lessons.course_id', courseIds[0])
      : supabase
          .from('lesson_submissions')
          .select(submissionListSelect)
          .in('course_id', [...courseIds])
          .in('lessons.course_id', [...courseIds]);

  const lessonQuery = lessonId ? baseQuery.eq('lesson_id', lessonId) : baseQuery;
  const statusQuery = status === 'all' ? lessonQuery : lessonQuery.eq('status', status);
  const { data, error } = await statusQuery
    .order('submitted_at', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  const scopeCourseIds = new Set(courseIds);

  return (data ?? []).map((row) => parseQueueRow(row, courseTitles, scopeCourseIds));
};

type QueueSnapshot = {
  applied: TeacherSubmissionsQuery;
  rows: ParsedQueueRow[];
  submittedCount: number;
  reviewedCount: number;
  total: number;
};

const loadQueueSnapshot = async (
  scopeCourseIds: readonly string[],
  filters: TeacherSubmissionsQuery,
  courseTitles: ReadonlyMap<string, string>,
): Promise<QueueSnapshot> => {
  const [submittedCount, reviewedCount] = await Promise.all([
    countSubmissions(scopeCourseIds, filters.lessonId, 'submitted'),
    countSubmissions(scopeCourseIds, filters.lessonId, 'reviewed'),
  ]);
  const total =
    filters.status === 'submitted'
      ? submittedCount
      : filters.status === 'reviewed'
        ? reviewedCount
        : submittedCount + reviewedCount;
  const page = clampTeacherSubmissionsPage(filters.page, total, TEACHER_SUBMISSIONS_PAGE_SIZE);
  const applied = {
    ...filters,
    page,
  };

  if (total === 0) {
    return {
      applied,
      rows: [],
      submittedCount,
      reviewedCount,
      total,
    };
  }

  const rows = await loadSubmissionPage(
    scopeCourseIds,
    applied.lessonId,
    applied.status,
    page,
    courseTitles,
  );

  return {
    applied,
    rows,
    submittedCount,
    reviewedCount,
    total,
  };
};

const emptyResult = (
  teacherId: string,
  courses: TeacherSubmissionCourseOption[],
  lessons: TeacherSubmissionLessonOption[],
  applied: TeacherSubmissionsQuery,
): GetTeacherSubmissionsResult => ({
  teacherId,
  courses,
  lessons,
  applied: {
    ...applied,
    page: 1,
  },
  items: [],
  page: 1,
  pageSize: TEACHER_SUBMISSIONS_PAGE_SIZE,
  total: 0,
  submittedCount: 0,
  reviewedCount: 0,
});

export const getTeacherSubmissions = async (
  query: TeacherSubmissionsQuery,
): Promise<GetTeacherSubmissionsResult> => {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    throw new Error(authError.message);
  }

  if (!user) {
    throw new Error('Пользователь не авторизован');
  }

  const courses = await loadOwnedCourses(user.id);
  const ownedCourseIds = new Set(courses.map((course) => course.id));
  const requestedCourseId =
    query.courseId && ownedCourseIds.has(query.courseId) ? query.courseId : null;
  const lessons = requestedCourseId ? await loadCourseLessons(user.id, requestedCourseId) : [];
  const appliedFilters = resolveTeacherSubmissionsQuery(
    query,
    ownedCourseIds,
    new Set(lessons.map((lesson) => lesson.id)),
  );
  const scopeCourseIds = submissionQueueScopeCourseIds(
    courses.map((course) => course.id),
    appliedFilters.courseId,
  );

  if (scopeCourseIds.length === 0) {
    return emptyResult(user.id, courses, lessons, {
      ...appliedFilters,
      courseId: null,
      lessonId: null,
    });
  }

  const courseTitles = new Map(courses.map((course) => [course.id, course.title]));
  let snapshot = await loadQueueSnapshot(scopeCourseIds, appliedFilters, courseTitles);

  if (snapshot.total > 0 && snapshot.rows.length === 0) {
    snapshot = await loadQueueSnapshot(scopeCourseIds, appliedFilters, courseTitles);
  }

  if (snapshot.total > 0 && snapshot.rows.length === 0) {
    throw new Error(shiftedQueuePageMessage);
  }

  if (snapshot.total === 0) {
    return {
      ...emptyResult(user.id, courses, lessons, snapshot.applied),
      submittedCount: snapshot.submittedCount,
      reviewedCount: snapshot.reviewedCount,
    };
  }

  const profilesBySubmissionId = await getTeacherSubmissionProfiles(
    snapshot.rows.map((row) => row.submission.id),
  );
  const items = snapshot.rows.map((row) => ({
    ...row.submission,
    course_title: row.courseTitle,
    lesson_title: row.lessonTitle,
    student_profile: profilesBySubmissionId.get(row.submission.id) ?? null,
  }));

  return {
    teacherId: user.id,
    courses,
    lessons,
    applied: snapshot.applied,
    items,
    page: snapshot.applied.page,
    pageSize: TEACHER_SUBMISSIONS_PAGE_SIZE,
    total: snapshot.total,
    submittedCount: snapshot.submittedCount,
    reviewedCount: snapshot.reviewedCount,
  };
};
