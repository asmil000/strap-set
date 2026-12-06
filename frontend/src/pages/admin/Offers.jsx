import { useEffect, useState } from "react";

import {
  getOffers,
  deleteOffer,
  updateOffer,
} from "../../services/offerService";

import AdminNavbar from "../../components/AdminNavbar";
import AdminSidebar from "../../components/AdminSideBar";
import OfferForm from "./OfferForm";

import "./Offers.css";
import "./Products.css";

function Offers({
  onNavigate,
  onLogout,
  adminUser,
  setAdminToast,
}) {
  const [offers, setOffers] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedOffer, setSelectedOffer] = useState(null);

  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [showOfferModal, setShowOfferModal] = useState(false);
  const [editingOfferId, setEditingOfferId] = useState(null);

  useEffect(() => {
    const delay = setTimeout(() => {
      fetchOffers();
    }, 300);

    return () => clearTimeout(delay);
  }, [search, page]);

  async function fetchOffers() {
    try {
      setLoading(true);
      setError("");

      const response = await getOffers({
        search: search.trim(),
        page,
      });

      const data = response.data;

      setOffers(data.results || data);
      setTotalCount(data.count ?? data.length ?? 0);
      setHasNext(Boolean(data.next));
      setHasPrevious(Boolean(data.previous));
    } catch (err) {
      console.error(
        "Offer list error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          "Unable to load offers. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSearch(value) {
    setSearch(value);
    setPage(1);
  }

  function handleClear() {
    setSearch("");
    setPage(1);
  }

  function openCreateModal() {
    setEditingOfferId(null);
    setShowOfferModal(true);
  }

  function openEditModal(offerId) {
    setEditingOfferId(offerId);
    setShowOfferModal(true);
  }

  function closeOfferModal() {
    setShowOfferModal(false);
    setEditingOfferId(null);
  }

  function handleOfferSaved() {
    closeOfferModal();
    fetchOffers();
  }

  async function handleDelete() {
    if (!selectedOffer) return;

    try {
      await deleteOffer(selectedOffer.id);

      setSelectedOffer(null);
      fetchOffers();
    } catch (err) {
      console.error(
        "Delete offer error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          "Unable to delete offer."
      );

      setSelectedOffer(null);
    }
  }

  async function handleStatusToggle(offer) {
    try {
      await updateOffer(offer.id, {
        is_active: !offer.is_active,
      });

      fetchOffers();
    } catch (err) {
      console.error(
        "Update offer error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          "Unable to update offer status."
      );
    }
  }

  return (
    <div className="admin-customers-layout">

      <AdminSidebar
        activePage="offers"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-customers-main">

        <AdminNavbar
          title="Offer Management"
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="admin-customers-content">

          <section className="customer-table-card">

            {/* HEADING + COUNT + ADD OFFER */}

            <div className="customer-table-heading">

              <div>
                <h2>Offer List</h2>
                <p>View and manage your store offers.</p>
              </div>

              <div className="offer-heading-actions">

                <span className="customer-total-label">
                  {totalCount} Offers
                </span>

                <button
                  type="button"
                  className="offer-add-button"
                  onClick={openCreateModal}
                >
                  + Add Offer
                </button>

              </div>

            </div>

            {/* SEARCH */}

            <div className="customer-search-row">

              <div className="customer-search-box">
                <span>⌕</span>

                <input
                  type="text"
                  placeholder="Search offers..."
                  value={search}
                  onChange={(event) =>
                    handleSearch(event.target.value)
                  }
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

            {/* ERROR */}

            {error && (
              <div className="customer-error-message">
                {error}
              </div>
            )}

            {/* OFFER TABLE */}

            <div className="customer-table-wrapper">

              <table className="customer-table offer-list-table">

                <thead>
                  <tr>
                    <th>Offer Name</th>
                    <th>Offer Type</th>
                    <th>Discount</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Home Display</th>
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
                        Loading offers...
                      </td>
                    </tr>

                  ) : offers.length === 0 ? (

                    <tr>
                      <td
                        colSpan="8"
                        className="customer-table-message"
                      >
                        No offers found.
                      </td>
                    </tr>

                  ) : (

                    offers.map((offer) => (

                      <tr key={offer.id}>

                        <td>
                          <strong className="offer-name">
                            {offer.name}
                          </strong>
                        </td>

                        <td>{offer.offer_type}</td>

                        <td>
                          {offer.discount_type === "PERCENTAGE"
                            ? `${offer.discount_value}%`
                            : `₹${Number(
                                offer.discount_value
                              ).toLocaleString("en-IN")}`}
                        </td>

                        <td>
                          {offer.start_date
                            ? new Date(
                                offer.start_date
                              ).toLocaleDateString("en-IN")
                            : "-"}
                        </td>

                        <td>
                          {offer.end_date
                            ? new Date(
                                offer.end_date
                              ).toLocaleDateString("en-IN")
                            : "-"}
                        </td>

                        <td>
                          {offer.show_on_home ? "Yes" : "No"}
                        </td>

                        <td>
                          <span
                            className={`offer-status ${
                              offer.is_active
                                ? "offer-active"
                                : "offer-inactive"
                            }`}
                          >
                            {offer.is_active
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </td>

                        <td>
                          <div className="offer-action-buttons">

                            <button
                              type="button"
                              onClick={() =>
                                openEditModal(offer.id)
                              }
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleStatusToggle(offer)
                              }
                            >
                              {offer.is_active
                                ? "Deactivate"
                                : "Activate"}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedOffer(offer)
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

            {/* PAGINATION */}

            <div className="customer-pagination">

              <span>
                Showing {offers.length} of {totalCount} offers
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

      {/* CREATE / EDIT OFFER MODAL */}

      {showOfferModal && (
        <OfferForm
          offerId={editingOfferId}
          onClose={closeOfferModal}
          onSaved={handleOfferSaved}
          setAdminToast={setAdminToast}
        />
      )}

      {/* DELETE CONFIRMATION MODAL */}

      {selectedOffer && (

        <div className="product-modal-overlay">

          <div
            className="product-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-offer-title"
          >

            <h2 id="delete-offer-title">
              Delete Offer?
            </h2>

            <p>
              Are you sure you want to delete offer "
              {selectedOffer.name}"?
            </p>

            <div className="product-modal-actions">

              <button
                type="button"
                onClick={() => setSelectedOffer(null)}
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

export default Offers;