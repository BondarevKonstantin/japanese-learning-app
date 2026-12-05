import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';

import { AppLayout } from '@/app/layouts/AppLayout';
import { useAuth } from '@/app/providers/auth/useAuth';
import { getLessonById } from '@/entities/lesson/api/getLessonById';
import type { Lesson } from '@/entities/lesson/model/types';
import { getLessonPracticeItems } from '@/entities/lesson-practice/api/getLessonPracticeItems';
import type { LessonPracticeItem } from '@/entities/lesson-practice/model/types';
import type {
  LessonSubmission,
  StudentSubmissionProfile,
  TeacherLessonSubmissionReviewItem,
} from '@/entities/lesson-submission/model/types';
import { PracticeItemMedia } from '@/features/lesson-practice-media/ui/PracticeItemMedia';
import { getLessonSubmissionById } from '@/features/lesson-submission/api/getLessonSubmissionById';
import { reviewLessonSubmission } from '@/features/lesson-submission/api/reviewLessonSubmission';
import { getStudentDisplayName } from '@/features/lesson-submission/lib/getStudentDisplayName';
import { resolveSubmissionReviewBackPath } from '@/features/lesson-submission/lib/teacherSubmissionsQuery';
import { routes } from '@/shared/config/routes';

const formatCorrectAnswer = (value: string | string[]) => {
  if (Array.isArray(value)) {
    return value.join('; ');
  }

  return value;
};

const readErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
};

const sameRouteId = (left: string, right: string) => left.toLowerCase() === right.toLowerCase();

export const TeacherLessonSubmissionReviewPage = () => {
  const { user } = useAuth();
  const { courseId, lessonId, submissionId } = useParams<{
    courseId: string;
    lessonId: string;
    submissionId: string;
  }>();
  const pageKey = `${user?.id ?? ''}:${courseId ?? ''}:${lessonId ?? ''}:${submissionId ?? ''}`;

  return <TeacherLessonSubmissionReviewPageView key={pageKey} />;
};

