
import adminApi from "./AdminApi";

// Get all categories

export const getCategories = (params = {}) => {
  return adminApi.get("admin/categories/", { params });
};


// Create category
export const createCategory = (formData) => {
  return adminApi.post("admin/categories/", formData);
};

// Update category
export const updateCategory = (id, formData) => {
  return adminApi.patch(`admin/categories/${id}/`, formData);
};

// Delete category
export const deleteCategory = (id) => {
  return adminApi.delete(`admin/categories/${id}/delete/`);
};
