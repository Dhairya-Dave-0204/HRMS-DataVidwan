import axios from "axios";

const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

const apiClient = axios.create({
  baseURL: base.endsWith("/api/v1") ? base : base + "/api/v1",
  withCredentials: true,
  timeout: 15000,
});

export default apiClient;

export function connectAuth({ getSession, renew, clear }) {
  const origin = new URL(apiClient.defaults.baseURL, window.location.href).origin;
  const request = apiClient.interceptors.request.use((config) => {
    const target = new URL(apiClient.getUri(config), window.location.href);
    if (target.origin !== origin) {
      throw new Error("Unexpected API origin.");
    }

    const session = getSession();
    if (config.authUser && config.authUser !== session?.user.id) {
      throw new Error("Account changed.");
    }
    const token = session?.accessToken;
    if (token && !config.skipAuth) {
      config.authUser = session.user.id;
      config.headers.set("Authorization", "Bearer " + token);
    }
    return config;
  });

  const response = apiClient.interceptors.response.use(undefined, async (error) => {
    const { config, response } = error;
    const sent = config?.headers?.get("Authorization");
    if (response?.status !== 401 || config?.skipAuth || !sent || !getSession()) {
      throw error;
    }

    const current = sent === "Bearer " + getSession().accessToken;
    if (config.retried || response.data?.message !== "Access token expired.") {
      if (current) clear();
      throw error;
    }

    // A late 401 may arrive after another request already renewed the token.
    config.retried = true;
    if (current) await renew();
    if (!getSession()) throw error;
    return apiClient.request(config);
  });

  return () => {
    apiClient.interceptors.request.eject(request);
    apiClient.interceptors.response.eject(response);
  };
}
