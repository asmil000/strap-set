
import { useEffect, useState } from "react";
import "./Profile.css";
import "./EditProfile.css";
import Navbar from "../../components/Navbar";
import AccountSidebar from "../../components/AccountSidebar";
import SuccessToast from "../../components/SuccessToast";

function EditProfile({
  user,
  onCancel,
  onSave,
  onChangePassword,
  onForgotPassword,
  onAddresses,
  onLogout,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  const [firstName, setFirstName] = useState(user?.first_name || "");
  const [lastName, setLastName] = useState(user?.last_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [profileImage, setProfileImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(user?.profile_image || "");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successToast, setSuccessToast] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [passwordError, setPasswordError] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    setFirstName(user?.first_name || "");
    setLastName(user?.last_name || "");
    setPhone(user?.phone || "");
    setProfileImage(null);
    setImagePreview(user?.profile_image || "");
  }, [user]);

  useEffect(() => {
    if (!profileImage) {
      setImagePreview(user?.profile_image || "");
      return;
    }

    const imageUrl = URL.createObjectURL(profileImage);
    setImagePreview(imageUrl);

    return () => URL.revokeObjectURL(imageUrl);
  }, [profileImage, user?.profile_image]);

  const initials = (
    `${firstName?.[0] || ""}${lastName?.[0] || ""}`
  ).toUpperCase() || "U";

  const passwordRules = {
    length: newPassword.length >= 8,
    uppercase: /[A-Z]/.test(newPassword),
    lowercase: /[a-z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[^A-Za-z0-9\s]/.test(newPassword),
  };

  const isPasswordValid = Object.values(passwordRules).every(Boolean);

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccessToast("");
    setSaving(true);

    try {
      const success = await onSave({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
        profile_image: profileImage,
      });

      if (success === false) {
        setError("Unable to save your profile. Please try again.");
      }  else {
  setSuccessToast(
    "Your profile has been updated successfully."
  );

  setTimeout(() => {
    onCancel();
  }, 1000);
}
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Something went wrong. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordChange() {
    setPasswordError("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Please fill in all password fields.");
      return;
    }

    if (!isPasswordValid) {
      setPasswordError(
        "Your new password does not meet all requirements."
      );
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError(
        "New password must be different from current password."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    try {
      setPasswordLoading(true);

      await onChangePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_new_password: confirmPassword,
      });

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);

      setSuccessToast(
        "Your password has been changed successfully."
      );
    } catch (err) {
      const backendError = err.response?.data?.error;
      const backendDetail = err.response?.data?.detail;

      setPasswordError(
        backendError ||
        backendDetail ||
        "Unable to change password. Please try again."
      );
    } finally {
      setPasswordLoading(false);
    }
  }

  function OpenEyeIcon() {
    return (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }

  function ClosedEyeIcon() {
    return (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m3 3 18 18" />
        <path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a14.5 14.5 0 0 1-3 3.8" />
        <path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.2 3.3-.6" />
      </svg>
    );
  }

  return (
    <div className="profile-page">

      <SuccessToast
        message={successToast}
        onClose={() => setSuccessToast("")}
      />

      <Navbar
        user={user}
        activePage="edit-profile"
        onNavigate={onNavigate}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <div className="profile-layout">

        <AccountSidebar
          activePage="profile"
          onProfile={onCancel}
          onAddresses={onAddresses}
          onLogout={onLogout}
        />

        <main className="profile-content edit-profile-content">

          <div className="profile-page-heading">
            <h1>Edit Profile</h1>
            <p>Update your personal information below.</p>
          </div>

          <form className="edit-profile-card" onSubmit={handleSubmit}>

            <div className="edit-image-section">

              <div className="edit-profile-avatar">
                {imagePreview ? (
                  <img src={imagePreview} alt="Profile preview" />
                ) : (
                  <span>{initials}</span>
                )}
              </div>

              <div className="edit-photo-details">
                <h3>Profile Photo</h3>
                <p>Choose a photo to personalize your account.</p>

                <label className="upload-image-button">
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setProfileImage(file);
                    }}
                  />
                </label>
              </div>

            </div>

            <div className="edit-section-divider" />

            <div className="edit-form-heading">
              <h2>Personal Information</h2>
              <p>Keep your account details up to date.</p>
            </div>

            <div className="edit-form-grid">

              <div className="edit-form-field">
                <label>FIRST NAME</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>

              <div className="edit-form-field">
                <label>LAST NAME</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>

              <div className="edit-form-field">
                <label>EMAIL ADDRESS</label>
                <input
                  type="email"
                  value={user?.email || ""}
                  disabled
                />
              </div>

              <div className="edit-form-field">
                <label>PHONE NUMBER</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) =>
                    setPhone(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="Enter phone number"
                  inputMode="numeric"
                />
              </div>

            </div>

            {error && (
              <p className="edit-profile-error" role="alert">
                {error}
              </p>
            )}

            <div className="edit-profile-actions">
              <button
                type="button"
                className="edit-cancel-button"
                onClick={onCancel}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="edit-save-button"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>

            <div className="edit-section-divider" />

            <div className="edit-form-heading">
              <h2>Change Password</h2>
              <p>Update your account password securely.</p>
            </div>

            <div className="forgot-password-wrapper">
              <button
                type="button"
                className="forgot-password-link"
                onClick={() => onForgotPassword?.()}
              >
                Forgot Password?
              </button>
            </div>

            <div className="change-password-grid">

              <div className="edit-form-field">
                <label>CURRENT PASSWORD</label>

                <div className="password-input-wrapper">
                  <input
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      setPasswordError("");
                    }}
                    placeholder="Current password"
                    autoComplete="current-password"
                  />

                  <button
                    type="button"
                    className="password-visibility-button"
                    onClick={() =>
                      setShowCurrentPassword((v) => !v)
                    }
                  >
                    {showCurrentPassword
                      ? <OpenEyeIcon />
                      : <ClosedEyeIcon />}
                  </button>
                </div>
              </div>

              <div className="edit-form-field">
                <label>NEW PASSWORD</label>

                <div className="password-input-wrapper">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPasswordError("");
                    }}
                    placeholder="New password"
                    autoComplete="new-password"
                  />

                  <button
                    type="button"
                    className="password-visibility-button"
                    onClick={() =>
                      setShowNewPassword((v) => !v)
                    }
                  >
                    {showNewPassword
                      ? <OpenEyeIcon />
                      : <ClosedEyeIcon />}
                  </button>
                </div>
              </div>

              <div className="edit-form-field">
                <label>CONFIRM NEW PASSWORD</label>

                <div className="password-input-wrapper">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPasswordError("");
                    }}
                    placeholder="Confirm password"
                    autoComplete="new-password"
                  />

                  <button
                    type="button"
                    className="password-visibility-button"
                    onClick={() =>
                      setShowConfirmPassword((v) => !v)
                    }
                  >
                    {showConfirmPassword
                      ? <OpenEyeIcon />
                      : <ClosedEyeIcon />}
                  </button>
                </div>
              </div>

            </div>

            <div className="password-requirements">
              <p className="password-requirements-heading">
                Password must contain:
              </p>

              <ul>
                <li className={passwordRules.length ? "rule-valid" : ""}>
                  {passwordRules.length ? "✓" : "○"} At least 8 characters
                </li>

                <li className={passwordRules.uppercase ? "rule-valid" : ""}>
                  {passwordRules.uppercase ? "✓" : "○"} One uppercase letter
                </li>

                <li className={passwordRules.lowercase ? "rule-valid" : ""}>
                  {passwordRules.lowercase ? "✓" : "○"} One lowercase letter
                </li>

                <li className={passwordRules.number ? "rule-valid" : ""}>
                  {passwordRules.number ? "✓" : "○"} One number
                </li>

                <li className={passwordRules.special ? "rule-valid" : ""}>
                  {passwordRules.special ? "✓" : "○"} One special character
                </li>
              </ul>
            </div>

            {confirmPassword && (
              <p className={
                newPassword === confirmPassword
                  ? "password-match-success"
                  : "password-match-error"
              }>
                {newPassword === confirmPassword
                  ? "Passwords match."
                  : "Passwords do not match."}
              </p>
            )}

            {passwordError && (
              <p className="edit-profile-error" role="alert">
                {passwordError}
              </p>
            )}

            <div className="change-password-actions">
              <button
                type="button"
                className="edit-save-button"
                onClick={handlePasswordChange}
                disabled={passwordLoading}
              >
                {passwordLoading
                  ? "Changing Password..."
                  : "Change Password"}
              </button>
            </div>

          </form>

        </main>
      </div>

      <footer className="profile-footer">
        <p>© 2026 STRAP SET. All Rights Reserved.</p>
        <p>REFINED CRAFTSMANSHIP</p>
      </footer>

    </div>
  );
}

export default EditProfile;
