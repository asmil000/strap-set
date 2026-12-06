
import { useEffect, useRef, useState } from "react";
import "./ChangeEmail.css";

function VerifyEmailChangeOTP({
  newEmail,
  onVerify,
  onResend,
  onBack,
}) {
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [timeLeft, setTimeLeft] = useState(300);
  const [resendTime, setResendTime] = useState(60);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const inputRefs = useRef([]);

  // OTP expiry timer
  useEffect(() => {
    if (timeLeft <= 0) return;

    const timer = setTimeout(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [timeLeft]);

  // Resend countdown
  useEffect(() => {
    if (resendTime <= 0) return;

    const timer = setTimeout(() => {
      setResendTime((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [resendTime]);

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  }

  function handleOTPChange(value, index) {
    if (!/^\d?$/.test(value)) return;

    const updatedOTP = [...otp];
    updatedOTP[index] = value;

    setOtp(updatedOTP);
    setError("");

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(e, index) {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const enteredOTP = otp.join("");

    if (enteredOTP.length !== 6) {
      setError("Please enter the complete 6-digit OTP.");
      return;
    }

    if (timeLeft <= 0) {
      setError("OTP expired. Please request a new OTP.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      await onVerify(enteredOTP);
    } catch (err) {
      setError(
        err.response?.data?.error || "OTP verification failed."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resendTime > 0 || resending) return;

    try {
      setResending(true);
      setError("");
      setMessage("");

      await onResend();

      setOtp(["", "", "", "", "", ""]);
      setTimeLeft(300);
      setResendTime(60);
      setMessage("A new verification code has been sent.");

      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(
        err.response?.data?.error || "Unable to resend OTP."
      );

      // Backend cooldown is 60 seconds
      setResendTime(60);
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="verify-email-change-page">
      <div className="verify-email-change-card">

        <h1>STRAP SET</h1>

        <h2>Verify New Email</h2>

        <p>
          Enter the 6-digit verification code sent to your new email address.
        </p>

        <div className="email-display">
          {newEmail}
        </div>

        <form onSubmit={handleSubmit}>

          <div className="otp-inputs">
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputRefs.current[index] = element;
                }}
                type="text"
                inputMode="numeric"
                maxLength="1"
                value={digit}
                disabled={timeLeft <= 0}
                onChange={(e) =>
                  handleOTPChange(e.target.value, index)
                }
                onKeyDown={(e) => handleKeyDown(e, index)}
              />
            ))}
          </div>

          <div className="timer-section">
            <p>OTP expires in</p>

            <h3 className={timeLeft <= 0 ? "expired" : ""}>
              {formatTime(timeLeft)}
            </h3>

            {timeLeft <= 0 && (
              <p className="error-message">
                OTP expired. Request a new code.
              </p>
            )}
          </div>

          {error && (
            <p className="error-message">{error}</p>
          )}

          {message && (
            <p className="success-message">{message}</p>
          )}

          <button
            type="submit"
            disabled={loading || timeLeft <= 0}
          >
            {loading ? "Verifying..." : "Verify Email"}
          </button>

        </form>

        <div className="resend-section">
          <p>Didn't receive the code?</p>

          {resendTime > 0 ? (
            <p className="resend-timer">
              Resend available in {formatTime(resendTime)}
            </p>
          ) : (
            <button
              type="button"
              className="resend-button"
              onClick={handleResend}
              disabled={resending}
            >
              {resending ? "Sending..." : "Resend Code"}
            </button>
          )}
        </div>

        <button
          type="button"
          className="back-button"
          onClick={onBack}
        >
          Back
        </button>

      </div>
    </div>
  );
}

export default VerifyEmailChangeOTP;
