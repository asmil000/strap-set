
import { useState } from "react";
import "./AdminSideBar.css";

const menuItems = [
  { label: "Dashboard", page: "dashboard", icon: "▦" },
  { label: "Customers", page: "customers", icon: "♙" },
  { label: "Products", page: "products", icon: "◇" },
  { label: "Inventory", page: "inventory", icon: "▤" },
  { label: "Orders", page: "orders", icon: "▣" },
  { label: "Categories", page: "categories", icon: "▧" },
  { label: "Coupons", page: "coupons", icon: "%" },
  { label: "Offers", page: "offers", icon: "✧" },
  { label: "Product Reviews", page: "product-reviews", icon: "☆" },
  { label: "Admin Profile", page: "settings", icon: "♙" },
];

function AdminSidebar({ activePage, onNavigate, onLogout }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showLogout, setShowLogout] = useState(false);

  return (
    <>
      <aside className={`strap-sidebar ${isCollapsed ? "is-collapsed" : ""}`}>
        <div className="strap-sidebar-brand">
          {!isCollapsed && (
            <h2 className="strap-brand-title">STRAP SET</h2>
          )}

          {isCollapsed && (
            <span className="strap-brand-short">SS</span>
          )}
        </div>

        <button
          type="button"
          className="strap-collapse-button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? "›" : "‹"}
        </button>

        <div className="strap-sidebar-content">
          {!isCollapsed && (
            <p className="strap-menu-heading">MENU</p>
          )}

          <nav className="strap-navigation">
            {menuItems.map((item) => (
              <button
                type="button"
                key={item.page}
                title={isCollapsed ? item.label : ""}
                className={`strap-nav-item ${
                  activePage === item.page ? "active" : ""
                }`}
                onClick={() => onNavigate?.(item.page)}
              >
                <span className="strap-nav-icon">{item.icon}</span>

                {!isCollapsed && (
                  <span className="strap-nav-label">{item.label}</span>
                )}

                {!isCollapsed && activePage === item.page && (
                  <span className="strap-active-indicator" />
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="strap-sidebar-footer">
          <button
            type="button"
            className="strap-logout-button"
            title={isCollapsed ? "Logout" : ""}
            onClick={() => setShowLogout(true)}
          >
            <span className="strap-nav-icon">↪</span>
            {!isCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {showLogout && (
        <div
          className="strap-logout-overlay"
          onClick={() => setShowLogout(false)}
        >
          <div
            className="strap-logout-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="strap-logout-icon">↪</div>

            <h3>Logout</h3>
            <p>Are you sure you want to logout from the admin panel?</p>

            <div className="strap-logout-actions">
              <button
                type="button"
                className="strap-cancel-button"
                onClick={() => setShowLogout(false)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="strap-confirm-button"
                onClick={() => {
                  setShowLogout(false);
                  onLogout?.();
                }}
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default AdminSidebar;
