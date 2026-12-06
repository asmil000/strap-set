
import { useEffect, useState } from "react";
import adminApi from "../../services/AdminApi";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";
import toast from "react-hot-toast";
import "./AdminSettings.css";

function AdminSettings({ onNavigate, onLogout }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState({
    first_name: "",
    last_name: "",
    email: "",
  });

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const response = await adminApi.get("admin/profile/");

      setProfile({
        first_name: response.data.first_name || "",
        last_name: response.data.last_name || "",
        email: response.data.email || "",
      });
    } catch (error) {
      toast.error(
        error.response?.data?.detail ||
          "Failed to load admin profile."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setProfile((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleSave = async () => {
    const firstName = profile.first_name.trim();
    const lastName = profile.last_name.trim();

    if (!firstName) {
      toast.error("First name is required.");
      return;
    }

    setSaving(true);

    try {
      const response = await adminApi.put("admin/profile/", {
        first_name: firstName,
        last_name: lastName,
      });

      const updatedUser = response.data.user;

      setProfile({
        first_name: updatedUser.first_name || "",
        last_name: updatedUser.last_name || "",
        email: updatedUser.email || profile.email,
      });

      // Update cached admin details without changing email.
      const storedAdmin = localStorage.getItem("adminUser");

      if (storedAdmin) {
        try {
          const parsedAdmin = JSON.parse(storedAdmin);

          localStorage.setItem(
            "adminUser",
            JSON.stringify({
              ...parsedAdmin,
              first_name: updatedUser.first_name,
              last_name: updatedUser.last_name,
              email: updatedUser.email || parsedAdmin.email,
            })
          );
        } catch {
          // Ignore invalid cached user data.
        }
      }

      toast.success(
        response.data.message ||
          "Admin profile updated successfully."
      );
    } catch (error) {
      const errors = error.response?.data;

      toast.error(
        errors?.first_name?.[0] ||
          errors?.last_name?.[0] ||
          errors?.detail ||
          "Failed to update admin profile."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-settings-layout">
      <AdminSidebar
        activePage="settings"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-settings-main">
        <AdminNavbar title="Admin Profile" />

        {loading ? (
          <div className="admin-settings-loading">
            Loading profile...
          </div>
        ) : (
          <>
            <div className="admin-settings-content">
              <section className="settings-section">
                <div className="settings-section-heading">
                  <div>
                    <span className="settings-section-label">
                      ACCOUNT INFORMATION
                    </span>

                    <h2>Admin Profile</h2>

                    <p>
                      View and update your admin account details.
                    </p>
                  </div>
                </div>

                <div className="settings-form-grid">
                  <div className="settings-field">
                    <label htmlFor="admin-first-name">
                      First Name
                    </label>

                    <input
                      id="admin-first-name"
                      type="text"
                      value={profile.first_name}
                      onChange={(e) =>
                        handleChange("first_name", e.target.value)
                      }
                      placeholder="Enter first name"
                    />
                  </div>

                  <div className="settings-field">
                    <label htmlFor="admin-last-name">
                      Last Name
                    </label>

                    <input
                      id="admin-last-name"
                      type="text"
                      value={profile.last_name}
                      onChange={(e) =>
                        handleChange("last_name", e.target.value)
                      }
                      placeholder="Enter last name"
                    />
                  </div>

                  <div className="settings-field settings-full-width">
                    <label htmlFor="admin-email">
                      Email Address
                    </label>

                    <input
                      id="admin-email"
                      type="email"
                      value={profile.email}
                      readOnly
                      disabled
                    />

                    <span className="settings-field-hint">
                      Email address cannot be changed from this page.
                    </span>
                  </div>
                </div>
              </section>

              <div className="settings-page-actions">
                <button
                  type="button"
                  className="settings-save-btn"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    <>
                      <span className="settings-spinner" />
                      Saving...
                    </>
                  ) : (
                    "Save Profile"
                  )}
                </button>
              </div>
            </div>

            <footer className="admin-customers-footer">
              © 2026 STRAP SET. All rights reserved.
            </footer>
          </>
        )}
      </main>
    </div>
  );
}

export default AdminSettings;
