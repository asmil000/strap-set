
import { useEffect, useState } from "react";

import {
  getCoupons,
  deleteCoupon,
  updateCoupon,
} from "../../services/couponService";

import CouponForm from "./CouponForm";

import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";

import "./Coupons.css";

function Coupons({ onNavigate, onLogout, adminUser }) {
  const [coupons, setCoupons] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedCoupon, setSelectedCoupon] = useState(null);

  const [showCouponModal, setShowCouponModal] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState(null);

  useEffect(() => {
    const delay = setTimeout(() => {
      fetchCoupons();
    }, 300);

    return () => clearTimeout(delay);
  }, [search, page]);

  async function fetchCoupons() {
    try {
      setLoading(true);
      setError("");

      const response = await getCoupons({
        search: search.trim(),
        page,
      });

      const data = response.data;

      setCoupons(data.results || data);
      setTotalCount(data.count ?? data.length ?? 0);
      setHasNext(Boolean(data.next));
      setHasPrevious(Boolean(data.previous));
    } catch (err) {
      console.error(
        "Coupon list error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          "Unable to load coupons. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setEditingCouponId(null);
    setShowCouponModal(true);
  }

  function openEditModal(couponId) {
    setEditingCouponId(couponId);
    setShowCouponModal(true);
  }

  function handleCouponSaved() {
    setShowCouponModal(false);
    setEditingCouponId(null);
    fetchCoupons();
  }

  function closeCouponModal() {
    setShowCouponModal(false);
    setEditingCouponId(null);
  }

  function handleClear() {
    setSearch("");
    setPage(1);
  }

  async function handleDelete() {
    if (!selectedCoupon) return;

    try {
      await deleteCoupon(selectedCoupon.id);

      setSelectedCoupon(null);

      if (coupons.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        fetchCoupons();
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to delete coupon."
      );

      setSelectedCoupon(null);
    }
  }

  async function handleStatusToggle(coupon) {
    try {
      await updateCoupon(coupon.id, {
        coupon_status:
          coupon.coupon_status === "ACTIVE"
            ? "INACTIVE"
            : "ACTIVE",
      });

      fetchCoupons();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to update coupon status."
      );
    }
  }

  return (
    <div className="admin-customers-layout">
      <AdminSidebar
        activeItem="Coupons"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-customers-main">
        <AdminNavbar
          title="Coupon Management"
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="admin-customers-content">
          <section className="customer-table-card">
            <div className="customer-table-heading">
              <div>
                <h2>Coupon List</h2>
                <p>
                  View and manage your store coupons.
                </p>
              </div>

              <div className="coupon-heading-actions">
                <span className="customer-total-label">
                  {totalCount} Coupons
                </span>

                <button
                  type="button"
                  className="coupon-add-button"
                  onClick={openCreateModal}
                >
                  + Add Coupon
                </button>
              </div>
            </div>

            <div className="customer-search-row">
              <div className="customer-search-box">
                <span>⌕</span>

                <input
                  type="text"
                  placeholder="Search coupons..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <button
                type="button"
                className="customer-clear-button"
                onClick={handleClear}
              >
                Clear
              </button>
            </div>

            {error && (
              <div className="customer-error-message">
                {error}
              </div>
            )}

            <div className="customer-table-wrapper">
              <table className="customer-table coupon-list-table">
                <thead>
                  <tr>
                    <th>Coupon Code</th>
                    <th>Discount</th>
                    <th>Minimum Order</th>
                    <th>Usage</th>
                    <th>Start Date</th>
                    <th>Expiry Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan="8"
                        className="customer-table-message"
                      >
                        Loading coupons...
                      </td>
                    </tr>
                  ) : coupons.length === 0 ? (
                    <tr>
                      <td
                        colSpan="8"
                        className="customer-table-message"
                      >
                        No coupons found.
                      </td>
                    </tr>
                  ) : (
                    coupons.map((coupon) => (
                      <tr key={coupon.id}>
                        <td>
                          <strong className="coupon-code">
                            {coupon.code}
                          </strong>
                        </td>

                        <td>
                          {coupon.discount_type === "PERCENTAGE"
                            ? `${coupon.discount_value}%`
                            : `₹${Number(
                                coupon.discount_value
                              ).toLocaleString("en-IN")}`}
                        </td>

                        <td>
                          ₹
                          {Number(
                            coupon.minimum_order_amount || 0
                          ).toLocaleString("en-IN")}
                        </td>

                        <td>
                          {coupon.used_count || 0}
                          {" / "}
                          {coupon.usage_limit ?? "Unlimited"}
                        </td>

                        <td>
                          {coupon.start_date
                            ? new Date(
                                coupon.start_date
                              ).toLocaleDateString("en-IN")
                            : "-"}
                        </td>

                        <td>
                          {coupon.expiry_date
                            ? new Date(
                                coupon.expiry_date
                              ).toLocaleDateString("en-IN")
                            : "-"}
                        </td>

                        <td>
                          <span
                            className={`coupon-status ${
                              coupon.coupon_status === "ACTIVE"
                                ? "coupon-active"
                                : "coupon-inactive"
                            }`}
                          >
                            {coupon.coupon_status}
                          </span>
                        </td>

                        <td>
                          <div className="coupon-action-buttons">
                            <button
                              type="button"
                              onClick={() =>
                                openEditModal(coupon.id)
                              }
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleStatusToggle(coupon)
                              }
                            >
                              {coupon.coupon_status === "ACTIVE"
                                ? "Deactivate"
                                : "Activate"}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCoupon(coupon)
                              }
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="customer-pagination">
              <span>
                Showing {coupons.length} of {totalCount} coupons
              </span>

              <div className="pagination-buttons">
                <button
                  type="button"
                  disabled={!hasPrevious || loading}
                  onClick={() =>
                    setPage((current) => current - 1)
                  }
                >
                  ← Previous
                </button>

                <span className="pagination-current-page">
                  {page}
                </span>

                <button
                  type="button"
                  disabled={!hasNext || loading}
                  onClick={() =>
                    setPage((current) => current + 1)
                  }
                >
                  Next →
                </button>
              </div>
            </div>
          </section>

          <footer className="admin-customers-footer">
            © 2026 STRAP SET. All rights reserved.
          </footer>
        </section>
      </main>

      {/* COUPON CREATE / EDIT MODAL */}
      {showCouponModal && (
        <CouponForm
          key={editingCouponId ?? "new-coupon"}
          couponId={editingCouponId}
          onClose={closeCouponModal}
          onSaved={handleCouponSaved}
        />
      )}

      {/* DELETE CONFIRMATION */}
      {selectedCoupon && (
        <div className="product-modal-overlay">
          <div
            className="product-confirm-modal"
            role="dialog"
            aria-modal="true"
          >
            <h2>Delete Coupon?</h2>

            <p>
              Are you sure you want to delete coupon "
              {selectedCoupon.code}"?
            </p>

            <div className="product-modal-actions">
              <button
                type="button"
                onClick={() => setSelectedCoupon(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDelete}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Coupons;
