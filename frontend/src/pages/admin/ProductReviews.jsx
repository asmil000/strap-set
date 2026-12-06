
import { useEffect, useState } from "react";
import adminApi from "../../services/AdminApi";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";

import "./ProductReviews.css";
import "./Products.css";

function ProductReviews({ onNavigate, onLogout, adminUser }) {
  const [reviews, setReviews] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [page, setPage] = useState(() => {
    const savedPage = Number(
      sessionStorage.getItem("adminReviewsPage")
    );

    return savedPage > 0 ? savedPage : 1;
  });

  const [loading, setLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  useEffect(() => {
    sessionStorage.setItem(
      "adminReviewsPage",
      String(page)
    );
  }, [page]);

  useEffect(() => {
    const delay = setTimeout(() => {
      fetchReviews();
    }, 300);

    return () => clearTimeout(delay);
  }, [search, statusFilter, page]);

  async function fetchReviews() {
    try {
      setIsFetching(true);
      setLoading(true);
      setError("");

      const params = {
        search: search.trim(),
        page,
      };

      if (statusFilter !== "all") {
        params.status = statusFilter;
      }

      const response = await adminApi.get(
        "admin/product-reviews/",
        { params }
      );

      const data = response.data;

      const reviewList = Array.isArray(data)
        ? data
        : data.results || [];

      setReviews(reviewList);
      setTotalCount(data.count ?? reviewList.length);
      setHasNext(Boolean(data.next));
      setHasPrevious(Boolean(data.previous));

    } catch (err) {
      console.error(
        "Review list error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          err.response?.data?.error ||
          "Unable to load product reviews."
      );

    } finally {
      setLoading(false);
      setIsFetching(false);
    }
  }

  function handleSearch(value) {
    setSearch(value);
    setPage(1);
    setSuccess("");
  }

  function handleStatusFilter(value) {
    setStatusFilter(value);
    setPage(1);
    setSuccess("");
  }

  function handlePageChange(newPage) {
    if (
      newPage < 1 ||
      newPage === page ||
      isFetching
    ) {
      return;
    }

    setPage(newPage);
  }

  function handleClear() {
    setSearch("");
    setStatusFilter("all");
    setPage(1);
    setSuccess("");
    setError("");
  }

  async function handleModeration(review) {
    const newStatus =
      review.status === "HIDDEN" ? "APPROVED" : "HIDDEN";

    const action =
      newStatus === "HIDDEN" ? "hide" : "unhide";

    try {
      setActionLoadingId(review.id);
      setError("");
      setSuccess("");

      await adminApi.patch(
        `admin/product-reviews/${review.id}/moderate/`,
        {
          status: newStatus,
        }
      );

      setSuccess(
        newStatus === "HIDDEN"
          ? "Review hidden successfully."
          : "Review made visible successfully."
      );

      await fetchReviews();

    } catch (err) {
      console.error(
        "Review moderation error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          err.response?.data?.error ||
          `Unable to ${action} review.`
      );

    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleDelete(review) {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this review?"
    );

    if (!confirmed) return;

    try {
      setActionLoadingId(review.id);
      setError("");
      setSuccess("");

      await adminApi.delete(
        `admin/product-reviews/${review.id}/moderate/`
      );

      setSuccess("Review deleted successfully.");

      await fetchReviews();

    } catch (err) {
      console.error(
        "Review delete error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          err.response?.data?.error ||
          "Unable to delete review."
      );

    } finally {
      setActionLoadingId(null);
    }
  }

  function formatDate(date) {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function renderStars(rating) {
    const value = Number(rating || 0);

    return (
      <span className="review-stars">
        {"★".repeat(value)}
        {"☆".repeat(Math.max(0, 5 - value))}
        <span className="review-rating-number">
          ({value}/5)
        </span>
      </span>
    );
  }

  function getStatusLabel(reviewStatus) {
    if (reviewStatus === "APPROVED") return "Visible";
    if (reviewStatus === "HIDDEN") return "Hidden";

    return reviewStatus || "-";
  }

  return (
    <div className="admin-customers-layout">
      <AdminSidebar
        activePage="product-reviews"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-customers-main">
        <AdminNavbar
          title="Product Review Management"
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="admin-customers-content">
          <section className="customer-table-card">
            <div className="customer-table-heading">
              <div>
                <h2>Customer Reviews</h2>

                <p>
                  Hide, unhide or delete customer reviews.
                </p>
              </div>

              <span className="customer-total-label">
                {totalCount} Reviews
              </span>
            </div>

            {/* SEARCH AND FILTER */}

            <div className="customer-search-row">
              <div className="customer-search-box">
                <span>⌕</span>

                <input
                  type="text"
                  placeholder="Search customer, product or review..."
                  value={search}
                  onChange={(event) =>
                    handleSearch(event.target.value)
                  }
                />
              </div>

              <select
                className="review-status-filter"
                value={statusFilter}
                onChange={(event) =>
                  handleStatusFilter(event.target.value)
                }
              >
                <option value="all">All Reviews</option>
                <option value="APPROVED">Visible</option>
                <option value="HIDDEN">Hidden</option>
              </select>

              <button
                type="button"
                className="customer-clear-button"
                onClick={handleClear}
              >
                Clear
              </button>
            </div>

            {/* MESSAGES */}

            {error && (
              <div className="customer-error-message">
                {error}
              </div>
            )}

            {success && (
              <div className="review-success-message">
                {success}
              </div>
            )}

            {/* TABLE */}

            <div className="customer-table-wrapper">
              <table className="customer-table product-review-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Rating</th>
                    <th>Review</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7" className="customer-table-message">
                        Loading reviews...
                      </td>
                    </tr>
                  ) : reviews.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="customer-table-message">
                        No reviews found.
                      </td>
                    </tr>
                  ) : (
                    reviews.map((review) => {
                      const isHidden = review.status === "HIDDEN";
                      const isActionLoading =
                        actionLoadingId === review.id;

                      return (
                        <tr key={review.id}>
                          <td>
                            <strong>
                              {review.customer_email || "-"}
                            </strong>
                          </td>

                          <td>
                            <span className="review-product-name">
                              {review.product_name || "-"}
                            </span>
                          </td>

                          <td>
                            {renderStars(review.rating)}
                          </td>

                          <td>
                            <div className="review-content-cell">
                              <strong>
                                {review.title || "No title"}
                              </strong>

                              <p>
                                {review.comment || "No comment"}
                              </p>
                            </div>
                          </td>

                          <td>
                            {formatDate(review.created_at)}
                          </td>

                          <td>
                            <span
                              className={`review-status-badge ${
                                review.status?.toLowerCase()
                              }`}
                            >
                              {getStatusLabel(review.status)}
                            </span>
                          </td>

                          <td>
                            <div className="review-action-buttons">
                              <button
                                type="button"
                                className={
                                  isHidden
                                    ? "review-approve-button"
                                    : "review-reject-button"
                                }
                                onClick={() =>
                                  handleModeration(review)
                                }
                                disabled={isActionLoading}
                              >
                                {isActionLoading
                                  ? "Please wait..."
                                  : isHidden
                                    ? "Unhide"
                                    : "Hide"}
                              </button>

                              <button
                                type="button"
                                className="review-reject-button"
                                onClick={() =>
                                  handleDelete(review)
                                }
                                disabled={isActionLoading}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* PAGINATION */}

            <div className="customer-pagination">
              <span>
                Showing {reviews.length} of {totalCount} reviews
              </span>

              <div className="pagination-buttons">
                <button
                  type="button"
                  disabled={!hasPrevious || isFetching}
                  onClick={() => handlePageChange(page - 1)}
                >
                  ← Previous
                </button>

                <span className="pagination-current-page">
                  {page}
                </span>

                <button
                  type="button"
                  disabled={!hasNext || isFetching}
                  onClick={() => handlePageChange(page + 1)}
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
    </div>
  );
}

export default ProductReviews;
