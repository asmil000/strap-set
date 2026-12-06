
import "./Profile.css";
import AccountSidebar from "../../components/AccountSidebar";
import Navbar from "../../components/Navbar";
function Profile({
   user,
  onChangeEmail,
  onHome,
  onEditProfile,
  onLogout,
  onAddresses,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  const fullName =
    `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
    "Customer";

  const initials = (
    `${user?.first_name?.[0] || ""}${user?.last_name?.[0] || ""}`
  ).toUpperCase() || "U";

  const profileImage = user?.profile_image;

  return (
    <div className="profile-page">

      {/* NAVBAR */}
      <header>

<Navbar
  user={user}
  activePage="profile"
  onNavigate={onNavigate}
  searchQuery={searchQuery}
  onSearchChange={onSearchChange}
/>
      </header>
      {/* PROFILE LAYOUT */}
      <div className="profile-layout">

        {/* REUSABLE SIDEBAR */}
        <AccountSidebar
          activePage="profile"
          onAddresses={onAddresses}
          onLogout={onLogout}
          onNavigate={onNavigate}
        />

        {/* MAIN CONTENT */}
        <main className="profile-content">

          <div className="profile-page-heading">
            <h1>My Profile</h1>
            <p>
              Manage your personal information and account details.
            </p>
          </div>

          {/* PROFILE OVERVIEW */}
          <section className="profile-summary">
            <div className="profile-user-details">
              <div className="profile-avatar">
                {profileImage ? (
                  <img
                    src={profileImage}
                    alt="Profile"
                    className="profile-avatar-image"
                  />
                ) : (
                  initials
                )}
              </div>

              <div className="profile-user-text">
                <h2>{fullName}</h2>
                <p>{user?.email || "Email not available"}</p>
                <p>{user?.phone || "Phone number not added"}</p>
              </div>
            </div>

            <button
              className="edit-profile-button"
              onClick={onEditProfile}
            >
              Edit Profile
            </button>
          </section>

          {/* PERSONAL INFORMATION */}
          <section className="personal-info">
            <div className="section-heading">
              <h2>Personal Information</h2>
              <p>
                Your personal details associated with your account.
              </p>
            </div>

            <div className="personal-info-grid">
              <div className="info-field">
                <label>First Name</label>
                <div className="info-value">
                  {user?.first_name || "Not added"}
                </div>
              </div>

              <div className="info-field">
                <label>Last Name</label>
                <div className="info-value">
                  {user?.last_name || "Not added"}
                </div>
              </div>

              <div className="info-field">
                <label>Email Address</label>
                <div className="info-value">
                  {user?.email || "Not added"}
                </div>
              </div>

              <div className="info-field">
                <label>Phone Number</label>
                <div className="info-value">
                  {user?.phone || "Not added"}
                </div>
              </div>
            </div>
          </section>

          {/* ACCOUNT SETTINGS */}
          <section className="account-security">
            <div className="security-heading">
              <h2>Account Settings</h2>
              <p>
                Manage your email address.
              </p>
            </div>

            <div className="security-actions">
              <button
                className="security-action"
                onClick={onChangeEmail}
              >
                <span className="security-icon">✉</span>

                <span className="security-text">
                  <strong>Change Email</strong>
                  <small>
                    Update your registered email address
                  </small>
                </span>

                <span className="security-arrow">→</span>
              </button>
            </div>
          </section>

          

        </main>
      </div>

      {/* FOOTER */}
      <footer className="profile-footer">
        <p>© 2026 STRAP SET. All Rights Reserved.</p>
        <p>REFINED CRAFTSMANSHIP</p>
      </footer>

    </div>
  );
}

export default Profile;
