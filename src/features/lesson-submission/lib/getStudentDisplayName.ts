import type { StudentSubmissionProfile } from '@/entities/lesson-submission/model/types';

const unavailableStudentProfileLabel = 'Профиль ученика недоступен';
const missingStudentNameLabel = 'Имя ученика не указано';

export const getStudentDisplayName = (profile: StudentSubmissionProfile | null): string => {
  if (!profile) {
    return unavailableStudentProfileLabel;
  }

  const displayName = profile.display_name?.trim() ?? '';

  if (displayName) {
    return displayName;
  }

  const email = profile.email?.trim() ?? '';

  if (email) {
    return email;
  }

  return missingStudentNameLabel;
};
