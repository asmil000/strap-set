
import { useEffect, useState } from "react";
import api from "../../services/api";
import AddressForm from "./AddressForm";
import "./Addresses.css";
import "../profile/Profile.css";
import Navbar from "../../components/Navbar";

import AccountSidebar from "../../components/AccountSidebar";

function Addresses({ user, onProfile,  onLogout,searchQuery,
  onSearchChange,onNavigate
}) {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [deleteAddressId, setDeleteAddressId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const initials =
    (
      `${user?.first_name?.[0] || ""}${user?.last_name?.[0] || ""}`
    ).toUpperCase() || "U";

  const profileImage = user?.profile_image;

  useEffect(() => {
    fetchAddresses();
  }, []);

  // FETCH ADDRESSES
  async function fetchAddresses() {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("addresses/");
      setAddresses(response.data);
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "Unable to load addresses. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // ADD ADDRESS
  async function handleSaveAddress(formData) {
    await api.post("addresses/", formData);

    setShowAddressForm(false);
    setSelectedAddress(null);

    await fetchAddresses();
  }

  // EDIT ADDRESS
  async function handleEditAddress(addressId, formData) {
    await api.patch(`addresses/${addressId}/`, formData);

    setShowAddressForm(false);
    setSelectedAddress(null);

    await fetchAddresses();
  }

  // OPEN ADD FORM
  function handleAddAddress() {
    setSelectedAddress(null);
    setShowAddressForm(true);
  }

  // OPEN EDIT FORM
  function handleOpenEdit(address) {
    setSelectedAddress(address);
    setShowAddressForm(true);
  }

  // CANCEL FORM
  function handleCancelForm() {
    setShowAddressForm(false);
    setSelectedAddress(null);
  }

  // DELETE ADDRESS
  async function handleDeleteAddress() {
    if (deleteAddressId === null || deleting) return;

    try {
      setDeleting(true);

      await api.delete(`addresses/${deleteAddressId}/`);

      setDeleteAddressId(null);
      await fetchAddresses();
    } catch (error) {
      alert(
        error.response?.data?.detail ||
          "Unable to delete address. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="profile-page">

      <Navbar
  user={user}
  activePage="addresses"
  onNavigate={onNavigate}
  searchQuery={searchQuery}
  onSearchChange={onSearchChange}
  onProfile={onProfile}
/>
     
      {/* PROFILE LAYOUT */}
      <div className="profile-layout">
        <AccountSidebar
  activePage="addresses"
  onProfile={onProfile}
  onLogout={onLogout}
  onNavigate={onNavigate}
  
/>

        {/* MAIN CONTENT */}
        <main className="profile-content addresses-content">
          <div className="profile-page-heading">
            <h1>Saved Addresses</h1>
            <p>
              Manage your delivery addresses and choose your preferred
              location.
            </p>
          </div>

          <section className="saved-addresses-section">
            {showAddressForm ? (
              <AddressForm
                address={selectedAddress}
                onCancel={handleCancelForm}
                onSave={(formData) => {
                  if (selectedAddress) {
                    return handleEditAddress(
                      selectedAddress.id,
                      formData
                    );
                  }

                  return handleSaveAddress(formData);
                }}
              />
            ) : (
              <>
                <div className="addresses-section-heading">
                  <div>
                    <h2>My Addresses</h2>
                    <p>Your saved delivery locations.</p>
                  </ div>

                  <button
                    className="add-address-button"
                    type="button"
                    onClick={handleAddAddress}
                  >
                    + Add New Address
                  </button>
                </div>

                {loading && (
                  <div className="addresses-message">
                    Loading your addresses...
                  </div>
                )}

                {!loading && error && (
                  <div className="addresses-message addresses-error">
                    {error}
                    <button onClick={fetchAddresses} type="button">
                      Try Again
                    </button>
                  </div>
                )}

                {!loading && !error && addresses.length === 0 && (
                  <div className="addresses-empty-state">
                    <div className="empty-address-icon">⌖</div>
                    <h3>No Saved Addresses</h3>
                    <p>
                      You haven't added any delivery addresses yet.
                      Add your first address to make checkout easier.
                    </p>
                    <button
                      className="add-address-button"
                      type="button"
                      onClick={handleAddAddress}
                    >
                      + Add Your First Address
                    </button>
                  </div>
                )}

                {!loading && !error && addresses.length > 0 && (
                  <div className="saved-addresses-list">
                    {addresses.map((address) => (
                      <div className="saved-address-card" key={address.id}>
                        <div className="saved-address-top">
                          <div className="saved-address-type">
                            <span>⌖</span>
                            {address.address_type}
                          </div>

                          {address.is_default && (
                            <span className="default-address-badge">
                              DEFAULT ADDRESS
                            </span>
                          )}
                        </div>

                        <h3>{address.full_name}</h3>

                        <div className="saved-address-details">
                          <p>{address.address_line1}</p>

                          {address.address_line2 && (
                            <p>{address.address_line2}</p>
                          )}

                          {address.landmark && (
                            <p>Near {address.landmark}</p>
                          )}

                          <p>
                            {address.city}, {address.state} -{" "}
                            {address.pincode}
                          </p>

                          <p>{address.country}</p>
                        </div>

                        <div className="saved-address-phone">
                          <span>Phone:</span> {address.phone}
                        </div>

                        <button
                          type="button"
                          className="delete-address-button"
                          onClick={() => setDeleteAddressId(address.id)}
                        >
                          Delete
                        </button>

                        <button
                          type="button"
                          className="edit-address-button"
                          onClick={() => handleOpenEdit(address)}
                        >
                          Edit
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </main>
      </div>

      {/* DELETE CONFIRMATION POPUP */}
      {deleteAddressId !== null && (
        <div className="delete-modal-overlay">
          <div
            className="delete-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            aria-describedby="delete-modal-description"
          >
            <div className="delete-modal-icon">!</div>

            <span className="delete-modal-eyebrow">
              STRAP SET / ADDRESS BOOK
            </span>

            <h2 id="delete-modal-title">Delete Address?</h2>

            <p id="delete-modal-description">
              Are you sure you want to delete this address?
              This action cannot be undone.
            </p>

            <div className="delete-modal-actions">
              <button
                type="button"
                className="delete-modal-cancel"
                onClick={() => setDeleteAddressId(null)}
                disabled={deleting}
              >
                Keep Address
              </button>

              <button
                type="button"
                className="delete-modal-confirm"
                onClick={handleDeleteAddress}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="profile-footer">
        <p>© 2026 STRAP SET. All Rights Reserved.</p>
        <p>REFINED CRAFTSMANSHIP</p>
      </footer>
    </div>
  );
}

export default Addresses;
