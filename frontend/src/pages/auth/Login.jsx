
import { useState } from "react";
import {
  GoogleOAuthProvider,
  GoogleLogin,
} from "@react-oauth/google";

import api from "../../services/api";
import "./Login.css";

function Login({ onLoginSuccess, onSignup, onForgotPassword }) {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  function handleChange(e) {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  // NORMAL EMAIL LOGIN
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("login/", {
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
      });

      if (response.data.access) {
        localStorage.setItem("access", response.data.access);
      }

      if (response.data.refresh) {
        localStorage.setItem("refresh", response.data.refresh);
      }

      onLoginSuccess?.(response.data.user);
    } catch (error) {
      const errorData = error.response?.data;

      setError(
        errorData?.detail ||
        errorData?.error ||
        "Invalid email or password. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // GOOGLE LOGIN
  async function handleGoogleSuccess(credentialResponse) {
    if (!credentialResponse?.credential) {
      setError("Google credential was not received.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const response = await api.post("google-login/", {
        credential: credentialResponse.credential,
      });

      if (response.data.access) {
        localStorage.setItem("access", response.data.access);
      }

      if (response.data.refresh) {
        localStorage.setItem("refresh", response.data.refresh);
      }

      onLoginSuccess?.(response.data.user);
    } catch (error) {
      console.error(
        "Google login error:",
        error.response?.data || error
      );

      const errorData = error.response?.data;

      setError(
        errorData?.detail ||
        errorData?.error ||
        "Google login failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // GOOGLE LOGIN ERROR
  function handleGoogleError() {
    setError("Google authentication failed. Please try again.");
  }

  return (
    <GoogleOAuthProvider clientId={googleClientId || ""}>
      <div className="login-page">
        <div className="login-container">

          {/* BRAND */}
          <div className="login-brand">
            <div className="login-brand-name">
              <svg
                className="login-belt-icon"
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

          {/* LOGIN FORM */}
          <form className="login-card" onSubmit={handleSubmit}>

            <div className="login-heading">
              <h2>Welcome Back</h2>
              <p>Sign in to your Strap Set account</p>
            </div>

            {/* EMAIL */}
            <div className="login-form-group">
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

            {/* PASSWORD */}
            <div className="login-form-group">
              <label>PASSWORD</label>

              <div className="login-password-wrapper">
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
                  className="login-password-toggle"
                  onClick={() =>
                    setShowPassword((prev) => !prev)
                  }
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {showPassword ? (
                      <>
                        <path d="M3 3l18 18" />
                        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 9 7 9 7a15 15 0 0 1-3 3.7" />
                        <path d="M6.2 6.2C4.1 7.6 3 12 3 12s4 7 9 7a9.8 9.8 0 0 0 3-.5" />
                      </>
                    ) : (
                      <>
                        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </div>
            </div>

            {/* FORGOT PASSWORD */}
            <div className="forgot-password">
              <button
                type="button"
                onClick={onForgotPassword}
              >
                Forgot Password?
              </button>
            </div>

            {/* ERROR */}
            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            {/* NORMAL LOGIN BUTTON */}
            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading ? "Signing In..." : "Sign In"}
            </button>

            {/* DIVIDER */}
            <div className="login-divider">
              <span></span>
              <p>OR CONTINUE WITH</p>
              <span></span>
            </div>

            {/* GOOGLE LOGIN */}
            <div className="google-login-wrapper">
              {googleClientId ? (
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                  theme="outline"
                  size="large"
                  shape="rectangular"
                  text="continue_with"
                  width="100%"
                />
              ) : (
                <p className="login-error">
                  Google Login configuration is missing.
                  Please check your frontend .env file.
                </p>
              )}
            </div>

            {/* SIGNUP LINK */}
            <p className="signup-text">
              Don't have an account?{" "}
              <button
                type="button"
                onClick={onSignup}
              >
                Create Account
              </button>
            </p>

          </form>
        </div>
      </div>
    </GoogleOAuthProvider>
  );
}

export default Login;
