
import { useState, useEffect } from "react";

import adminApi from "../../services/AdminApi";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";

import "./CustomerDetails.css";

function CustomerDetails({
  customer,
  onBack,
  onNavigate,
  onLogout,
  onCustomerUpdated,
  adminUser,
}) {
  const [currentCustomer, setCurrentCustomer] = useState(customer);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setCurrentCustomer(customer);
  }, [customer]);

  if (!currentCustomer) {
    return (
      <div className="customer-details-empty">
        <p>Customer information not found.</p>

        <button onClick={onBack}>
          Back to Customers
        </button>
      </div>
    );
  }

  const isBlocked =
    currentCustomer.account_status === "BLOCKED";

  const action = isBlocked ? "unblock" : "block";

  const fullName =
    `${currentCustomer.first_name || ""} ${
      currentCustomer.last_name || ""
    }`.trim() || "Customer";

  async function handleStatusChange() {
    try {
      setLoading(true);
      setError("");
      setSuccess("");

      const response = await adminApi.post(
        `admin/users/${currentCustomer.id}/${action}/`
      );

      const updatedCustomer = {
        ...currentCustomer,
        account_status:
          response.data.account_status ||
          (action === "block" ? "BLOCKED" : "ACTIVE"),
      };

      setCurrentCustomer(updatedCustomer);
      onCustomerUpdated?.(updatedCustomer);

      setSuccess(response.data.message);
      setShowConfirm(false);
    } catch (err) {
      console.error(
        "Customer status update error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          "Unable to update customer status. Please try again."
      );

      setShowConfirm(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-customer-details-layout">
      <AdminSidebar
        activeItem="Customers"
        onNavigate={(page) => {
          if (page === "customers") {
            onBack?.();
          } else {
            onNavigate?.(page);
          }
        }}
        onLogout={onLogout}
      />

      <main className="admin-customer-details-main">
        <AdminNavbar
  title="Customer Management"
  onNavigate={onNavigate}
  adminUser={adminUser}
/>

        <section className="admin-customer-details-content">
          <button
            type="button"
            className="customer-back-button"
            onClick={onBack}
          >
            ← Back to Customers
          </button>

          {error && (
            <div className="details-alert error">
              {error}
            </div>
          )}

          {success && (
            <div
              className={`details-alert ${
                currentCustomer.account_status === "BLOCKED"
                  ? "blocked-success"
                  : "success"
              }`}
            >
              {success}
            </div>
          )}

          <section className="customer-profile-card">
            <div className="customer-profile-avatar">
              {fullName.charAt(0).toUpperCase()}
            </div>

            <div className="customer-profile-main-info">
              <h2>{fullName}</h2>

              <p>{currentCustomer.email}</p>

              <span
                className={`customer-status ${
                  isBlocked ? "status-blocked" : "status-active"
                }`}
              >
                {currentCustomer.account_status}
              </span>
            </div>

            <button
              type="button"
              className={`customer-status-action ${
                isBlocked ? "unblock-action" : "block-action"
              }`}
              onClick={() => setShowConfirm(true)}
              disabled={loading}
            >
              {isBlocked ? "Unblock Customer" : "Block Customer"}
            </button>
          </section>

          <section className="customer-information-card">
            <div className="customer-information-heading">
              <h2>Personal Information</h2>

              <p>Customer's registered account details</p>
            </div>

            <div className="customer-information-grid">
              <div className="customer-information-item">
                <span>First Name</span>
                <strong>
                  {currentCustomer.first_name || "Not provided"}
                </strong>
              </div>

              <div className="customer-information-item">
                <span>Last Name</span>
                <strong>
                  {currentCustomer.last_name || "Not provided"}
                </strong>
              </div>

              <div className="customer-information-item">
                <span>Email Address</span>
                <strong>
                  {currentCustomer.email || "Not provided"}
                </strong>
              </div>

              <div className="customer-information-item">
                <span>Phone Number</span>
                <strong>
                  {currentCustomer.phone || "Not provided"}
                </strong>
              </div>

              <div className="customer-information-item">
                <span>Customer ID</span>
                <strong>#{currentCustomer.id}</strong>
              </div>

              <div className="customer-information-item">
                <span>Joined Date</span>
                <strong>
                  {currentCustomer.created_at
                    ? new Date(
                        currentCustomer.created_at
                      ).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })
                    : "Not available"}
                </strong>
              </div>
            </div>
          </section>

          <footer className="admin-customers-footer">
            © 2026 STRAP SET. All rights reserved.
          </footer>
        </section>
      </main>

      {showConfirm && (
        <div
          className="customer-confirm-overlay"
          onClick={() => !loading && setShowConfirm(false)}
        >
          <div
            className="customer-confirm-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className={`confirm-modal-icon ${
                isBlocked
                  ? "confirm-unblock-icon"
                  : "confirm-block-icon"
              }`}
            >
              {isBlocked ? "✓" : "!"}
            </div>

            <h2>
              {isBlocked ? "Unblock Customer?" : "Block Customer?"}
            </h2>

            <p>
              Are you sure you want to {action}{" "}
              <strong>{fullName}</strong>?

              {isBlocked
                ? " This customer will be able to access their account again."
                : " This customer will no longer be able to access protected customer features."}
            </p>

            <div className="confirm-modal-actions">
              <button
                type="button"
                className="confirm-cancel-button"
                onClick={() => setShowConfirm(false)}
                disabled={loading}
              >
                Cancel
              </button>

              <button
                type="button"
                className={`confirm-action-button ${
                  isBlocked ? "unblock-action" : "block-action"
                }`}
                onClick={handleStatusChange}
                disabled={loading}
              >
                {loading
                  ? "Please wait..."
                  : isBlocked
                    ? "Yes, Unblock"
                    : "Yes, Block"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CustomerDetails;
