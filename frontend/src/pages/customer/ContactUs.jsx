
import { useState } from "react";
import "./ContactUs.css";

import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import api from "../../services/api";
import SuccessToast from "../../components/SuccessToast";
function ContactUs({
  user,
  onSignIn,
  onProfile,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  function handleChange(e) {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    setSuccess("");
    setError("");
    setLoading(true);

    try {
      const response = await api.post("contact/", formData);

      setSuccess(
        response.data.message ||
          "Your message has been sent successfully."
      );

      setFormData({
        name: "",
        email: "",
        subject: "",
        message: "",
      });
    } catch (err) {
      const responseData = err.response?.data;

      if (responseData && typeof responseData === "object") {
        const firstError = Object.values(responseData).flat()[0];

        setError(
          typeof firstError === "string"
            ? firstError
            : "Unable to send your message. Please try again."
        );
      } else {
        setError(
          "Unable to send your message. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="contact-page">

      <Navbar
        user={user}
        onSignIn={onSignIn}
        onProfile={onProfile}
        activePage="contact"
        onNavigate={onNavigate}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />


      
        <SuccessToast
  message={success}
  onClose={() => setSuccess("")}
/>

      <section className="contact-hero">
        <p className="contact-label">GET IN TOUCH</p>
        <h1>We'd Love to Hear From You</h1>
        <p>
          Have a question about our products or need assistance
          with your order? Send us a message.
        </p>
      </section>

      <section className="contact-content">
        <div className="contact-information">
          <p className="contact-label">CONTACT STRAP SET</p>
          <h2>Let's Start a Conversation</h2>

          <p>
            We're here to help with product enquiries,
            orders, and any questions you may have.
          </p>

          <div className="contact-info-item">
            <span>EMAIL</span>
            <p>strapset5@gmail.com</p>
          </div>

          <div className="contact-info-item">
            <span>SUPPORT</span>
            <p>Customer assistance and order enquiries</p>
          </div>

          <div className="contact-info-item">
            <span>BRAND</span>
            <p>STRAP SET – Premium Leather Belts</p>
          </div>
        </div>

        <div className="contact-form-container">
          <h2>Send Us a Message</h2>

          
        

          {error && (
            <div className="contact-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="contact-form-group">
              <label htmlFor="contact-name">Full Name</label>
              <input
                id="contact-name"
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter your full name"
                required
                maxLength={100}
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="contact-email">Email Address</label>
              <input
                id="contact-email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email address"
                required
                maxLength={254}
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="contact-subject">Subject</label>
              <input
                id="contact-subject"
                type="text"
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                placeholder="What is your enquiry about?"
                required
                maxLength={150}
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                placeholder="Write your message here..."
                rows={6}
                required
                maxLength={3000}
              />
            </div>

            <button
              type="submit"
              className="contact-submit-button"
              disabled={loading}
            >
              {loading ? "SENDING..." : "SEND MESSAGE"}
            </button>
          </form>
        </div>
      </section>

      <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default ContactUs;
