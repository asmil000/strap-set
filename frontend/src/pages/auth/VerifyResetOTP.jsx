
import { useState, useRef, useEffect } from "react";
import api from "../../services/api";
import "./VerifyResetOTP.css";

function VerifyResetOTP({ email, onVerified, onBack }) {

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const inputRefs = useRef([]);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [expirySeconds, setExpirySeconds] = useState(300);
  const [resendSeconds, setResendSeconds] = useState(60);

  const [loading, setLoading] = useState(false);

  // Countdown timers

  useEffect(() => {

  const timer = setInterval(() => {

    setExpirySeconds((previous) =>
      Math.max(previous - 1, 0)
    );

    setResendSeconds((previous) =>
      Math.max(previous - 1, 0)
    );

  }, 1000);

  return () => clearInterval(timer);

}, []);
  

  // Convert seconds into MM:SS
  function formatTime(seconds) {

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  }

  // Verify password reset OTP
  async function handleVerify() {

    const otpValue = otp.join("");

    if (expirySeconds === 0) {
      setError("OTP has expired. Please request a new OTP.");
      setMessage("");
      return;
    }

    if (otpValue.length !== 6) {
      setError("Please enter the 6-digit OTP.");
      setMessage("");
      return;
    }

    try {

      setLoading(true);
      setError("");
      setMessage("");

      const response = await api.post("verify-reset-otp/", {
        email: email,
        otp: otpValue,
      });

      setMessage(response.data.message);

      onVerified(otpValue);

    }catch (error) {

  setError(
    error.rateLimitMessage ||
    error.response?.data?.detail ||
    error.response?.data?.error ||
    "OTP verification failed."
  );

  setMessage("");

} finally {
      setLoading(false);
    }
  }

  // Resend password reset OTP
  async function handleResend() {

    if (resendSeconds > 0 || loading) {
      return;
    }

    try {

      setLoading(true);
      setError("");
      setMessage("");

      const response = await api.post("resend-reset-otp/", {
        email: email,
      });

      setMessage(response.data.message);

      setOtp(["", "", "", "", "", ""]);

      setExpirySeconds(300);
      setResendSeconds(60);

      inputRefs.current[0]?.focus();

    } catch (error) {

      setError(
        error.response?.data?.error ||
        "Unable to resend OTP."
      );

    } finally {
      setLoading(false);
    }
  }

  return (

    <div className="verify-reset-page">

      <div className="verify-reset-card">

        <h1>STRAP SET</h1>

        <h2>Password Reset Verification</h2>

        <p>
          Enter the 6-digit password reset code sent to:
        </p>

        <div className="email-display">
          {email}
        </div>

        <div className="otp-inputs">

          {otp.map((digit, index) => (

            <input
              key={index}
              type="text"
              ref={(element) => (inputRefs.current[index] = element)}
              maxLength="1"
              value={digit}
              disabled={expirySeconds === 0}

              onChange={(e) => {

                const value = e.target.value;

                if (!/^[0-9]?$/.test(value)) return;

                const newOTP = [...otp];
                newOTP[index] = value;

                setOtp(newOTP);

                if (value && index < 5) {
                  inputRefs.current[index + 1]?.focus();
                }
              }}

              onKeyDown={(e) => {

                if (
                  e.key === "Backspace" &&
                  !otp[index] &&
                  index > 0
                ) {
                  inputRefs.current[index - 1]?.focus();
                }
              }}
            />

          ))}

        </div>

        <div className="timer-section">

          <p>OTP expires in</p>

          <h3 className={expirySeconds === 0 ? "expired" : ""}>
            {formatTime(expirySeconds)}
          </h3>

          {expirySeconds === 0 && (
            <p className="error-message">
              OTP expired. Please resend a new code.
            </p>
          )}

        </div>

        {message && (
          <p className="success-message">
            {message}
          </p>
        )}

        {error && (
          <p className="error-message">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleVerify}
          disabled={loading || expirySeconds === 0}
        >
          {loading ? "Please wait..." : "Verify OTP"}
        </button>

        <div className="resend-section">

          <p>Didn't receive the code?</p>

          {resendSeconds > 0 ? (

            <p className="resend-timer">
              Resend OTP in {formatTime(resendSeconds)}
            </p>

          ) : (

            <button
              type="button"
              className="resend-button"
              onClick={handleResend}
              disabled={loading}
            >
              Resend OTP
            </button>

          )}

        </div>

        <button
          type="button"
          className="back-button"
          onClick={onBack}
        >
          Back to Login
        </button>

      </div>

    </div>
  );
}

export default VerifyResetOTP;
