import axios from "axios";

const adminApi = axios.create({
  baseURL: "/api/accounts/",
});

// Attach admin access token to every request
adminApi.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("adminAccess");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Automatically refresh expired admin access token
adminApi.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("token/refresh/")
    ) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem("adminRefresh");

      if (!refreshToken) {
        clearAdminSession();
        return Promise.reject(error);
      }

      try {
        const response = await axios.post(
          "/api/accounts/token/refresh/",
          {
            refresh: refreshToken,
          }
        );

        const newAccessToken = response.data.access;

        localStorage.setItem("adminAccess", newAccessToken);

        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

        return adminApi(originalRequest);
      } catch (refreshError) {
        clearAdminSession();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

function clearAdminSession() {
  localStorage.removeItem("adminAccess");
  localStorage.removeItem("adminRefresh");
  localStorage.removeItem("adminUser");

  if (window.location.pathname !== "/admin/login") {
    window.location.replace("/admin/login");
  }
}

export default adminApi;