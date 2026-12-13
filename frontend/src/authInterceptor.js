// C:\Users\Production\Documents\Phoenix SDB\frontend\src\authInterceptor.js
export function installAuthFetchInterceptor() {
  if (typeof window === "undefined" || window.__phoenixFetchPatched) return;
  window.__phoenixFetchPatched = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input?.url || "";
    const token = localStorage.getItem("phoenix_sdb_token");

    if (token && url.includes("/api/")) {
      const headers = new Headers(init.headers || {});
      if (!headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      init = { ...init, headers };
    }
    return originalFetch(input, init);
  };
}