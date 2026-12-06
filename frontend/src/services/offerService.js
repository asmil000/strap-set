
import adminApi from "./AdminApi";

// Get all offers
export function getOffers(params = {}) {
  return adminApi.get("admin/offers/", { params });
}

// Get single offer
export function getOffer(id) {
  return adminApi.get(`admin/offers/${id}/`);
}

// Create offer
export function createOffer(data) {
  return adminApi.post("admin/offers/", data);
}

// Update offer
export function updateOffer(id, data) {
  return adminApi.patch(`admin/offers/${id}/`, data);
}

// Delete offer
export function deleteOffer(id) {
  return adminApi.delete(`admin/offers/${id}/`);
}
