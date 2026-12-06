
import adminApi from "./AdminApi";

// Get coupon list
export function getCoupons(params = {}) {
  return adminApi.get("admin/coupons/", { params });
}

// Create coupon
export function createCoupon(data) {
  return adminApi.post("admin/coupons/", data);
}

// Update coupon
export function updateCoupon(id, data) {
  return adminApi.patch(`admin/coupons/${id}/`, data);
}

// Delete coupon
export function deleteCoupon(id) {
  return adminApi.delete(`admin/coupons/${id}/`);
}

// Get single coupon
export function getCoupon(id) {
  return adminApi.get(`admin/coupons/${id}/`);
}