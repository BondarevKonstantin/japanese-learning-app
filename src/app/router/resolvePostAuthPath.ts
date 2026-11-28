import { matchPath } from 'react-router';
import type { UserRole } from '@/entities/user/model/types';
import { routes } from '@/shared/config/routes';

const protectedPaths = Object.values(routes).filter(
  (path) => path !== routes.home && path !== routes.login && path !== routes.register,
);

const hasControlCharacter = (value: string) => /\p{Cc}/u.test(value);

const isUnchangedLocalPathname = (pathname: string) => {
  try {
    const parsed = new URL(pathname, 'http://localhost');

    return parsed.origin === 'http://localhost' && parsed.pathname === pathname;
  } catch {
    return false;
  }
};

const matchesPath = (pathname: string, path: string) => matchPath(path, pathname) !== null;

const isSafeInternalPathname = (pathname: string) => {
  if (
    !pathname.startsWith('/') ||
    pathname.includes('//') ||
    pathname.includes('\\') ||
    pathname.includes('?') ||
    pathname.includes('#') ||
    hasControlCharacter(pathname) ||
    !isUnchangedLocalPathname(pathname)
  ) {
    return false;
  }

  if (
    matchesPath(pathname, routes.home) ||
    matchesPath(pathname, routes.login) ||
    matchesPath(pathname, routes.register)
  ) {
    return false;
  }

  return protectedPaths.some((path) => matchesPath(pathname, path));
};

type AuthRedirectLocation = {
  pathname: string;
  search: string;
  hash: string;
};

const readOptionalPart = (value: unknown, prefix: '?' | '#') => {
  if (typeof value !== 'string' || value === '') {
    return '';
  }

  if (!value.startsWith(prefix) || value.includes('\\') || hasControlCharacter(value)) {
    return '';
  }

  return value;
};

const readAuthRedirectLocation = (state: unknown): AuthRedirectLocation | null => {
  if (typeof state !== 'object' || state === null || !('from' in state)) {
    return null;
  }

  const from = state.from;

  if (typeof from !== 'object' || from === null || !('pathname' in from)) {
    return null;
  }

  const { pathname } = from;

  if (typeof pathname !== 'string' || !isSafeInternalPathname(pathname)) {
    return null;
  }

  return {
    pathname,
    search: 'search' in from ? readOptionalPart(from.search, '?') : '',
    hash: 'hash' in from ? readOptionalPart(from.hash, '#') : '',
  };
};

export const toAuthLinkState = (state: unknown) => {
  const from = readAuthRedirectLocation(state);

  if (!from) {
    return undefined;
  }

  return { from };
};

export const resolvePostAuthPath = (state: unknown, role: UserRole | null) => {
  const from = readAuthRedirectLocation(state);

  if (from) {
    return `${from.pathname}${from.search}${from.hash}`;
  }

  if (role === 'teacher') {
    return routes.teacherCourses;
  }

  return routes.courses;
};
