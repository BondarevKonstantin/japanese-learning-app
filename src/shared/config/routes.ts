export const routes = {
  home: '/',
  register: '/register',
  login: '/login',

  teacherCourses: '/teacher/courses',
  teacherCreateCourse: '/teacher/courses/create',
  teacherEditCourse: '/teacher/courses/:courseId/edit',
  teacherCoursePreview: '/teacher/courses/:courseId/preview',

  teacherCourseLessons: '/teacher/courses/:courseId/lessons',
  teacherCreateLesson: '/teacher/courses/:courseId/lessons/create',
  teacherEditLesson: '/teacher/courses/:courseId/lessons/:lessonId/edit',
  teacherLessonPreview: '/teacher/courses/:courseId/lessons/:lessonId/preview',
  teacherLessonPractice: '/teacher/courses/:courseId/lessons/:lessonId/practice',

  teacherGachaCards: '/teacher/courses/:courseId/gacha/cards',
  teacherCourseGifts: '/teacher/courses/:courseId/gifts',

  courses: '/courses',
  course: '/courses/:courseId',
  lesson: '/courses/:courseId/lessons/:lessonId',
  lessonResults: '/courses/:courseId/lessons/:lessonId/results',

  courseGacha: '/courses/:courseId/gacha',
  courseGachaPlay: '/courses/:courseId/gacha/play',
  courseCollection: '/courses/:courseId/collection',

  teacherSubmissions: '/teacher/submissions',

  teacherLessonSubmissions: '/teacher/courses/:courseId/lessons/:lessonId/submissions',

  teacherLessonSubmissionReview:
    '/teacher/courses/:courseId/lessons/:lessonId/submissions/:submissionId',
} as const;
