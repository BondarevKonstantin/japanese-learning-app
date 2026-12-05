import { countTeacherCourseSubmissions } from '@/features/lesson-submission/api/getTeacherSubmissions';
import { isUuid } from '@/features/lesson-submission/lib/teacherSubmissionsQuery';
import { supabase } from '@/shared/api/supabase/client';

const catalogPageSize = 100;
const maxCatalogPages = 20;
const pendingCountConcurrency = 4;

const invalidCourseListMessage = 'Некорректный ответ списка курсов';
const courseCatalogOverflowMessage = 'Не удалось загрузить полный список курсов';
const invalidCountMessage = 'Некорректный ответ количества работ';

export type TeacherPendingSubmissionCounts = {
  teacherId: string;
  countsByCourseId: Readonly<Record<string, number>>;
  total: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readCourseId = (value: unknown): string => {
  if (!isRecord(value) || typeof value.id !== 'string' || !isUuid(value.id)) {
    throw new Error(invalidCourseListMessage);
  }

  return value.id.toLowerCase();
};

const loadOwnedCourseIds = async (teacherId: string): Promise<string[]> => {
  const courseIds: string[] = [];
  const seenIds = new Set<string>();

  for (let pageIndex = 0; pageIndex < maxCatalogPages; pageIndex += 1) {
    const from = pageIndex * catalogPageSize;
    const { data, error } = await supabase
      .from('courses')
      .select('id')
      .eq('created_by', teacherId)
      .order('id', { ascending: true })
      .range(from, from + catalogPageSize - 1);

    if (error) {
      throw new Error(error.message);
    }

    if (!Array.isArray(data)) {
      throw new Error(invalidCourseListMessage);
    }

    for (const row of data) {
      const courseId = readCourseId(row);

      if (seenIds.has(courseId)) {
        throw new Error(invalidCourseListMessage);
      }

      seenIds.add(courseId);
      courseIds.push(courseId);
    }

    if (data.length < catalogPageSize) {
      return courseIds;
    }
  }

  throw new Error(courseCatalogOverflowMessage);
};

// RLS on lesson_submissions also returns the caller's own rows on other teachers' courses.
// Counts stay limited to courses this teacher created, and both course ids must match that course.
const countPendingSubmissions = async (
  courseIds: readonly string[],
): Promise<ReadonlyMap<string, number>> => {
  const counts = new Map<string, number>();
  let nextIndex = 0;
  let firstError: unknown = null;

  const worker = async () => {
    while (firstError === null) {
      const currentIndex = nextIndex;
      nextIndex += 1;

      if (currentIndex >= courseIds.length) {
        return;
      }

      const courseId = courseIds[currentIndex];

      try {
        const count = await countTeacherCourseSubmissions(courseId, 'submitted');

        if (!Number.isSafeInteger(count) || count < 0) {
          throw new Error(invalidCountMessage);
        }

        if (firstError === null) {
          counts.set(courseId, count);
        }
      } catch (error) {
        if (firstError === null) {
          firstError = error;
        }
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(pendingCountConcurrency, courseIds.length) }, () => worker()),
  );

  if (firstError !== null) {
    throw firstError instanceof Error ? firstError : new Error(invalidCountMessage);
  }

  if (counts.size !== courseIds.length) {
    throw new Error(invalidCountMessage);
  }

  return counts;
};

export const getTeacherPendingSubmissionCounts =
  async (): Promise<TeacherPendingSubmissionCounts> => {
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

    const courseIds = await loadOwnedCourseIds(user.id);

    if (courseIds.length === 0) {
      return {
        teacherId: user.id,
        countsByCourseId: {},
        total: 0,
      };
    }

    const counts = await countPendingSubmissions(courseIds);
    const countsByCourseId: Record<string, number> = {};
    let total = 0;

    for (const courseId of courseIds) {
      const count = counts.get(courseId);

      if (typeof count !== 'number') {
        throw new Error(invalidCountMessage);
      }

      countsByCourseId[courseId] = count;
      total += count;
    }

    return {
      teacherId: user.id,
      countsByCourseId,
      total,
    };
  };
