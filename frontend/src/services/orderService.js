
import adminApi from "./AdminApi";

export const getAdminOrders = async (params = {}) => {
  try {
    const response = await adminApi.get("admin/orders/", {
      params,
    });

    return response.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.detail ||
      "Failed to fetch orders"
    );
  }
};
