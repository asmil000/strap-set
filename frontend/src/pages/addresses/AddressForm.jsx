
import { useState } from "react";
import "./AddressForm.css";

function AddressForm({ address, onCancel, onSave }) {
  const [formData, setFormData] = useState({
    address_type: address?.address_type || "HOME",
    full_name: address?.full_name || "",
    phone: address?.phone || "",
    address_line1: address?.address_line1 || "",
    address_line2: address?.address_line2 || "",
    landmark: address?.landmark || "",
    city: address?.city || "",
    state: address?.state || "",
    pincode: address?.pincode || "",
    country: address?.country || "India",
    is_default: address?.is_default ?? false,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  // VALIDATION
  function validateForm(data) {
    const errors = {};

    const fullName = data.full_name.trim();
    const phone = data.phone.trim();
    const addressLine1 = data.address_line1.trim();
    const city = data.city.trim();
    const state = data.state.trim();
    const pincode = data.pincode.trim();
    const country = data.country.trim();

    if (!fullName) {
      errors.full_name = "Full name is required.";
    } else if (fullName.length < 3) {
      errors.full_name = "Name must contain at least 3 characters.";
    } else if (!/^[\p{L}]+(?:[ '\-][\p{L}]+)*$/u.test(fullName)) {
      errors.full_name = "Enter a valid name using letters only.";
    }

    if (!phone) {
      errors.phone = "Phone number is required.";
    } else if (!/^[0-9]{10}$/.test(phone)) {
      errors.phone = "Phone number must contain exactly 10 digits.";
    }

    if (!addressLine1) {
      errors.address_line1 = "Address Line 1 is required.";
    } else if (addressLine1.length > 255) {
      errors.address_line1 = "Address Line 1 cannot exceed 255 characters.";
    }

    if (data.address_line2.trim().length > 255) {
      errors.address_line2 = "Address Line 2 cannot exceed 255 characters.";
    }

    if (data.landmark.trim().length > 255) {
      errors.landmark = "Landmark cannot exceed 255 characters.";
    }

    if (!city) {
      errors.city = "City is required.";
    } else if (!/^[\p{L}]+(?:[ .'\-][\p{L}]+)*$/u.test(city)) {
      errors.city = "Enter a valid city name.";
    }

    if (!state) {
      errors.state = "State is required.";
    } else if (!/^[\p{L}]+(?:[ .'\-][\p{L}]+)*$/u.test(state)) {
      errors.state = "Enter a valid state name.";
    }

    if (!pincode) {
      errors.pincode = "PIN code is required.";
    } else if (!/^[0-9]{6}$/.test(pincode)) {
      errors.pincode = "PIN code must contain exactly 6 digits.";
    }

    if (!country) {
      errors.country = "Country is required.";
    } else if (country.length > 100) {
      errors.country = "Country cannot exceed 100 characters.";
    }

    return errors;
  }

  // INPUT CHANGE
  function handleChange(e) {
    const { name, value, type, checked } = e.target;

    let updatedValue = type === "checkbox" ? checked : value;

    // Phone: numbers only, maximum 10 digits
    if (name === "phone") {
      updatedValue = value.replace(/\D/g, "").slice(0, 10);
    }

    // PIN: numbers only, maximum 6 digits
    if (name === "pincode") {
      updatedValue = value.replace(/\D/g, "").slice(0, 6);
    }

    setFormData((prev) => ({
      ...prev,
      [name]: updatedValue,
    }));

    // Clear the corresponding field error
    setFieldErrors((prev) => ({
      ...prev,
      [name]: "",
    }));

    setError("");
  }

  // SUBMIT
  async function handleSubmit(e) {
    e.preventDefault();

    if (loading) return;

    setError("");

    const cleanedData = {
      ...formData,
      full_name: formData.full_name.trim(),
      phone: formData.phone.trim(),
      address_line1: formData.address_line1.trim(),
      address_line2: formData.address_line2.trim(),
      landmark: formData.landmark.trim(),
      city: formData.city.trim(),
      state: formData.state.trim(),
      pincode: formData.pincode.trim(),
      country: formData.country.trim(),
    };

    const validationErrors = validateForm(cleanedData);

    setFieldErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setLoading(true);

    try {
      await onSave(cleanedData);
    } catch (err) {
      const responseData = err.response?.data;

      if (typeof responseData === "string") {
        setError(responseData);
      } else if (responseData?.detail) {
        setError(responseData.detail);
      } else if (responseData?.error) {
        setError(responseData.error);
      } else if (responseData && typeof responseData === "object") {
        const backendFieldErrors = {};
        let generalError = "";

        Object.entries(responseData).forEach(([key, value]) => {
          const message = Array.isArray(value)
            ? value[0]
            : String(value);

          if (key in cleanedData) {
            backendFieldErrors[key] = message;
          } else {
            generalError = generalError || message;
          }
        });

        setFieldErrors(backendFieldErrors);

        if (generalError) {
          setError(generalError);
        } else if (Object.keys(backendFieldErrors).length === 0) {
          setError("Unable to save address. Please try again.");
        }
      } else {
        setError("Unable to save address. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="address-form" noValidate>

      {/* FORM HEADING */}
      <div className="address-form-heading">
        <span className="address-form-eyebrow">
          STRAP SET / YOUR ACCOUNT
        </span>

        <h2>
          {address ? "Edit Your Address" : "Add New Address"}
        </h2>

        <p>
          {address
            ? "Update your delivery information below."
            : "Where should we deliver your order?"}
        </p>
      </div>

      {error && (
        <p className="addresses-error" role="alert">
          {error}
        </p>
      )}

      {/* CONTACT INFORMATION */}
      <div className="address-form-section">
        <div className="address-form-section-heading">
          <span className="address-form-number">01</span>

          <div>
            <h3>Contact Information</h3>
            <p>Tell us who will receive the delivery.</p>
          </div>
        </div>

        <div className="address-form-grid">

          <div className="address-field">
            <label htmlFor="address_type">Address Type</label>

            <select
              id="address_type"
              name="address_type"
              value={formData.address_type}
              onChange={handleChange}
            >
              <option value="HOME">Home</option>
              <option value="WORK">Work</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="address-field">
            <label htmlFor="full_name">Full Name</label>

            <input
              id="full_name"
              name="full_name"
              type="text"
              value={formData.full_name}
              onChange={handleChange}
              placeholder="Enter recipient name"
              autoComplete="name"
              maxLength={150}
              aria-invalid={!!fieldErrors.full_name}
            />

            {fieldErrors.full_name && (
              <small className="address-field-error">
                {fieldErrors.full_name}
              </small>
            )}
          </div>

          <div className="address-field address-field-full">
            <label htmlFor="phone">Phone Number</label>

            <input
              id="phone"
              name="phone"
              type="tel"
              value={formData.phone}
              onChange={handleChange}
              placeholder="Enter 10 digit contact number"
              autoComplete="tel"
              maxLength={10}
              inputMode="numeric"
              aria-invalid={!!fieldErrors.phone}
            />

            {fieldErrors.phone && (
              <small className="address-field-error">
                {fieldErrors.phone}
              </small>
            )}
          </div>

        </div>
      </div>

      {/* DELIVERY ADDRESS */}
      <div className="address-form-section">
        <div className="address-form-section-heading">
          <span className="address-form-number">02</span>

          <div>
            <h3>Delivery Address</h3>
            <p>Enter the complete address for delivery.</p>
          </div>
        </div>

        <div className="address-form-grid">

          <div className="address-field address-field-full">
            <label htmlFor="address_line1">Address Line 1</label>

            <input
              id="address_line1"
              name="address_line1"
              value={formData.address_line1}
              onChange={handleChange}
              placeholder="House number, building, street"
              autoComplete="address-line1"
              maxLength={255}
              aria-invalid={!!fieldErrors.address_line1}
            />

            {fieldErrors.address_line1 && (
              <small className="address-field-error">
                {fieldErrors.address_line1}
              </small>
            )}
          </div>

          <div className="address-field address-field-full">
            <label htmlFor="address_line2">
              Address Line 2 <span>(Optional)</span>
            </label>

            <input
              id="address_line2"
              name="address_line2"
              value={formData.address_line2}
              onChange={handleChange}
              placeholder="Area, locality"
              autoComplete="address-line2"
              maxLength={255}
              aria-invalid={!!fieldErrors.address_line2}
            />

            {fieldErrors.address_line2 && (
              <small className="address-field-error">
                {fieldErrors.address_line2}
              </small>
            )}
          </div>

          <div className="address-field address-field-full">
            <label htmlFor="landmark">
              Landmark <span>(Optional)</span>
            </label>

            <input
              id="landmark"
              name="landmark"
              value={formData.landmark}
              onChange={handleChange}
              placeholder="Nearby landmark"
              maxLength={255}
              aria-invalid={!!fieldErrors.landmark}
            />

            {fieldErrors.landmark && (
              <small className="address-field-error">
                {fieldErrors.landmark}
              </small>
            )}
          </div>

          <div className="address-field">
            <label htmlFor="city">City</label>

            <input
              id="city"
              name="city"
              value={formData.city}
              onChange={handleChange}
              placeholder="Enter city"
              autoComplete="address-level2"
              maxLength={100}
              aria-invalid={!!fieldErrors.city}
            />

            {fieldErrors.city && (
              <small className="address-field-error">
                {fieldErrors.city}
              </small>
            )}
          </div>

          <div className="address-field">
            <label htmlFor="state">State</label>

            <input
              id="state"
              name="state"
              value={formData.state}
              onChange={handleChange}
              placeholder="Enter state"
              autoComplete="address-level1"
              maxLength={100}
              aria-invalid={!!fieldErrors.state}
            />

            {fieldErrors.state && (
              <small className="address-field-error">
                {fieldErrors.state}
              </small>
            )}
          </div>

          <div className="address-field">
            <label htmlFor="pincode">PIN Code</label>

            <input
              id="pincode"
              name="pincode"
              type="text"
              value={formData.pincode}
              onChange={handleChange}
              placeholder="6 digit PIN code"
              autoComplete="postal-code"
              maxLength={6}
              inputMode="numeric"
              aria-invalid={!!fieldErrors.pincode}
            />

            {fieldErrors.pincode && (
              <small className="address-field-error">
                {fieldErrors.pincode}
              </small>
            )}
          </div>

          <div className="address-field">
            <label htmlFor="country">Country</label>

            <input
              id="country"
              name="country"
              value={formData.country}
              onChange={handleChange}
              placeholder="Country"
              autoComplete="country-name"
              maxLength={100}
              aria-invalid={!!fieldErrors.country}
            />

            {fieldErrors.country && (
              <small className="address-field-error">
                {fieldErrors.country}
              </small>
            )}
          </div>

        </div>
      </div>

      {/* DEFAULT ADDRESS */}
      <label className="address-default-option">
        <input
          type="checkbox"
          name="is_default"
          checked={formData.is_default}
          onChange={handleChange}
        />

        <span>
          <strong>Make this my default address</strong>
          <small>
            Use this address as my preferred delivery location.
          </small>
        </span>
      </label>

      {/* FORM ACTIONS */}
      <div className="address-form-actions">
        <button
          type="button"
          className="address-cancel-button"
          onClick={onCancel}
          disabled={loading}
        >
          Cancel
        </button>

        <button type="submit" disabled={loading}>
          {loading
            ? "Saving..."
            : address
              ? "Update Address"
              : "Save Address"}
        </button>
      </div>

    </form>
  );
}

export default AddressForm;
