let logoutRedirectPending = false;

export const beginLogoutRedirect = () => {
  logoutRedirectPending = true;
};

export const cancelLogoutRedirect = () => {
  logoutRedirectPending = false;
};

export const isLogoutRedirectPending = () => logoutRedirectPending;
