import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { AppLayout } from '@/app/layouts/AppLayout';
import { getLessonById } from '@/entities/lesson/api/getLessonById';
import type { Lesson } from '@/entities/lesson/model/types';
import { createLessonPracticeItem } from '@/entities/lesson-practice/api/createLessonPracticeItem';
import { deleteLessonPracticeItem } from '@/entities/lesson-practice/api/deleteLessonPracticeItem';
import { getLessonPracticeItems } from '@/entities/lesson-practice/api/getLessonPracticeItems';
import { updateLessonPracticeItem } from '@/entities/lesson-practice/api/updateLessonPracticeItem';
import type {
  LessonPracticeItem,
  LessonPracticeItemType,
} from '@/entities/lesson-practice/model/types';
import { practiceMediaDraftFromItem } from '@/features/lesson-practice-media/lib/practiceItemMedia';
import { PracticeItemMedia } from '@/features/lesson-practice-media/ui/PracticeItemMedia';
import { PracticeMediaBlockEditor } from '@/features/lesson-practice-media/ui/PracticeMediaBlockEditor';
import { routes } from '@/shared/config/routes';
import {
  getTheoryMediaBlockError,
  normalizeTheoryMediaBlock,
  type TheoryMediaBlock,
} from '@/shared/lib/theoryMediaBlock';

const typeOptions: LessonPracticeItemType[] = ['multiple_choice', 'input', 'textarea'];

const typeLabelMap: Record<LessonPracticeItemType, string> = {
  multiple_choice: 'Выбор варианта',
  input: 'Ввод ответа',
  textarea: 'Свободный ответ',
};

