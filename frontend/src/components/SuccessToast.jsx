import "./SuccessToast.css";

function SuccessToast({ message, onClose }) {
  if (!message) return null;

  return (
    <div className="success-toast">
      <div className="success-toast-icon">✓</div>

      <div className="success-toast-content">
        <strong>Success</strong>
        <p>{message}</p>
      </div>

      <button
        type="button"
        className="success-toast-close"
        onClick={onClose}
        aria-label="Close notification"
      >
        ×
      </button>
    </div>
  );
}

export default SuccessToast;