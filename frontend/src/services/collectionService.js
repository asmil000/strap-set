
import adminApi from "./AdminApi";

// Get all collections
export const getCollections = (params = {}) => {
  return adminApi.get("admin/collections/", { params });
};


// Create collection
export const createCollection = (formData) => {
  return adminApi.post("admin/collections/", formData);
};

// Update collection
export const updateCollection = (id, formData) => {
  return adminApi.patch(`admin/collections/${id}/`, formData);
};

// Delete collection
export const deleteCollection = (id) => {
  return adminApi.delete(`admin/collections/${id}/`);
};
