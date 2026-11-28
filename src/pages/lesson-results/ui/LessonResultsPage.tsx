import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { AppLayout } from '@/app/layouts/AppLayout';
import { getPublishedLessonById } from '@/entities/lesson/api/getPublishedLessonById';
import type { Lesson } from '@/entities/lesson/model/types';
import { getLessonPracticeItems } from '@/entities/lesson-practice/api/getLessonPracticeItems';
import type { LessonPracticeItem } from '@/entities/lesson-practice/model/types';
import type { LessonResultItem } from '@/entities/lesson-submission/model/types';
import { PracticeItemMedia } from '@/features/lesson-practice-media/ui/PracticeItemMedia';
import { getMyLessonResults } from '@/features/lesson-submission/api/getMyLessonResults';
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

export const LessonResultsPage = () => {
  const { courseId: courseIdParam, lessonId: lessonIdParam } = useParams<{
    courseId: string;
    lessonId: string;
  }>();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [results, setResults] = useState<LessonResultItem[]>([]);
  const [practiceItemsById, setPracticeItemsById] = useState<Map<string, LessonPracticeItem>>(
    () => new Map(),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [mediaNotice, setMediaNotice] = useState('');

  useEffect(() => {
    const loadData = async () => {
      if (!lessonIdParam) {
        setErrorMessage('Lesson id не найден');
        setIsLoading(false);
        return;
      }

      setErrorMessage('');
      setMediaNotice('');

      const [lessonResult, resultsResult, practiceItemsResult] = await Promise.allSettled([
        getPublishedLessonById(lessonIdParam),
        getMyLessonResults(lessonIdParam),
        getLessonPracticeItems(lessonIdParam),
      ]);

      if (lessonResult.status === 'rejected') {
        setErrorMessage(readErrorMessage(lessonResult.reason, 'Не удалось загрузить результаты'));
        setIsLoading(false);
        return;
      }

      if (resultsResult.status === 'rejected') {
        setErrorMessage(readErrorMessage(resultsResult.reason, 'Не удалось загрузить результаты'));
        setIsLoading(false);
        return;
      }

      setLesson(lessonResult.value);
      setResults(resultsResult.value);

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
  }, [lessonIdParam]);

  const backToLessonRoute = useMemo(() => {
    if (!courseIdParam || !lessonIdParam) {
      return routes.courses;
    }

    return routes.lesson.replace(':courseId', courseIdParam).replace(':lessonId', lessonIdParam);
  }, [courseIdParam, lessonIdParam]);

  if (!courseIdParam || !lessonIdParam) {
    return (
      <AppLayout disableOverflowHidden>
        <div className="p-6 text-accent">Course id или lesson id не найден</div>
      </AppLayout>
    );
  }

  const submissionStatus = results[0]?.submission_status ?? null;
  const reviewedAt = results[0]?.reviewed_at ?? null;

  return (
    <AppLayout disableOverflowHidden>
      <div className="flex min-h-full min-w-0 flex-col">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-accent">Результаты проверки</p>
            <h1 className="mt-2 break-words text-3xl font-bold text-text-primary">
              {lesson?.title ?? 'Урок'}
            </h1>
            <p className="mt-2 break-words text-text-secondary">
              {submissionStatus === 'reviewed'
                ? reviewedAt
                  ? `Работа проверена: ${new Date(reviewedAt).toLocaleString()}`
                  : 'Работа проверена'
                : 'Результаты пока недоступны'}
            </p>
          </div>

          <div className="flex w-full min-w-0 sm:w-auto sm:shrink-0">
            <Link
              to={backToLessonRoute}
              className="inline-flex min-h-11 w-full items-center justify-center break-words rounded-2xl border border-border bg-surface px-4 py-3 text-center font-medium text-text-primary transition hover:bg-background sm:w-auto"
            >
              Назад к уроку
            </Link>
          </div>
        </div>

        <div className="mt-8 rounded-3xl border border-border bg-surface p-6 shadow-sm">
          {isLoading ? (
            <p className="text-text-secondary">Загрузка...</p>
          ) : errorMessage ? (
            <p className="rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
              {errorMessage}
            </p>
          ) : results.length === 0 ? (
            <p className="text-text-secondary">Результаты пока недоступны.</p>
          ) : submissionStatus !== 'reviewed' ? (
            <p className="text-text-secondary">
              Ответы отправлены учителю, но проверка ещё не завершена.
            </p>
          ) : (
            <div className="grid gap-4">
              {mediaNotice ? <p className="text-sm text-text-secondary">{mediaNotice}</p> : null}
              {results.map((item, index) => {
                const practiceItem = practiceItemsById.get(item.practice_item_id);

                return (
                  <div
                    key={item.answer_id}
                    className="min-w-0 rounded-3xl border border-border bg-background p-5"
                  >
                    <p className="text-sm text-text-secondary">Задание {index + 1}</p>
                    <h3 className="mt-2 break-words text-lg font-semibold text-text-primary">
                      {item.question}
                    </h3>

                    <PracticeItemMedia
                      imageBlock={practiceItem?.image_block ?? null}
                      imageUrl={item.image_url ?? practiceItem?.image_url ?? null}
                    />

                    <div className="mt-4 grid min-w-0 gap-2 text-sm">
                      <p className="min-w-0 break-words text-text-secondary">
                        Ваш ответ:{' '}
                        <span className="text-text-primary">{item.answer_text || '—'}</span>
                      </p>

                      {item.practice_item_type !== 'textarea' ? (
                        <>
                          <p className="min-w-0 break-words text-text-secondary">
                            Правильный ответ:{' '}
                            <span className="text-text-primary">
                              {formatCorrectAnswer(item.correct_answer) || '—'}
                            </span>
                          </p>

                          <p className="min-w-0 break-words text-text-secondary">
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
                        <p className="min-w-0 break-words text-text-secondary">
                          Формат проверки:{' '}
                          <span className="text-text-primary">Проверено учителем вручную</span>
                        </p>
                      )}

                      <p className="min-w-0 break-words text-text-secondary">
                        Комментарий учителя:{' '}
                        <span className="text-text-primary">
                          {item.teacher_comment || 'Комментарий не добавлен'}
                        </span>
                      </p>

                      {item.explanation ? (
                        <p className="min-w-0 break-words text-text-secondary">
                          Пояснение: <span className="text-text-primary">{item.explanation}</span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
