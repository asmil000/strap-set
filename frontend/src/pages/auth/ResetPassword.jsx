
import { useState } from "react";
import api from "../../services/api";
import "./ResetPassword.css";

function ResetPassword({ email, otp, onResetSuccess }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

  if (newPassword.length < 8) {
    setError("Password must contain at least 8 characters.");
    return;
}

  if (newPassword !== confirmPassword) {
    setError("Passwords do not match.");
    return;
}

    setLoading(true);

    try {
      await api.post("reset-password/", {
        email: email,
        otp: otp,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });

      setSuccess("Password reset successfully!");

      setTimeout(() => {
        onResetSuccess();
      }, 1500);

    }catch (err) {
  const message =
    err.rateLimitMessage ||
    err.response?.data?.detail ||
    err.response?.data?.error;

  setError(
    Array.isArray(message)
      ? message.join(" ")
      : message || "Unable to reset password"
  );
}
    finally {
      setLoading(false);
    }
  }

  // Eye icon
  function EyeIcon({ visible }) {
    return (
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {visible ? (
          <>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
            <circle cx="12" cy="12" r="3" />
          </>
        ) : (
          <>
            <path d="M3 3l18 18" />
            <path d="M10.6 10.6a2 2 0 002.8 2.8" />
            <path d="M9.9 5.2A11 11 0 0112 5c6.5 0 10 7 10 7a14 14 0 01-3.1 3.9" />
            <path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10 10 0 004-.8" />
          </>
        )}
      </svg>
    );
  }

  return (
    <div className="reset-password-page">
      <div className="reset-password-card">
        <h1>STRAP SET</h1>
        <p className="tagline">Premium Leather Belts</p>

        <h2>Create New Password</h2>
        <p className="description">
          Enter your new password below.
        </p>

        <form onSubmit={handleSubmit}>

          <label>New Password</label>

          <div className="reset-password-input-wrapper">
            <input
              type={showNewPassword ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowNewPassword(!showNewPassword)}
              aria-label={showNewPassword ? "Hide password" : "Show password"}
            >
              <EyeIcon visible={showNewPassword} />
            </button>
          </div>

          <label>Confirm Password</label>

          <div className="reset-password-input-wrapper">
            <input
              type={showConfirmPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              aria-label={showConfirmPassword ? "Hide password" : "Show password"}
            >
              <EyeIcon visible={showConfirmPassword} />
            </button>
          </div>

          {error && <p className="error-message">{error}</p>}
          {success && <p className="success-message">{success}</p>}

          <button type="submit" disabled={loading}>
            {loading ? "Resetting..." : "Reset Password"}
          </button>

        </form>
      </div>
    </div>
  );
}

export default ResetPassword;