const TeacherLessonSubmissionReviewPageView = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    courseId: courseIdParam,
    lessonId: lessonIdParam,
    submissionId: submissionIdParam,
  } = useParams<{
    courseId: string;
    lessonId: string;
    submissionId: string;
  }>();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [submission, setSubmission] = useState<LessonSubmission | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentSubmissionProfile | null>(null);
  const [answers, setAnswers] = useState<TeacherLessonSubmissionReviewItem[]>([]);
  const [practiceItemsById, setPracticeItemsById] = useState<Map<string, LessonPracticeItem>>(
    () => new Map(),
  );
  const [teacherComments, setTeacherComments] = useState<Record<string, string>>({});

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [mediaNotice, setMediaNotice] = useState('');
  const isActiveRef = useRef(true);

  useEffect(() => {
    isActiveRef.current = true;
    let cancelled = false;

    const loadData = async () => {
      if (!courseIdParam || !lessonIdParam || !submissionIdParam) {
        setErrorMessage('Lesson id или submission id не найден');
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setErrorMessage('');
      setMediaNotice('');
      setLesson(null);
      setSubmission(null);
      setStudentProfile(null);
      setAnswers([]);
      setTeacherComments({});
      setPracticeItemsById(new Map());

      const [lessonResult, submissionResult, practiceItemsResult] = await Promise.allSettled([
        getLessonById(lessonIdParam),
        getLessonSubmissionById(submissionIdParam),
        getLessonPracticeItems(lessonIdParam),
      ]);

      if (cancelled) {
        return;
      }

      if (lessonResult.status === 'rejected') {
        setErrorMessage(
          readErrorMessage(lessonResult.reason, 'Не удалось загрузить работу ученика'),
        );
        setIsLoading(false);
        return;
      }

      if (submissionResult.status === 'rejected') {
        setErrorMessage(
          readErrorMessage(submissionResult.reason, 'Не удалось загрузить работу ученика'),
        );
        setIsLoading(false);
        return;
      }

      const loadedLesson = lessonResult.value;
      const submissionDetails = submissionResult.value;
      const loadedSubmission = submissionDetails.submission;
      const submissionMatchesRoute =
        sameRouteId(loadedSubmission.id, submissionIdParam) &&
        sameRouteId(loadedSubmission.lesson_id, lessonIdParam) &&
        sameRouteId(loadedSubmission.course_id, courseIdParam) &&
        sameRouteId(loadedLesson.id, lessonIdParam) &&
        sameRouteId(loadedLesson.course_id, courseIdParam) &&
        sameRouteId(loadedLesson.course_id, loadedSubmission.course_id);

      if (!submissionMatchesRoute) {
        setErrorMessage('Работа не относится к выбранному уроку или курсу.');
        setIsLoading(false);
        return;
      }

      setLesson(loadedLesson);
      setSubmission(loadedSubmission);
      setStudentProfile(submissionDetails.student_profile);
      setAnswers(submissionDetails.answers);

      const nextTeacherComments = submissionDetails.answers.reduce<Record<string, string>>(
        (acc, item) => {
          acc[item.answer_id] = item.teacher_comment ?? '';
          return acc;
        },
        {},
      );

      setTeacherComments(nextTeacherComments);

      if (practiceItemsResult.status === 'fulfilled') {
        setPracticeItemsById(new Map(practiceItemsResult.value.map((item) => [item.id, item])));
      } else {
        setPracticeItemsById(new Map());
        setMediaNotice(
          readErrorMessage(
            practiceItemsResult.reason,
            'Не удалось загрузить изображения заданий. Показаны фотографии из результата, если они есть.',
          ),
        );
      }

      setIsLoading(false);
    };

    void loadData();

    return () => {
      cancelled = true;
      isActiveRef.current = false;
    };
  }, [courseIdParam, lessonIdParam, submissionIdParam]);

  const backToSubmissionsRoute = useMemo(
    () =>
      resolveSubmissionReviewBackPath({
        state: location.state,
        courseId: courseIdParam ?? null,
        lessonId: lessonIdParam ?? null,
        teacherSubmissionsPath: routes.teacherSubmissions,
        lessonSubmissionsPattern: routes.teacherLessonSubmissions,
        fallbackPath: routes.teacherCourses,
      }),
    [courseIdParam, lessonIdParam, location.state],
  );

  const handleCommentChange = (answerId: string, value: string) => {
    setTeacherComments((prev) => ({
      ...prev,
      [answerId]: value,
    }));
  };

  const handleSubmitReview = async () => {
    if (!submission || !lesson || !courseIdParam || !lessonIdParam || !submissionIdParam) {
      setErrorMessage('Работа не относится к выбранному уроку или курсу.');
      return;
    }

    const loadedSubmissionMatchesRoute =
      sameRouteId(submission.id, submissionIdParam) &&
      sameRouteId(submission.lesson_id, lessonIdParam) &&
      sameRouteId(submission.course_id, courseIdParam) &&
      sameRouteId(lesson.id, lessonIdParam) &&
      sameRouteId(lesson.course_id, courseIdParam) &&
      sameRouteId(lesson.course_id, submission.course_id);

    if (!loadedSubmissionMatchesRoute) {
      setErrorMessage('Работа не относится к выбранному уроку или курсу.');
      return;
    }

    if (submission.status === 'reviewed') {
      setErrorMessage('Эта работа уже проверена. Повторная отправка результата недоступна.');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      await reviewLessonSubmission({
        submissionId: submissionIdParam,
        answers: answers.map((item) => ({
          answerId: item.answer_id,
          teacherComment: teacherComments[item.answer_id] ?? '',
        })),
      });

      if (!isActiveRef.current) {
        return;
      }

      navigate(backToSubmissionsRoute);
    } catch (error) {
      if (!isActiveRef.current) {
        return;
      }

      const message =
        error instanceof Error ? error.message : 'Не удалось отправить результаты ученику';
      setErrorMessage(message);
    } finally {
      if (isActiveRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  if (!courseIdParam || !lessonIdParam || !submissionIdParam) {
    return (
      <AppLayout disableOverflowHidden>
        <div className="p-6 text-accent">Course id, lesson id или submission id не найден</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout disableOverflowHidden>
      <div className="flex min-h-full min-w-0 flex-col">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-accent">Teacher panel</p>
            <h1 className="mt-2 break-words text-3xl font-bold text-text-primary">
              Проверка работы
            </h1>
            <p className="mt-2 break-words text-text-secondary">
              {lesson ? `Урок: ${lesson.title}` : 'Работа ученика'}
            </p>
          </div>

          <div className="flex w-full min-w-0 sm:w-auto sm:shrink-0">
            <Link
              to={backToSubmissionsRoute}
              className="inline-flex min-h-11 w-full items-center justify-center break-words rounded-2xl border border-border bg-surface px-4 py-3 text-center font-medium text-text-primary transition hover:bg-background sm:w-auto"
            >
              Назад к списку работ
            </Link>
          </div>
        </div>

        {errorMessage ? (
          <p className="mt-8 rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
            {errorMessage}
          </p>
        ) : null}

        <div className="mt-8 rounded-3xl border border-border bg-surface p-6 shadow-sm">
          {isLoading ? (
            <p className="text-text-secondary">Загрузка...</p>
          ) : !submission ? (
            errorMessage ? null : (
              <p className="text-text-secondary">Работа не найдена.</p>
            )
          ) : (
            <>
              <div className="rounded-3xl border border-border bg-background p-5">
                <div className="grid gap-2 text-sm text-text-secondary">
                  <p>
                    Ученик:{' '}
                    <span className="text-text-primary">
                      {getStudentDisplayName(studentProfile)}
                    </span>
                  </p>

                  <p>
                    Отправлено:{' '}
                    <span className="text-text-primary">
                      {submission.submitted_at
                        ? new Date(submission.submitted_at).toLocaleString()
                        : '—'}
                    </span>
                  </p>

                  <p>
                    Статус:{' '}
                    <span className="text-text-primary">
                      {submission.status === 'reviewed' ? 'Проверено' : 'На проверке'}
                    </span>
                  </p>
                </div>
              </div>

              {mediaNotice ? (
                <p className="mt-6 text-sm text-text-secondary">{mediaNotice}</p>
              ) : null}

              <div className="mt-6 grid gap-4">
                {answers.map((item, index) => {
                  const practiceItem = practiceItemsById.get(item.practice_item_id);

                  return (
                    <div
                      key={item.answer_id}
                      className="rounded-3xl border border-border bg-background p-5"
                    >
                      <p className="text-sm text-text-secondary">Задание {index + 1}</p>
                      <h3 className="mt-2 text-lg font-semibold text-text-primary">
                        {item.question}
                      </h3>

                      <PracticeItemMedia
                        imageBlock={practiceItem?.image_block ?? null}
                        imageUrl={item.image_url ?? practiceItem?.image_url ?? null}
                      />

                      <div className="mt-4 grid gap-2 text-sm">
                        <p className="text-text-secondary">
                          Ответ ученика:{' '}
                          <span className="text-text-primary">{item.answer_text || '—'}</span>
                        </p>

                        {item.practice_item_type !== 'textarea' ? (
                          <>
                            <p className="text-text-secondary">
                              Правильный ответ:{' '}
                              <span className="text-text-primary">
                                {formatCorrectAnswer(item.correct_answer) || '—'}
                              </span>
                            </p>

                            <p className="text-text-secondary">
                              Автопроверка:{' '}
                              <span className="text-text-primary">
                                {item.is_auto_correct === true
                                  ? 'Верно'
                                  : item.is_auto_correct === false
                                    ? 'Неверно'
                                    : '—'}
                              </span>
                            </p>
                          </>
                        ) : (
                          <p className="text-text-secondary">
                            Формат ответа:{' '}
                            <span className="text-text-primary">Свободный ответ</span>
                          </p>
                        )}

                        {item.explanation ? (
                          <p className="text-text-secondary">
                            Пояснение: <span className="text-text-primary">{item.explanation}</span>
                          </p>
                        ) : null}
                      </div>

                      <label className="mt-4 flex flex-col gap-2">
                        <span className="text-sm font-medium text-text-primary">
                          Комментарий учителя
                        </span>
                        <textarea
                          value={teacherComments[item.answer_id] ?? ''}
                          onChange={(event) =>
                            handleCommentChange(item.answer_id, event.target.value)
                          }
                          rows={4}
                          disabled={submission.status === 'reviewed'}
                          className="rounded-2xl border border-border bg-surface px-4 py-3 text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light disabled:cursor-not-allowed disabled:opacity-70"
                          placeholder="Напиши замечания, исправления или похвалу"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmitReview}
                  disabled={isSubmitting || submission.status === 'reviewed'}
                  className="rounded-2xl bg-primary px-5 py-3 font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submission.status === 'reviewed'
                    ? 'Результат уже отправлен'
                    : isSubmitting
                      ? 'Отправляем...'
                      : 'Отправить результат ученику'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
