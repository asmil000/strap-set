import { useEffect, useState, useCallback } from "react";

import adminApi from "../../services/AdminApi";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";

import "./CustomerList.css";

function CustomerList({
  page,
  onPageChange,
  onViewCustomer,
  onNavigate,
  onLogout,
  adminUser,
}) {
  const [customers, setCustomers] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [loading, setLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);

  const [error, setError] = useState("");

  // --------------------------------------------------
  // SAVE CURRENT PAGE
  // --------------------------------------------------

  useEffect(() => {
    sessionStorage.setItem(
      "adminCustomersPage",
      String(page)
    );
  }, [page]);

  // --------------------------------------------------
  // FETCH CUSTOMERS
  // --------------------------------------------------

  const fetchCustomers = useCallback(async () => {
    try {
      setIsFetching(true);
      setError("");

      const response = await adminApi.get("admin/users/", {
        params: {
          search: search.trim(),
          status: statusFilter,
          sort: sortBy,
          page,
        },
      });

      const data = response.data;

      setCustomers(data.results || []);
      setTotalCount(data.count || 0);
      setHasNext(Boolean(data.next));
      setHasPrevious(Boolean(data.previous));

      sessionStorage.setItem(
        "adminCustomersPage",
        String(page)
      );

    } catch (err) {
      console.error(
        "Customer list error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          "Unable to load customers. Please try again."
      );
    } finally {
      setLoading(false);
      setIsFetching(false);
    }
  }, [search, statusFilter, sortBy, page]);

  // --------------------------------------------------
  // FETCH WHEN SEARCH, FILTER, SORT OR PAGE CHANGES
  // --------------------------------------------------

  useEffect(() => {
    const delay = setTimeout(() => {
      fetchCustomers();
    }, 300);

    return () => clearTimeout(delay);
  }, [fetchCustomers]);

  // --------------------------------------------------
  // SEARCH
  // --------------------------------------------------

  function handleSearchChange(value) {
    setSearch(value);

    onPageChange(1);

    sessionStorage.setItem(
      "adminCustomersPage",
      "1"
    );
  }

  // --------------------------------------------------
  // PAGE CHANGE
  // --------------------------------------------------

  function handlePageChange(newPage) {
    if (newPage < 1 || newPage === page || isFetching) {
      return;
    }

    onPageChange(newPage);

    sessionStorage.setItem(
      "adminCustomersPage",
      String(newPage)
    );
  }

  // --------------------------------------------------
  // CLEAR SEARCH AND FILTERS
  // --------------------------------------------------

  function handleClear() {
    setSearch("");
    setStatusFilter("all");
    setSortBy("newest");

    onPageChange(1);

    sessionStorage.setItem(
      "adminCustomersPage",
      "1"
    );
  }

  // --------------------------------------------------
  // VIEW CUSTOMER DETAILS
  // --------------------------------------------------

  function handleViewCustomer(customer) {
    sessionStorage.setItem(
      "adminCustomersPage",
      String(page)
    );

    onViewCustomer?.(customer);
  }

  // --------------------------------------------------
  // SUMMARY COUNTS
  // --------------------------------------------------

  const activeCount = customers.filter(
    (customer) => customer.account_status === "ACTIVE"
  ).length;

  const blockedCount = customers.filter(
    (customer) => customer.account_status === "BLOCKED"
  ).length;

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="admin-customers-layout">

      <AdminSidebar
        activeItem="Customers"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-customers-main">

        <AdminNavbar
          title="Customer Management"
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="admin-customers-content">

          {/* SUMMARY CARDS */}

          <div className="customer-summary-grid">

            <div className="customer-summary-card">
              <div className="summary-icon total-icon">
                ♙
              </div>

              <div>
                <span>Total Customers</span>
                <h2>{totalCount}</h2>
              </div>
            </div>

            <div className="customer-summary-card">
              <div className="summary-icon active-icon">
                ✓
              </div>

              <div>
                <span>Active on this page</span>
                <h2>{activeCount}</h2>
              </div>
            </div>

            <div className="customer-summary-card">
              <div className="summary-icon blocked-icon">
                ⊘
              </div>

              <div>
                <span>Blocked on this page</span>
                <h2>{blockedCount}</h2>
              </div>
            </div>

          </div>

          {/* CUSTOMER TABLE CARD */}

          <section className="customer-table-card">

            <div className="customer-table-heading">

              <div>
                <h2>Customer List</h2>

                <p>
                  View and manage all registered customers.
                </p>
              </div>

              <span className="customer-total-label">
                {totalCount} Customers
              </span>

            </div>

            {/* SEARCH AND FILTERS */}

            <div className="customer-search-row">

              {/* SEARCH */}

              <div className="customer-search-box">
                <span>⌕</span>

                <input
                  type="text"
                  placeholder="Search by name or email..."
                  value={search}
                  onChange={(e) =>
                    handleSearchChange(e.target.value)
                  }
                />
              </div>

              {/* STATUS FILTER */}

              <select
                className="customer-filter-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);

                  onPageChange(1);

                  sessionStorage.setItem(
                    "adminCustomersPage",
                    "1"
                  );
                }}
              >
                <option value="all">
                  All Customers
                </option>

                <option value="active">
                  Active
                </option>

                <option value="blocked">
                  Blocked
                </option>
              </select>

              {/* SORT */}

              <select
                className="customer-filter-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);

                  onPageChange(1);

                  sessionStorage.setItem(
                    "adminCustomersPage",
                    "1"
                  );
                }}
              >
                <option value="newest">
                  Newest First
                </option>

                <option value="oldest">
                  Oldest First
                </option>

                <option value="name_asc">
                  Name A–Z
                </option>

                <option value="name_desc">
                  Name Z–A
                </option>
              </select>

              {/* CLEAR */}

              <button
                type="button"
                className="customer-clear-button"
                onClick={handleClear}
              >
                Clear
              </button>

            </div>

            {/* ERROR */}

            {error && (
              <div className="customer-error-message">
                {error}
              </div>
            )}

            {/* CUSTOMER TABLE */}

            <div className="customer-table-wrapper">

              <table className="customer-table">

                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Email Address</th>
                    <th>Phone</th>
                    <th>Joined Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>

                  {loading ? (

                    <tr>
                      <td
                        colSpan="6"
                        className="customer-table-message"
                      >
                        Loading customers...
                      </td>
                    </tr>

                  ) : customers.length === 0 ? (

                    <tr>
                      <td
                        colSpan="6"
                        className="customer-table-message"
                      >
                        No customers found.
                      </td>
                    </tr>

                  ) : (

                    customers.map((customer) => {

                      const fullName =
                        `${customer.first_name || ""} ${
                          customer.last_name || ""
                        }`.trim() || "Customer";

                      return (
                        <tr key={customer.id}>

                          {/* CUSTOMER NAME */}

                          <td>
                            <div className="customer-name-cell">

                              <div className="customer-table-avatar">
                                {fullName.charAt(0).toUpperCase()}
                              </div>

                              <strong>{fullName}</strong>

                            </div>
                          </td>

                          {/* EMAIL */}

                          <td>
                            {customer.email}
                          </td>

                          {/* PHONE */}

                          <td>
                            {customer.phone || "—"}
                          </td>

                          {/* JOINED DATE */}

                          <td>
                            {customer.created_at
                              ? new Date(
                                  customer.created_at
                                ).toLocaleDateString("en-IN")
                              : "—"}
                          </td>

                          {/* STATUS */}

                          <td>
                            <span
                              className={`customer-status ${
                                customer.account_status === "ACTIVE"
                                  ? "status-active"
                                  : "status-blocked"
                              }`}
                            >
                              {customer.account_status}
                            </span>
                          </td>

                          {/* VIEW DETAILS */}

                          <td>
                            <button
                              type="button"
                              className="customer-view-button"
                              onClick={() =>
                                handleViewCustomer(customer)
                              }
                            >
                              View Details
                              <span> →</span>
                            </button>
                          </td>

                        </tr>
                      );
                    })

                  )}

                </tbody>

              </table>

            </div>

            {/* PAGINATION */}

            <div className="customer-pagination">

              <span>
                Showing {customers.length} of {totalCount} customers
              </span>

              <div className="pagination-buttons">

                <button
                  type="button"
                  disabled={!hasPrevious || isFetching}
                  onClick={() =>
                    handlePageChange(page - 1)
                  }
                >
                  ← Previous
                </button>

                <span className="pagination-current-page">
                  {page}
                </span>

                <button
                  type="button"
                  disabled={!hasNext || isFetching}
                  onClick={() =>
                    handlePageChange(page + 1)
                  }
                >
                  Next →
                </button>

              </div>

            </div>

          </section>

          {/* FOOTER */}

          <footer className="admin-customers-footer">
            © 2026 STRAP SET. All rights reserved.
          </footer>

        </section>

      </main>

    </div>
  );
}

export default CustomerList;