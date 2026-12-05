import { supabase } from '@/shared/api/supabase/client';
import type {
  LessonSubmission,
  TeacherLessonSubmissionListItem,
} from '@/entities/lesson-submission/model/types';
import { getTeacherSubmissionProfiles } from '@/features/lesson-submission/api/getTeacherSubmissionProfiles';

export const getLessonSubmissions = async (
  lessonId: string,
): Promise<TeacherLessonSubmissionListItem[]> => {
  const { data: submissionRows, error: submissionsError } = await supabase
    .from('lesson_submissions')
    .select('*')
    .eq('lesson_id', lessonId)
    .order('submitted_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (submissionsError) {
    throw submissionsError;
  }

  const submissions = (submissionRows ?? []) as LessonSubmission[];

  if (submissions.length === 0) {
    return [];
  }

  const profilesBySubmissionId = await getTeacherSubmissionProfiles(
    submissions.map((submission) => submission.id),
  );

  return submissions.map((submission) => ({
    ...submission,
    student_profile: profilesBySubmissionId.get(submission.id) ?? null,
  }));
};