export const TeacherLessonPracticePage = () => {
  const { courseId: courseIdParam, lessonId: lessonIdParam } = useParams<{
    courseId: string;
    lessonId: string;
  }>();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [items, setItems] = useState<LessonPracticeItem[]>([]);

  const [type, setType] = useState<LessonPracticeItemType>('multiple_choice');
  const [question, setQuestion] = useState('');
  const [optionsText, setOptionsText] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [explanation, setExplanation] = useState('');
  const [imageBlock, setImageBlock] = useState<TheoryMediaBlock | null>(null);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const loadData = async () => {
      if (!lessonIdParam) {
        setErrorMessage('Lesson id не найден');
        setIsLoading(false);
        return;
      }

      setErrorMessage('');

      try {
        const [nextLesson, nextItems] = await Promise.all([
          getLessonById(lessonIdParam),
          getLessonPracticeItems(lessonIdParam),
        ]);

        setLesson(nextLesson);
        setItems(nextItems);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Не удалось загрузить практику';
        setErrorMessage(message);
      } finally {
        setIsLoading(false);
      }
    };

    void loadData();
  }, [lessonIdParam]);

  const submissionsRoute = useMemo(() => {
    if (!courseIdParam || !lessonIdParam) {
      return routes.teacherCourses;
    }

    return routes.teacherLessonSubmissions
      .replace(':courseId', courseIdParam)
      .replace(':lessonId', lessonIdParam);
  }, [courseIdParam, lessonIdParam]);

  if (!courseIdParam || !lessonIdParam) {
    return (
      <AppLayout>
        <div className="p-6 text-accent">Course id или lesson id не найден</div>
      </AppLayout>
    );
  }

  const loadItems = async () => {
    try {
      const nextItems = await getLessonPracticeItems(lessonIdParam);
      setItems(nextItems);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось загрузить задания';
      setErrorMessage(message);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const normalizedOptions =
      type === 'multiple_choice'
        ? optionsText
            .split('\n')
            .map((item) => item.trim())
            .filter(Boolean)
        : null;

    if (type === 'multiple_choice' && (!normalizedOptions || normalizedOptions.length < 2)) {
      setErrorMessage('Для задания с вариантами нужно минимум 2 варианта ответа');
      return;
    }

    if (type !== 'textarea' && !correctAnswer.trim()) {
      setErrorMessage('Укажи правильный ответ');
      return;
    }

    const savedImageBlock = imageBlock ? normalizeTheoryMediaBlock(imageBlock) : null;
    if (savedImageBlock) {
      const mediaError = getTheoryMediaBlockError(savedImageBlock);
      if (mediaError) {
        setErrorMessage(mediaError);
        return;
      }
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      if (editingItemId) {
        await updateLessonPracticeItem({
          itemId: editingItemId,
          type,
          question: question.trim(),
          options: normalizedOptions,
          correctAnswer: type === 'textarea' ? '' : correctAnswer.trim(),
          explanation,
          imageUrl: null,
          imageBlock: savedImageBlock,
        });
      } else {
        await createLessonPracticeItem({
          lessonId: lessonIdParam,
          type,
          question: question.trim(),
          options: normalizedOptions,
          correctAnswer: type === 'textarea' ? '' : correctAnswer.trim(),
          explanation,
          imageUrl: null,
          imageBlock: savedImageBlock,
        });
      }

      resetForm();
      await loadItems();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : editingItemId
            ? 'Не удалось обновить задание'
            : 'Не удалось создать задание';
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (itemId: string) => {
    try {
      await deleteLessonPracticeItem(itemId);
      await loadItems();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось удалить задание';
      setErrorMessage(message);
    }
  };

  const handleStartEdit = (item: LessonPracticeItem) => {
    setEditingItemId(item.id);
    setType(item.type);
    setQuestion(item.question);
    setOptionsText(item.options?.join('\n') ?? '');
    setCorrectAnswer(
      Array.isArray(item.correct_answer) ? item.correct_answer.join('; ') : item.correct_answer,
    );
    setExplanation(item.explanation ?? '');
    setImageBlock(practiceMediaDraftFromItem(item));
  };

  const resetForm = () => {
    setEditingItemId(null);
    setType('multiple_choice');
    setQuestion('');
    setOptionsText('');
    setCorrectAnswer('');
    setExplanation('');
    setImageBlock(null);
  };

  return (
    <AppLayout>
      <div className="flex h-full min-h-0 min-w-0 max-w-full flex-col max-lg:overflow-y-auto lg:overflow-hidden">
        <div className="flex shrink-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-accent">Teacher panel</p>
            <h1 className="mt-2 break-words text-3xl font-bold text-text-primary">
              Практика урока
            </h1>
            <p className="mt-2 break-words text-text-secondary">
              {lesson ? `Урок: ${lesson.title}` : 'Добавляй задания для урока'}
            </p>
          </div>

          <div className="flex w-full min-w-0 sm:w-auto sm:shrink-0">
            <Link
              to={submissionsRoute}
              className="inline-flex min-h-11 w-full items-center justify-center break-words rounded-2xl border border-border bg-surface px-4 py-3 text-center font-medium text-text-primary transition hover:bg-background sm:w-auto"
            >
              Проверка работ
            </Link>
          </div>
        </div>

        <div className="mt-8 grid min-w-0 gap-8 max-lg:flex-none lg:min-h-0 lg:flex-1 lg:grid-cols-[420px_1fr]">
          <div className="flex min-w-0 flex-col rounded-3xl border border-border bg-surface p-6 shadow-sm lg:h-full lg:min-h-0 lg:overflow-y-auto">
            <h2 className="text-xl font-semibold text-text-primary">Добавить задание</h2>

            <form className="mt-6 flex min-w-0 flex-col gap-4 lg:flex-1" onSubmit={handleSubmit}>
              <label className="flex min-w-0 flex-col gap-2">
                <span className="text-sm font-medium text-text-primary">Тип</span>
                <select
                  value={type}
                  onChange={(event) => setType(event.target.value as LessonPracticeItemType)}
                  className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                >
                  {typeOptions.map((option) => (
                    <option key={option} value={option}>
                      {typeLabelMap[option]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex min-w-0 flex-col gap-2">
                <span className="text-sm font-medium text-text-primary">Вопрос</span>
                <textarea
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  rows={4}
                  className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                  placeholder={
                    type === 'textarea'
                      ? 'Например, Напиши небольшое сочинение о своём дне'
                      : 'Например, Как читается かわいい?'
                  }
                  required
                />
              </label>

              <PracticeMediaBlockEditor
                key={editingItemId ?? 'new'}
                lessonId={lessonIdParam}
                value={imageBlock}
                onChange={setImageBlock}
                onUploadingChange={setIsUploadingImage}
                disabled={isSubmitting}
              />

              {type === 'multiple_choice' ? (
                <label className="flex min-w-0 flex-col gap-2">
                  <span className="text-sm font-medium text-text-primary">Варианты ответа</span>
                  <textarea
                    value={optionsText}
                    onChange={(event) => setOptionsText(event.target.value)}
                    rows={5}
                    className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                    placeholder={`kawaii\nkawai\nyasashii`}
                    required
                  />
                </label>
              ) : null}

              {type !== 'textarea' ? (
                <>
                  <label className="flex min-w-0 flex-col gap-2">
                    <span className="text-sm font-medium text-text-primary">Правильный ответ</span>
                    <input
                      type="text"
                      value={correctAnswer}
                      onChange={(event) => setCorrectAnswer(event.target.value)}
                      className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                      placeholder={type === 'input' ? 'Например, 行く; いく' : 'Например, kawaii'}
                      required
                    />
                  </label>

                  {type === 'input' ? (
                    <p className="-mt-1 text-sm text-text-secondary">
                      Если правильных вариантов несколько, разделяй их точкой с запятой.
                      Поддерживаются оба варианта: ; и ；
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-text-secondary">
                  Для задания со свободным ответом правильный ответ не нужен. Его учитель проверяет
                  вручную.
                </div>
              )}

              <label className="flex min-w-0 flex-col gap-2">
                <span className="text-sm font-medium text-text-primary">Пояснение</span>
                <textarea
                  value={explanation}
                  onChange={(event) => setExplanation(event.target.value)}
                  rows={4}
                  className="w-full min-w-0 scroll-mb-[40dvh] rounded-2xl border border-border bg-background px-4 py-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
                  placeholder="Необязательно"
                />
              </label>

              <div className="lg:mt-auto" />

              <button
                type="submit"
                disabled={isSubmitting || isUploadingImage || !question.trim()}
                className="mt-2 inline-flex min-h-11 items-center justify-center rounded-2xl bg-primary px-4 py-3 font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? editingItemId
                    ? 'Сохранение...'
                    : 'Создание...'
                  : editingItemId
                    ? 'Сохранить изменения'
                    : 'Добавить задание'}
              </button>
            </form>

            {editingItemId ? (
              <button
                type="button"
                onClick={resetForm}
                className="mt-2 inline-flex min-h-11 items-center justify-center rounded-2xl border border-border bg-surface px-4 py-3 font-medium text-text-primary transition hover:bg-background"
              >
                Отмена
              </button>
            ) : null}

            {errorMessage ? (
              <p className="mt-4 break-words rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
                {errorMessage}
              </p>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col rounded-3xl border border-border bg-surface p-6 shadow-sm lg:h-full lg:min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold text-text-primary">Список заданий</h2>
              <p className="text-sm text-text-secondary">Всего: {items.length}</p>
            </div>

            {isLoading ? (
              <p className="mt-6 text-text-secondary">Загрузка...</p>
            ) : items.length === 0 ? (
              <p className="mt-6 text-text-secondary">У этого урока пока нет практики.</p>
            ) : (
              <div className="mt-6 min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-auto lg:pr-2">
                <div className="grid gap-4">
                  {items.map((item, index) => (
                    <div
                      key={item.id}
                      className="min-w-0 rounded-3xl border border-border bg-background p-5"
                    >
                      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-text-secondary">
                            Задание {index + 1} · {typeLabelMap[item.type]}
                          </p>

                          <h3 className="mt-1 break-words font-semibold text-text-primary">
                            {item.question}
                          </h3>

                          <PracticeItemMedia
                            imageBlock={item.image_block}
                            imageUrl={item.image_url}
                          />

                          {item.type === 'multiple_choice' && item.options?.length ? (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {item.options.map((option) => (
                                <span
                                  key={option}
                                  className="max-w-full break-words rounded-full border border-border bg-surface px-3 py-1 text-sm text-text-primary"
                                >
                                  {option}
                                </span>
                              ))}
                            </div>
                          ) : null}

                          <p className="mt-3 break-words text-sm text-text-secondary">
                            Правильный ответ:{' '}
                            <span className="text-text-primary">
                              {item.type === 'textarea'
                                ? 'Проверяется вручную'
                                : Array.isArray(item.correct_answer)
                                  ? item.correct_answer.join('; ')
                                  : item.correct_answer || '—'}
                            </span>
                          </p>

                          {item.explanation ? (
                            <p className="mt-2 break-words text-sm text-text-secondary">
                              Пояснение: {item.explanation}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:shrink-0 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-medium text-text-primary transition hover:bg-surface sm:min-h-0 sm:w-auto"
                          >
                            Редактировать
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-accent px-4 py-2 text-sm font-medium text-accent transition hover:bg-secondary sm:min-h-0 sm:w-auto"
                          >
                            Удалить
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
