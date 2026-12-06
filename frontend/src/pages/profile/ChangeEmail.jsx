import { useState } from "react";
import "./ChangeEmail.css";

function ChangeEmail({ user, onCancel, onSendOTP }) {
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const email = newEmail.trim().toLowerCase();

    if (!email) {
      setError("Please enter your new email address.");
      return;
    }

    if (email === user?.email?.toLowerCase()) {
      setError("Please enter a different email address.");
      return;
    }

    try {
      setLoading(true);
      await onSendOTP(email);
    } catch (err) {
      setError(
        JSON.stringify(err.response?.data) || "Unable to send verification code."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="change-email-page">
      <div className="change-email-card">
        <p className="change-email-label">ACCOUNT SETTINGS</p>

        <h2>Change Email Address</h2>

        <p className="change-email-description">
          Enter your new email address. We'll send an OTP to verify it.
        </p>

        <div className="current-email-box">
          <label>Current Email</label>
          <p>{user?.email || "Not available"}</p>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="newEmail">New Email Address</label>

          <input
            id="newEmail"
            type="email"
            placeholder="Enter your new email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />

          {error && <p className="change-email-error">{error}</p>}

          <button
            type="submit"
            className="send-email-otp-button"
            disabled={loading}
          >
            {loading ? "Sending OTP..." : "Send Verification OTP"}
          </button>

          <button
            type="button"
            className="cancel-email-button"
            onClick={onCancel}
          >
            Cancel
          </button>
        </form>
      </div>
    </div>
  );
}

export default ChangeEmail;