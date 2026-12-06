
import { useState } from "react";
import api from "../../services/api";
import "./Register.css";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";

function Register({ onSignupSuccess, onLogin }) {
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
  });

  const [agree, setAgree] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    setMessage("");
    setErrors({});

    if (!agree) {
      setMessage("Please accept the Terms & Privacy Policy.");
      return;
    }

    if (formData.password !== formData.confirm_password) {
      setErrors({
        confirm_password: ["Passwords do not match."],
      });
      return;
    }

    const nameParts = formData.full_name.trim().split(/\s+/);

    const registrationData = {
      first_name: nameParts[0],
      last_name: nameParts.slice(1).join(" "),
      email: formData.email.trim().toLowerCase(),
      phone: formData.phone,
      password: formData.password,
      confirm_password: formData.confirm_password,
    };

    setLoading(true);

    try {
      const response = await api.post("register/", registrationData);

      setMessage(
        response.data.message || "Registration successful!"
      );

      onSignupSuccess(formData.email.trim().toLowerCase());

    }catch (error) {
  console.error("Registration error:", error);

  const errorData = error.response?.data;

  if (error.response?.status === 429) {
    setMessage(
      error.rateLimitMessage ||
      "Too many registration attempts. Please try again later."
    );
  } else if (
    error.response?.status === 400 &&
    typeof errorData === "object" &&
    errorData !== null
  ) {
    setErrors(errorData);
    setMessage("Please check your details.");
  } else if (error.response?.status === 500) {
    setMessage(
      "Something went wrong on the server. Please try again later."
    );
  } else {
    setMessage("Unable to connect to the server.");
  }
} finally {
      setLoading(false);
    }
  }

  return (
    <div className="register-page">
      <div className="register-container">

        {/* Brand Logo */}
        <div className="brand">
          <div className="brand-name">

            <svg
              className="belt-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="M9 5v14" />
              <path d="M9 12h5" />
              <circle cx="6" cy="12" r="1" fill="currentColor" />
            </svg>

            <span>STRAP SET</span>
          </div>

          <p>PREMIUM LEATHER BELTS</p>
        </div>

        {/* Registration Card */}
        <form className="register-card" onSubmit={handleSubmit}>

          <div className="register-heading">
            <h2>Create Account</h2>
            <p>Join Strap Set today</p>
          </div>

          {/* Full Name */}
          <div className="form-group">
            <label>FULL NAME</label>

            <input
              type="text"
              name="full_name"
              placeholder="John Doe"
              value={formData.full_name}
              onChange={handleChange}
              required
            />
          </div>

          {/* Email */}
          <div className="form-group">
            <label>EMAIL ADDRESS</label>

            <input
              type="email"
              name="email"
              placeholder="name@example.com"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>

          {/* Phone */}
          <div className="form-group">
            <label>PHONE NUMBER</label>

            <PhoneInput
              international
              defaultCountry="IN"
              countryCallingCodeEditable={false}
              placeholder="Enter phone number"
              value={formData.phone}
              onChange={(value) =>
                setFormData((prev) => ({
                  ...prev,
                  phone: value || "",
                }))
              }
            />
          </div>

          {/* Password */}
          <div className="form-group">
            <label>PASSWORD</label>

            <div className="password-wrapper">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Enter your password"
                value={formData.password}
                onChange={handleChange}
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? "Hide password" : "Show password"
                }
                title={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                    <path d="m3 3 18 18" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div className="form-group">
            <label>CONFIRM PASSWORD</label>

            <div className="password-wrapper">
              <input
                type={showConfirmPassword ? "text" : "password"}
                name="confirm_password"
                placeholder="Re-enter your password"
                value={formData.confirm_password}
                onChange={handleChange}
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() =>
                  setShowConfirmPassword((prev) => !prev)
                }
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                title={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
              >
                {showConfirmPassword ? (
                  <svg viewBox="0 0 24 24">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                    <path d="m3 3 18 18" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Terms and Privacy */}
          <label className="terms">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
            />

            <span>
              I agree to the{" "}
              <a href="/terms">Terms</a>
              {" "}&{" "}
              <a href="/privacy">Privacy Policy</a>
            </span>
          </label>

          {/* Messages */}
          {message && (
            <p className="register-message">{message}</p>
          )}

          {Object.entries(errors).map(([field, value]) => (
            <p className="register-error" key={field}>
              {field}:{" "}
              {Array.isArray(value)
                ? value.join(" ")
                : typeof value === "object" && value !== null
                  ? JSON.stringify(value)
                  : String(value)}
            </p>
          ))}

          {/* Submit */}
          <button
            type="submit"
            className="register-button"
            disabled={loading}
          >
            {loading ? "Creating Account..." : "Create Account"}
          </button>

          {/* Login Link */}
          <p className="signin-text">
            Already have an account?{" "}
            <button
              type="button"
              onClick={onLogin}
            >
              Sign in
            </button>
          </p>

        </form>
      </div>
    </div>
  );
}

export default Register;
