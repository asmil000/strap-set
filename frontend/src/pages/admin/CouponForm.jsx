
import { useEffect, useState } from "react";

import {
  createCoupon,
  getCoupon,
  updateCoupon,
} from "../../services/couponService";

import "./Coupons.css";

function CouponForm({ couponId, onClose, onSaved }) {
  const isEdit = Boolean(couponId);

  const [formData, setFormData] = useState({
    code: "",
    description: "",
    discount_type: "PERCENTAGE",
    discount_value: "",
    minimum_order_amount: "0",
    maximum_discount: "",
    usage_limit: "",
    per_user_usage_limit: "1",
    start_date: "",
    expiry_date: "",
    coupon_status: "ACTIVE",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!couponId) return;

    async function fetchCoupon() {
      try {
        setLoading(true);
        setError("");

        const response = await getCoupon(couponId);
        const coupon = response.data;

        function formatDate(dateString) {
          if (!dateString) return "";

          const date = new Date(dateString);

          const day = String(date.getDate()).padStart(2, "0");
          const month = String(date.getMonth() + 1).padStart(2, "0");
          const year = date.getFullYear();

          return `${day}-${month}-${year}`;
        }

        setFormData({
          code: coupon.code || "",
          description: coupon.description || "",
          discount_type: coupon.discount_type || "PERCENTAGE",
          discount_value: coupon.discount_value || "",
          minimum_order_amount:
            coupon.minimum_order_amount ?? "0",
          maximum_discount: coupon.maximum_discount ?? "",
          usage_limit: coupon.usage_limit ?? "",
          per_user_usage_limit:
            coupon.per_user_usage_limit ?? "1",
          start_date: formatDate(coupon.start_date),
          expiry_date: formatDate(coupon.expiry_date),
          coupon_status: coupon.coupon_status || "ACTIVE",
        });
      } catch (err) {
        console.error(
          "Coupon fetch error:",
          err.response?.data || err
        );

        setError("Unable to load coupon details.");
      } finally {
        setLoading(false);
      }
    }

    fetchCoupon();
  }, [couponId]);

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && !loading) {
        onClose?.();
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [loading, onClose]);

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: name === "code" ? value.toUpperCase() : value,
    }));
  }

  function handleDateChange(event) {
    const { name, value } = event.target;

    let formattedValue = value.replace(/\D/g, "");

    if (formattedValue.length > 2) {
      formattedValue =
        formattedValue.slice(0, 2) +
        "-" +
        formattedValue.slice(2);
    }

    if (formattedValue.length > 5) {
      formattedValue =
        formattedValue.slice(0, 5) +
        "-" +
        formattedValue.slice(5, 9);
    }

    setFormData((previous) => ({
      ...previous,
      [name]: formattedValue,
    }));
  }

  function parseDate(dateString) {
    const match = dateString.match(
      /^(\d{2})-(\d{2})-(\d{4})$/
    );

    if (!match) return null;

    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  function toBackendDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}T00:00:00`;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!formData.code.trim()) {
      setError("Coupon code is required.");
      return;
    }

    if (
      !formData.discount_value ||
      Number(formData.discount_value) <= 0
    ) {
      setError("Enter a valid discount value.");
      return;
    }

    if (
      formData.discount_type === "PERCENTAGE" &&
      Number(formData.discount_value) > 100
    ) {
      setError("Percentage discount cannot exceed 100%.");
      return;
    }

    if (!formData.start_date || !formData.expiry_date) {
      setError("Start date and expiry date are required.");
      return;
    }

    const startDate = parseDate(formData.start_date);
    const expiryDate = parseDate(formData.expiry_date);

    if (!startDate) {
      setError(
        "Enter a valid Start Date in DD-MM-YYYY format."
      );
      return;
    }

    if (!expiryDate) {
      setError(
        "Enter a valid Expiry Date in DD-MM-YYYY format."
      );
      return;
    }

    if (expiryDate <= startDate) {
      setError("Expiry date must be after the start date.");
      return;
    }

    const payload = {
      ...formData,
      code: formData.code.trim(),
      maximum_discount: formData.maximum_discount || null,
      usage_limit: formData.usage_limit || null,
      per_user_usage_limit:
        formData.per_user_usage_limit || null,
      start_date: toBackendDate(startDate),
      expiry_date: toBackendDate(expiryDate),
    };

    try {
      setLoading(true);

      if (isEdit) {
        await updateCoupon(couponId, payload);
      } else {
        await createCoupon(payload);
      }

      onSaved?.();
    } catch (err) {
      console.error(
        "Coupon save error:",
        err.response?.data || err
      );

      const response = err.response?.data;

      if (response && typeof response === "object") {
        const messages = Object.entries(response)
          .map(([field, errors]) => {
            const message = Array.isArray(errors)
              ? errors.join(" ")
              : String(errors);

            return `${field}: ${message}`;
          })
          .join("\n");

        setError(messages || "Unable to save coupon.");
      } else {
        setError("Unable to save coupon. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="coupon-modal-overlay"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !loading
        ) {
          onClose?.();
        }
      }}
    >
      <div
        className="coupon-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="coupon-modal-title"
      >
        <div className="coupon-modal-header">
          <div>
            <h2 id="coupon-modal-title">
              {isEdit ? "Edit Coupon" : "Add New Coupon"}
            </h2>

            <p>
              {isEdit
                ? "Update the discount coupon details."
                : "Create a discount coupon for your customers."}
            </p>
          </div>

          <button
            type="button"
            className="coupon-modal-close"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>

        <div className="coupon-modal-body">
          {error && (
            <div className="coupon-form-error">
              {error}
            </div>
          )}

          {loading && isEdit && !formData.code ? (
            <div className="coupon-form-card">
              <p>Loading coupon details...</p>
            </div>
          ) : (
            <div className="coupon-form-card">
              <form
                className="coupon-form-grid"
                onSubmit={handleSubmit}
              >
                <div className="coupon-form-group">
                  <label htmlFor="code">Coupon Code *</label>

                  <input
                    id="code"
                    name="code"
                    value={formData.code}
                    onChange={handleChange}
                    placeholder="Example: SAVE20"
                    required
                  />
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="discount_type">
                    Discount Type *
                  </label>

                  <select
                    id="discount_type"
                    name="discount_type"
                    value={formData.discount_type}
                    onChange={handleChange}
                  >
                    <option value="PERCENTAGE">
                      Percentage
                    </option>
                    <option value="FIXED">
                      Fixed Amount
                    </option>
                  </select>
                </div>

                <div className="coupon-form-group full-width">
                  <label htmlFor="description">
                    Description
                  </label>

                  <textarea
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Enter coupon description"
                  />
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="discount_value">
                    Discount Value *
                  </label>

                  <input
                    id="discount_value"
                    type="number"
                    name="discount_value"
                    value={formData.discount_value}
                    onChange={handleChange}
                    min="0.01"
                    step="0.01"
                    required
                  />
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="minimum_order_amount">
                    Minimum Order Amount
                  </label>

                  <input
                    id="minimum_order_amount"
                    type="number"
                    name="minimum_order_amount"
                    value={formData.minimum_order_amount}
                    onChange={handleChange}
                    min="0"
                    step="0.01"
                  />
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="maximum_discount">
                    Maximum Discount
                  </label>

                  <input
                    id="maximum_discount"
                    type="number"
                    name="maximum_discount"
                    value={formData.maximum_discount}
                    onChange={handleChange}
                    min="0"
                    step="0.01"
                    placeholder="No limit"
                  />
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="usage_limit">
                    Total Usage Limit
                  </label>

                  <input
                    id="usage_limit"
                    type="number"
                    name="usage_limit"
                    value={formData.usage_limit}
                    onChange={handleChange}
                    min="1"
                    placeholder="Unlimited"
                  />
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="per_user_usage_limit">
                    Per User Usage Limit
                  </label>

                  <input
                    id="per_user_usage_limit"
                    type="number"
                    name="per_user_usage_limit"
                    value={formData.per_user_usage_limit}
                    onChange={handleChange}
                    min="1"
                  />
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="start_date">
                    Start Date *
                  </label>

                  <input
                    id="start_date"
                    type="text"
                    name="start_date"
                    value={formData.start_date}
                    onChange={handleDateChange}
                    placeholder="DD-MM-YYYY"
                    maxLength={10}
                    inputMode="numeric"
                    required
                  />

                  <small>Format: DD-MM-YYYY</small>
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="expiry_date">
                    Expiry Date *
                  </label>

                  <input
                    id="expiry_date"
                    type="text"
                    name="expiry_date"
                    value={formData.expiry_date}
                    onChange={handleDateChange}
                    placeholder="DD-MM-YYYY"
                    maxLength={10}
                    inputMode="numeric"
                    required
                  />

                  <small>Format: DD-MM-YYYY</small>
                </div>

                <div className="coupon-form-group">
                  <label htmlFor="coupon_status">
                    Status
                  </label>

                  <select
                    id="coupon_status"
                    name="coupon_status"
                    value={formData.coupon_status}
                    onChange={handleChange}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>

                <div className="coupon-form-actions">
                  <button
                    type="button"
                    className="coupon-form-cancel"
                    onClick={onClose}
                    disabled={loading}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="coupon-form-submit"
                    disabled={loading}
                  >
                    {loading
                      ? isEdit
                        ? "Updating..."
                        : "Creating..."
                      : isEdit
                        ? "Update Coupon"
                        : "Create Coupon"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CouponForm;
