
import { useEffect, useState } from "react";
import api from "../../services/api";
import "./ForgotPassword.css";

function ForgotPassword({
  initialEmail = "",
  onOTPSent,
  onBackToLogin,
}) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setEmail(initialEmail || "");
  }, [initialEmail]);

  async function handleSubmit(e) {
    e.preventDefault();

  const formattedEmail = email.trim().toLowerCase();

  if (!formattedEmail) {
    setError("Please enter your email address.");
    return;
  }

    setError("");
    setLoading(true);

    try {
      await api.post("forgot-password/", {
        email: formattedEmail,
      });

      onOTPSent(formattedEmail);

    } catch (error) {
  setError(
    error.rateLimitMessage ||
    error.response?.data?.detail ||
    error.response?.data?.error ||
    "Unable to send OTP. Please try again."
  );
} finally {
  setLoading(false);
}
  }

  return (
    <div className="forgot-page">
      <div className="forgot-card">

        <h1>STRAP SET</h1>

        <h2>Forgot Password?</h2>

        <p>
          Enter your registered email address.
          We will send you an OTP to reset your password.
        </p>

        <form onSubmit={handleSubmit}>

          <label>Email Address</label>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            required
          />

          {error && (
            <p className="forgot-error">{error}</p>
          )}

          <button type="submit" disabled={loading}>
            {loading ? "Sending..." : "Send OTP"}
          </button>

        </form>

        <button
          type="button"
          className="forgot-back"
          onClick={onBackToLogin}
        >
          Back to Login
        </button>

      </div>
    </div>
  );
}

export default ForgotPassword;
