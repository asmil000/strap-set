
import { useState } from "react";
import adminApi from "../../services/AdminApi";
import "./AdminLogin.css";

function AdminLogin({ onLoginSuccess}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);

      const response = await adminApi.post("admin/login/", {
        email: email.trim().toLowerCase(),
        password,
      });

      console.log("ADMIN LOGIN SUCCESS:", response.data);

      localStorage.setItem("adminAccess", response.data.access);
      localStorage.setItem("adminRefresh", response.data.refresh);
      localStorage.setItem(
        "adminUser",
        JSON.stringify(response.data.user)
      );

      onLoginSuccess(response.data.user);

    } catch (err) {
      console.error("ADMIN LOGIN ERROR:", err);
      console.error("SERVER RESPONSE:", err.response?.data);

      if (err.response) {
        const serverError = err.response.data;

        setError(
          serverError.error ||
          serverError.detail ||
          (typeof serverError === "string" ? serverError : JSON.stringify(serverError)) ||
          `Login failed. Status: ${err.response.status}`
        );
      } else if (err.request) {
        setError(
          "Cannot connect to the server. Please check whether Django server is running."
        );
      } else {
        setError(err.message || "Something went wrong.");
      }

    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login-page">

      <header className="admin-login-header">
        <div className="admin-header-brand">
          <span>ATELIER LEATHERCRAFT</span>
          <span className="admin-header-badge">ADMIN</span>
        </div>

        <div className="admin-secure-label">
          <span className="secure-dot"></span>
          Secure Environment
        </div>
      </header>

      <main className="admin-login-main">
        <div className="admin-login-card">

          <div className="admin-login-content">

            <div className="admin-brand-heading">
              STRAP SET
            </div>

            <span className="admin-card-badge">ADMIN</span>

            <h1>Admin Sign In</h1>

            <p className="admin-login-description">
              Enter your credentials to access the dashboard
            </p>

            <form onSubmit={handleSubmit}>

              <div className="admin-form-group">
                <label htmlFor="admin-email">
                  ADMIN EMAIL
                </label>

                <input
                  id="admin-email"
                  type="email"
                  placeholder="Enter admin email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                />
              </div>

              <div className="admin-form-group">
                <label htmlFor="admin-password">
                  PASSWORD
                </label>

                <div className="admin-password-field">
                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />

                  <button
                    type="button"
                    className="admin-password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <p className="admin-login-error">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="admin-login-button"
                disabled={loading}
              >
                {loading ? "Signing In..." : "Sign In  →"}
              </button>

            </form>

          </div>

          <div className="admin-login-card-footer">
            <span>♙</span>
            AUTHORIZED PERSONNEL ONLY
          </div>

        </div>
      </main>

      <footer className="admin-login-footer">
        <span>
          © 2024 Atelier Leathercraft Co. All rights reserved.
        </span>

        <div>
          <span>•</span>
          <span>INTERNAL ACCESS ONLY</span>
          <span>•</span>
          <span>V2.4.0</span>
        </div>
      </footer>

    </div>
  );
}

export default AdminLogin;
