
import axios from "axios";

const api = axios.create({
  baseURL: "/api/accounts/",
});

const refreshApi = axios.create({
  baseURL: "/api/accounts/",
});

// 1. Add access token to every normal API request
api.interceptors.request.use(
  (config) => {
    const accessToken = localStorage.getItem("access");

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// 2. Handle blocked customers and expired tokens
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const errorMessage = error.response?.data?.detail;

    // Blocked customer: automatic logout
    if (
      error.response?.status === 403 &&
      errorMessage ===
        "Your account has been blocked. Please contact support."
    ) {
      localStorage.removeItem("access");
      localStorage.removeItem("refresh");
      localStorage.removeItem("user");
      localStorage.removeItem("currentUser");

      sessionStorage.setItem("blockedCustomerLogout", "true");

      window.location.reload();

      return Promise.reject(error);
    }

    // Refresh expired access token
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      localStorage.getItem("refresh")
    ) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem("refresh");

        const response = await refreshApi.post("token/refresh/", {
          refresh: refreshToken,
        });

        const newAccessToken = response.data.access;

        localStorage.setItem("access", newAccessToken);

        originalRequest.headers.Authorization =
          `Bearer ${newAccessToken}`;

        return api(originalRequest);
      } catch (refreshError) {
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");
        localStorage.removeItem("user");
        localStorage.removeItem("currentUser");

        window.location.reload();

        return Promise.reject(refreshError);
      }
    }
    // Rate limit handling
if (error.response?.status === 429) {
  error.rateLimitMessage =
    error.response.data?.detail ||
    "Too many attempts. Please try again later.";
}

    return Promise.reject(error);
  }
);

// 3. Change Password API
export const changePassword = async (passwordData) => {
  const response = await api.post(
    "change-password/",
    passwordData
  );

  return response.data;
};

export default api;
