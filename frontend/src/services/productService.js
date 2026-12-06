import adminApi from "./AdminApi";

// Get all admin products
export const getProducts = (params = {}) => {
  return adminApi.get("admin/products/", { params });
};

// Get one product
export const getProduct = (id) => {
  return  adminApi.get(`admin/products/${id}/`);
};

// Create product
export const createProduct = (data) => {
  return  adminApi.post("admin/products/", data);
};

// Update product
export const updateProduct = (id, data) => {
  return  adminApi.patch(`admin/products/${id}/`, data);
};

// Soft delete product
export const deleteProduct = (id) => {
  return  adminApi.delete(`admin/products/${id}/delete/`);
};

// Get categories
export const getProductCategories = () => {
  return  adminApi.get("admin/categories/");
};

// Get collections
export const getProductCollections = () => {
  return  adminApi.get("admin/collections/");
};
