import { useCallback, useEffect, useState } from "react";
import adminApi from "../../services/AdminApi";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";
import "./AdminDashboard.css";

/* ===== FORMAT CURRENCY ===== */

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

/* ===== STAT CARD ===== */

function StatCard({ icon, label, value }) {
  return (
    <div className="dashboard-stat-card">
      <div className="dashboard-stat-icon">{icon}</div>

      <div className="dashboard-stat-info">
        <span>{label}</span>
        <h2>{value ?? 0}</h2>
      </div>
    </div>
  );
}

/* ===== SALES CHART ===== */

function SalesChart({ title, subtitle, data = [], labelKey }) {
  const maxValue = Math.max(
    ...data.map((item) => Number(item.total || 0)),
    0
  );

  return (
    <section className="dashboard-chart-card">
      <div className="dashboard-card-heading">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>

      {data.length === 0 ? (
        <div className="dashboard-chart-empty">
          No sales data available.
        </div>
      ) : (
        <>
          <div className="dashboard-chart">
            {data.map((item, index) => {
              const value = Number(item.total || 0);

              const height =
                maxValue > 0 ? (value / maxValue) * 100 : 0;

              return (
                <div
                  className="dashboard-chart-column"
                  key={`${item[labelKey]}-${index}`}
                >
                  <div className="dashboard-chart-bar-area">
                    <span className="dashboard-chart-value">
                      {value > 0 ? formatCurrency(value) : "₹0"}
                    </span>

                    <div
                      className={`dashboard-chart-bar ${
                        value > 0 ? "has-value" : ""
                      }`}
                      style={{
                        height: `${Math.max(
                          height,
                          value > 0 ? 4 : 0
                        )}%`,
                      }}
                      title={formatCurrency(value)}
                    />
                  </div>

                  <span className="dashboard-chart-label">
                    {item[labelKey]}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="dashboard-chart-footer">
            <span>{data.length} periods</span>
            <span>Sales amount in INR</span>
          </div>
        </>
      )}
    </section>
  );
}

/* ===== ADMIN DASHBOARD ===== */

function AdminDashboard({ onNavigate, onLogout, adminUser }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async (showSpinner = false) => {
    try {
      if (showSpinner) {
        setLoading(true);
      }
      setError("");

      const response = await adminApi.get("admin/dashboard/");
      setDashboard(response.data);
    } catch (err) {
      console.error(
        "Admin dashboard error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          "Unable to load dashboard. Please try again."
      );
    } finally {
      if (showSpinner) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchDashboard(true);
  }, [fetchDashboard]);

  const customers = dashboard?.customers || {};
  const products = dashboard?.products || {};
  const orders = dashboard?.orders || {};
  const sales = dashboard?.sales || {};
  const reviews = dashboard?.reviews || {};

  const statistics = [
    {
      icon: "♙",
      label: "Total Customers",
      value: customers.total,
    },
    {
      icon: "✓",
      label: "Active Customers",
      value: customers.active,
    },
    {
      icon: "⊘",
      label: "Blocked Customers",
      value: customers.blocked,
    },
    {
      icon: "◇",
      label: "Total Products",
      value: products.total,
    },
    {
      icon: "▣",
      label: "Published Products",
      value: products.published,
    },
    {
      icon: "▤",
      label: "Total Variants",
      value: products.total_variants,
    },
    {
      icon: "!",
      label: "Low Stock Variants",
      value: products.low_stock,
    },
    {
      icon: "×",
      label: "Out of Stock Variants",
      value: products.out_of_stock,
    },
    {
      icon: "▧",
      label: "Total Orders",
      value: orders.total,
    },
    {
      icon: "◷",
      label: "Pending Orders",
      value: orders.pending,
    },
    {
      icon: "✓",
      label: "Delivered Orders",
      value: orders.delivered,
    },
    {
      icon: "×",
      label: "Cancelled Orders",
      value: orders.cancelled,
    },
    {
      icon: "▣",
      label: "Today's Orders",
      value: orders.today,
    },
    {
      icon: "▦",
      label: "Monthly Orders",
      value: orders.monthly,
    },
    {
      icon: "₹",
      label: "Total Sales",
      value: formatCurrency(sales.total),
    },
    {
      icon: "₹",
      label: "Today's Sales",
      value: formatCurrency(sales.today),
    },
    {
      icon: "₹",
      label: "Monthly Sales",
      value: formatCurrency(sales.monthly),
    },
    {
      icon: "₹",
      label: "Completed Refund Amount",
      value: formatCurrency(sales.total_refunds),
    },
    {
      icon: "↩",
      label: "Completed Refunds",
      value: sales.completed_refund_count,
    },
    {
      icon: "☆",
      label: "Total Reviews",
      value: reviews.total,
    },
    {
      icon: "✓",
      label: "Visible Reviews",
      value: reviews.visible,
    },
    {
      icon: "⊘",
      label: "Hidden Reviews",
      value: reviews.hidden,
    },
  ];

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar
        activePage="dashboard"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-dashboard-main">
        <AdminNavbar
          title="Dashboard Overview"
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="admin-dashboard-content">
          {/* REFRESH */}

          <div className="dashboard-toolbar">
            <button
              type="button"
              className="dashboard-refresh-button"
              onClick={() => fetchDashboard(false)}
              disabled={loading}
            >
              ↻ {loading ? "Loading..." : "Refresh"}
            </button>
          </div>

          {/* ERROR */}

          {error && (
            <div className="dashboard-error-message">
              <span>{error}</span>

              <button
                type="button"
                onClick={() => fetchDashboard(true)}
                disabled={loading}
              >
                Try Again
              </button>
            </div>
          )}

          {/* LOADING */}

          {loading && !dashboard ? (
            <div className="dashboard-loading">
              Loading dashboard...
            </div>
          ) : dashboard ? (
            <>
              {/* STORE STATISTICS */}

              <section className="dashboard-section">
                <div className="dashboard-section-heading">
                  <h2>Store Statistics</h2>
                  <p>
                    Overall performance at a glance.
                  </p>
                </div>

                <div className="dashboard-stats-grid">
                  {statistics.map((item) => (
                    <StatCard
                      key={item.label}
                      icon={item.icon}
                      label={item.label}
                      value={item.value}
                    />
                  ))}
                </div>
              </section>

              {/* SALES ANALYTICS */}

              <section className="dashboard-section">
                <div className="dashboard-section-heading">
                  <h2>Sales Analytics</h2>
                  <p>
                    Track your sales over time.
                  </p>
                </div>

                <div className="dashboard-charts-grid">
                  <SalesChart
                    title="Weekly Sales"
                    subtitle="Sales performance for the last 7 days."
                    data={dashboard.sales_trend || []}
                    labelKey="date"
                  />

                  <SalesChart
                    title="Monthly Sales"
                    subtitle="Sales performance for the last 12 months."
                    data={dashboard.monthly_sales_trend || []}
                    labelKey="month"
                  />
                </div>
              </section>
            </>
          ) : null}

          {/* FOOTER */}

          <footer className="admin-dashboard-footer">
            © 2026 STRAP SET. All rights reserved.
          </footer>
        </section>
      </main>
    </div>
  );
}

export default AdminDashboard;