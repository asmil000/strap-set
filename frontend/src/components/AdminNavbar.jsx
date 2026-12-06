import "./AdminNavbar.css";

function AdminNavbar({ title = "Dashboard Overview" }) {
  return (
    <header className="admin-topbar">
      <div className="admin-topbar-heading">
        <span className="admin-topbar-label">
          ADMINISTRATION
        </span>

        <p>{title}</p>
      </div>
    </header>
  );
}

export default AdminNavbar;