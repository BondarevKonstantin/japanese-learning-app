import type { StudentSubmissionProfile } from '@/entities/lesson-submission/model/types';
import { supabase } from '@/shared/api/supabase/client';

const invalidTeacherSubmissionProfilesMessage = 'Некорректный ответ профилей работ';

const invalidTeacherSubmissionProfilesResponse = () =>
  new Error(invalidTeacherSubmissionProfilesMessage);

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const isNullableString = (value: unknown): value is string | null => {
  return value === null || typeof value === 'string';
};

const parseTeacherSubmissionProfile = (
  value: unknown,
  requestedIds: ReadonlySet<string>,
): [string, StudentSubmissionProfile] => {
  if (!isRecord(value)) {
    throw invalidTeacherSubmissionProfilesResponse();
  }

  const { submission_id: submissionId, display_name: displayName, email } = value;

  if (typeof submissionId !== 'string' || !requestedIds.has(submissionId)) {
    throw invalidTeacherSubmissionProfilesResponse();
  }

  if (!isNullableString(displayName) || !isNullableString(email)) {
    throw invalidTeacherSubmissionProfilesResponse();
  }

  return [
    submissionId,
    {
      display_name: displayName,
      email,
    },
  ];
};

export const getTeacherSubmissionProfiles = async (
  submissionIds: readonly string[],
): Promise<Map<string, StudentSubmissionProfile>> => {
  const uniqueIds = [...new Set(submissionIds)];

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase.rpc('get_teacher_submission_profiles', {
    p_submission_ids: uniqueIds,
  });

  if (error) {
    throw error;
  }

  if (!Array.isArray(data)) {
    throw invalidTeacherSubmissionProfilesResponse();
  }

  const requestedIds = new Set(uniqueIds);
  const profiles = new Map<string, StudentSubmissionProfile>();

  for (const row of data) {
    const [submissionId, profile] = parseTeacherSubmissionProfile(row, requestedIds);

    if (profiles.has(submissionId)) {
      throw invalidTeacherSubmissionProfilesResponse();
    }

    profiles.set(submissionId, profile);
  }

  return profiles;
};
