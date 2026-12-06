
import { useState } from "react";
import api from "../../services/api";
import "./EmailConfirmation.css";

function EmailConfirmation({ email, onOTPSent }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSendOTP() {
    setLoading(true);
    setError("");

    try {
      await api.post("send-otp/", {
        email: email,
      });

      onOTPSent();

    } catch (error) {
      setError(
        error.response?.data?.error ||
        "Unable to send OTP. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="email-confirm-page">
      <div className="email-confirm-card">
        <h1>STRAP SET</h1>

        <h2>Verify Your Email</h2>

        <p>
          We need to verify your email address before
          creating your account.
        </p>

        <div className="email-display">
          {email}
        </div>

        <p>
          Shall we send a verification code to this email?
        </p>

        {error && (
          <p className="email-error">{error}</p>
        )}

        <button
          type="button"
          onClick={handleSendOTP}
          disabled={loading}
        >
          {loading ? "Sending..." : "Send OTP"}
        </button>
      </div>
    </div>
  );
}

export default EmailConfirmation;
