
import "./AdminConfirmModal.css";

function AdminConfirmModal({
  isOpen,
  title = "Are you sure?",
  message = "Do you want to continue?",
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  loading = false,
  danger = false,
}) {
  if (!isOpen) return null;

  return (
    <div className="admin-confirm-overlay" onClick={onCancel}>
      <div
        className="admin-confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={`admin-confirm-icon ${danger ? "danger" : ""}`}>
          !
        </div>

        <h2 id="admin-confirm-title">{title}</h2>

        <p>{message}</p>

        <div className="admin-confirm-actions">
          <button
            type="button"
            className="admin-confirm-cancel"
            onClick={onCancel}
            disabled={loading}
          >
            {cancelText}
          </button>

          <button
            type="button"
            className={`admin-confirm-submit ${danger ? "danger" : ""}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? "Please wait..." : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AdminConfirmModal;
