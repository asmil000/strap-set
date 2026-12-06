
import { useEffect, useRef, useState } from "react";

import {
  getProducts,
  getProduct,
} from "../../services/productService";

import { getCategories } from "../../services/categoryService";

import {
  createOffer,
  getOffer,
  updateOffer,
} from "../../services/offerService";

const PRODUCT_PAGE_SIZE = 5;
const CATEGORY_PAGE_SIZE = 50;

// HANDLE PAGINATED AND NON-PAGINATED API RESPONSES

function getResponseList(data) {
  if (Array.isArray(data)) {
    return {
      results: data,
      count: data.length,
    };
  }

  return {
    results: Array.isArray(data?.results)
      ? data.results
      : [],
    count: Number(data?.count ?? data?.results?.length ?? 0),
  };
}

function OfferForm({
  offerId,
  onClose,
  onSaved,
  setAdminToast,
}) {
  const isEdit = Boolean(offerId);

  const [products, setProducts] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);

  const [categories, setCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);

  const [productSearch, setProductSearch] = useState("");
  const [categorySearch, setCategorySearch] = useState("");

  const [productPage, setProductPage] = useState(1);
  const [productCount, setProductCount] = useState(0);

  const [productLoading, setProductLoading] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const initialCategorySearch = useRef(true);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    offer_type: "PRODUCT",
    discount_type: "PERCENTAGE",
    discount_value: "",
    include_subcategories: false,
    products: [],
    categories: [],
    start_date: "",
    end_date: "",
    show_on_home: false,
    is_active: true,
  });

  const [bannerImage, setBannerImage] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const [existingBanner, setExistingBanner] = useState("");

  // =====================================
  // LOAD CATEGORIES AND EXISTING OFFER
  // =====================================

  useEffect(() => {
    let isMounted = true;

    async function loadFormData() {
      setLoading(true);
      setError("");

      try {
        const categoryResponse = await getCategories({
          page_size: CATEGORY_PAGE_SIZE,
        });

        const categoryData = getResponseList(
          categoryResponse.data
        );

        const categoryList = categoryData.results;

        if (!isMounted) return;

        setCategories(categoryList);

        if (offerId) {
          const response = await getOffer(offerId);

          if (!isMounted) return;

          const offer = response.data;

          setExistingBanner(offer.banner_image || "");

          // LOAD EXISTING PRODUCTS

          const productIds = (offer.products || []).map(
            (product) =>
              String(
                typeof product === "object"
                  ? product.id
                  : product
              )
          );

          const productDetails = await Promise.all(
            productIds.map(async (id) => {
              try {
                const productResponse = await getProduct(id);
                return productResponse.data;
              } catch (err) {
                console.error(
                  `Unable to load product ${id}:`,
                  err
                );

                return null;
              }
            })
          );

          if (!isMounted) return;

          setSelectedProducts(
            productDetails.filter(Boolean)
          );

          // LOAD EXISTING CATEGORIES

          const categoryIds = (offer.categories || []).map(
            (category) =>
              String(
                typeof category === "object"
                  ? category.id
                  : category
              )
          );

          const selectedCategoryDetails = (
            offer.categories || []
          )
            .map((category) => {
              if (typeof category === "object") {
                return category;
              }

              return categoryList.find(
                (item) =>
                  String(item.id) === String(category)
              );
            })
            .filter(Boolean);

          setSelectedCategories(
            selectedCategoryDetails
          );

          // FORMAT DATE

          const formatDate = (value) => {
            if (!value) return "";

            const date = new Date(value);

            const localDate = new Date(
              date.getTime() -
                date.getTimezoneOffset() * 60000
            );

            return localDate.toISOString().slice(0, 16);
          };

          // SET FORM DATA

          setFormData({
            name: offer.name || "",
            description: offer.description || "",

            offer_type:
              offer.offer_type || "PRODUCT",

            discount_type:
              offer.discount_type || "PERCENTAGE",

            discount_value:
              offer.discount_value ?? "",

            include_subcategories:
              offer.include_subcategories || false,

            products: productIds,
            categories: categoryIds,

            start_date: formatDate(offer.start_date),
            end_date: formatDate(offer.end_date),

            show_on_home: offer.show_on_home || false,
            is_active: offer.is_active ?? true,
          });
        }
      } catch (err) {
        console.error(
          "Offer form loading error:",
          err.response?.data || err
        );

        if (isMounted) {
          setError(
            "Unable to load categories or offer details."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadFormData();

    return () => {
      isMounted = false;
    };
  }, [offerId]);

  // =====================================
  // PRODUCT SEARCH
  // =====================================

  useEffect(() => {
    let isActive = true;

    async function searchProducts() {
      setProductLoading(true);

      try {
        const response = await getProducts({
          search: productSearch.trim(),
          page: productPage,
          page_size: PRODUCT_PAGE_SIZE,
        });

        if (!isActive) return;

        const data = getResponseList(response.data);

        setProducts(data.results);
        setProductCount(data.count);
      } catch (err) {
        if (!isActive) return;

        console.error(
          "Product search error:",
          err.response?.data || err
        );

        setProducts([]);
        setProductCount(0);
      } finally {
        if (isActive) {
          setProductLoading(false);
        }
      }
    }

    const timer = setTimeout(searchProducts, 300);

    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [productSearch, productPage]);

  // =====================================
  // CATEGORY SEARCH
  // =====================================

  useEffect(() => {
    // Initial categories are already loaded
    // in the main form loading effect.

    if (initialCategorySearch.current) {
      initialCategorySearch.current = false;
      return;
    }

    let isActive = true;

    async function searchCategories() {
      setCategoryLoading(true);

      try {
        const response = await getCategories({
          search: categorySearch.trim(),
          page_size: CATEGORY_PAGE_SIZE,
        });

        if (!isActive) return;

        const data = getResponseList(response.data);

        setCategories(data.results);
      } catch (err) {
        if (!isActive) return;

        console.error(
          "Category search error:",
          err.response?.data || err
        );

        setCategories([]);
      } finally {
        if (isActive) {
          setCategoryLoading(false);
        }
      }
    }

    const timer = setTimeout(searchCategories, 300);

    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [categorySearch]);

  // =====================================
  // BANNER PREVIEW
  // =====================================

  useEffect(() => {
    if (!bannerImage) {
      setBannerPreview("");
      return;
    }

    const previewUrl = URL.createObjectURL(bannerImage);

    setBannerPreview(previewUrl);

    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [bannerImage]);

  // =====================================
  // CLOSE ON ESCAPE
  // =====================================

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !saving) {
        onClose?.();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [onClose, saving]);

  // =====================================
  // COMMON FORM CHANGE
  // =====================================

  function handleChange(event) {
    const {
      name,
      value,
      type,
      checked,
    } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]:
        type === "checkbox" ? checked : value,
    }));
  }

  // =====================================
  // PRODUCT SELECTION
  // =====================================

  function handleProductSelect(product) {
    const id = String(product.id);

    if (formData.products.includes(id)) {
      return;
    }

    setSelectedProducts((previous) => {
      const exists = previous.some(
        (item) => String(item.id) === id
      );

      if (exists) return previous;

      return [...previous, product];
    });

    setFormData((previous) => ({
      ...previous,
      products: previous.products.includes(id)
        ? previous.products
        : [...previous.products, id],
    }));
  }

  function handleProductRemove(productId) {
    const id = String(productId);

    setSelectedProducts((previous) =>
      previous.filter(
        (product) => String(product.id) !== id
      )
    );

    setFormData((previous) => ({
      ...previous,
      products: previous.products.filter(
        (product) => String(product) !== id
      ),
    }));
  }

  // =====================================
  // CATEGORY SELECTION
  // =====================================

  function handleCategoryToggle(category) {
    const id = String(category.id);

    const alreadySelected =
      formData.categories.includes(id);

    if (alreadySelected) {
      handleCategoryRemove(id);
      return;
    }

    setFormData((previous) => ({
      ...previous,
      categories: previous.categories.includes(id)
        ? previous.categories
        : [...previous.categories, id],
    }));

    setSelectedCategories((previous) => {
      const exists = previous.some(
        (item) => String(item.id) === id
      );

      if (exists) return previous;

      return [...previous, category];
    });
  }

  function handleCategoryRemove(categoryId) {
    const id = String(categoryId);

    setFormData((previous) => ({
      ...previous,
      categories: previous.categories.filter(
        (category) => String(category) !== id
      ),
    }));

    setSelectedCategories((previous) =>
      previous.filter(
        (category) => String(category.id) !== id
      )
    );
  }

  // =====================================
  // BANNER UPLOAD
  // =====================================

  function handleBannerChange(event) {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");

      event.target.value = "";

      return;
    }

    setError("");
    setBannerImage(file);
  }

  // =====================================
  // VALIDATION
  // =====================================

  function validateForm() {
    if (!formData.name.trim()) {
      return "Offer name is required.";
    }

    if (
      !formData.discount_value ||
      Number(formData.discount_value) <= 0
    ) {
      return "Enter a valid discount value.";
    }

    if (
      formData.discount_type === "PERCENTAGE" &&
      Number(formData.discount_value) > 100
    ) {
      return "Percentage discount cannot exceed 100%.";
    }

    if (
      formData.offer_type === "PRODUCT" &&
      formData.products.length === 0
    ) {
      return "Select at least one product.";
    }

    if (
      formData.offer_type === "CATEGORY" &&
      formData.categories.length === 0
    ) {
      return "Select at least one category.";
    }

    if (
      formData.offer_type === "BOTH" &&
      formData.products.length === 0 &&
      formData.categories.length === 0
    ) {
      return "Select at least one product or category.";
    }

    if (
      !formData.start_date ||
      !formData.end_date
    ) {
      return "Select start date and end date.";
    }

    if (
      new Date(formData.end_date) <=
      new Date(formData.start_date)
    ) {
      return "End date must be after start date.";
    }

    return "";
  }

  // =====================================
  // SAVE OFFER
  // =====================================

  async function handleSubmit(event) {
    event.preventDefault();

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError("");

    try {
      const data = new FormData();

      data.append("name", formData.name.trim());
      data.append("description", formData.description);

      data.append("offer_type", formData.offer_type);
      data.append("discount_type", formData.discount_type);
      data.append("discount_value", formData.discount_value);

      data.append(
        "include_subcategories",
        formData.include_subcategories
      );

      data.append("start_date", formData.start_date);
      data.append("end_date", formData.end_date);

      data.append("show_on_home", formData.show_on_home);
      data.append("is_active", formData.is_active);

      formData.products.forEach((id) => {
        data.append("products", id);
      });

      formData.categories.forEach((id) => {
        data.append("categories", id);
      });

      if (bannerImage) {
        data.append("banner_image", bannerImage);
      }

      if (isEdit) {
        await updateOffer(offerId, data);
      } else {
        await createOffer(data);
      }

      setAdminToast?.({
        show: true,
        message: isEdit
          ? "Offer updated successfully!"
          : "Offer created successfully!",
        type: "success",
      });

      onSaved?.();
    } catch (err) {
      console.error(
        "Offer save error:",
        err.response?.data || err
      );

      const response = err.response?.data;

      setError(
        typeof response === "object" && response !== null
          ? Object.entries(response)
              .map(([key, value]) => {
                const message = Array.isArray(value)
                  ? value.join(" ")
                  : typeof value === "object"
                    ? JSON.stringify(value)
                    : value;

                return `${key}: ${message}`;
              })
              .join(" | ")
          : "Unable to save offer. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  // =====================================
  // UI
  // =====================================

  return (
    <div
      className="offer-modal-overlay"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !saving
        ) {
          onClose?.();
        }
      }}
    >
      <div
        className="offer-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="offer-modal-title"
      >
        {/* HEADER */}

        <div className="offer-modal-header">
          <div>
            <span className="offer-modal-eyebrow">
              OFFER MANAGEMENT
            </span>

            <h2 id="offer-modal-title">
              {isEdit ? "Edit Offer" : "Create New Offer"}
            </h2>

            <p>
              {isEdit
                ? "Update your promotional offer details."
                : "Add a new promotional offer to your store."}
            </p>
          </div>

          <button
            type="button"
            className="offer-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close offer form"
          >
            ×
          </button>
        </div>

        {/* BODY */}

        <div className="offer-modal-body">
          {loading ? (
            <div className="offer-form-loading">
              Loading offer form...
            </div>
          ) : (
            <>
              {error && (
                <div className="customer-error-message">
                  {error}
                </div>
              )}

              <div className="offer-form-card">
                <form onSubmit={handleSubmit}>
                  {/* OFFER INFORMATION */}

                  <div className="offer-form-section-heading">
                    <h2>Offer Information</h2>
                    <p>
                      Enter the basic details of your offer.
                    </p>
                  </div>

                  <div className="offer-form-grid">
                    <div className="offer-form-field full-width">
                      <label>Offer Name *</label>

                      <input
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder="Enter offer name"
                        required
                      />
                    </div>

                    <div className="offer-form-field full-width">
                      <label>Description</label>

                      <textarea
                        name="description"
                        value={formData.description}
                        onChange={handleChange}
                        placeholder="Enter offer description"
                      />
                    </div>

                    {/* OFFER TYPE */}

                    <div className="offer-form-field">
                      <label>Offer Type *</label>

                      <select
                        name="offer_type"
                        value={formData.offer_type}
                        onChange={handleChange}
                      >
                        <option value="PRODUCT">
                          Product
                        </option>

                        <option value="CATEGORY">
                          Category
                        </option>

                        <option value="BOTH">
                          Product and Category
                        </option>
                      </select>
                    </div>

                    {/* DISCOUNT TYPE */}

                    <div className="offer-form-field">
                      <label>Discount Type *</label>

                      <select
                        name="discount_type"
                        value={formData.discount_type}
                        onChange={handleChange}
                      >
                        <option value="PERCENTAGE">
                          Percentage
                        </option>

                        <option value="FIXED">
                          Fixed Amount
                        </option>
                      </select>
                    </div>

                    {/* PRODUCT SEARCH */}

                    {(formData.offer_type === "PRODUCT" ||
                      formData.offer_type === "BOTH") && (
                      <div className="offer-form-field full-width">
                        <label>Select Products *</label>

                        <input
                          type="text"
                          value={productSearch}
                          onChange={(event) => {
                            setProductSearch(event.target.value);
                            setProductPage(1);
                          }}
                          placeholder="Search by product name, description, category, color or size..."
                        />

                        {/* SELECTED PRODUCTS */}

                        {selectedProducts.length > 0 && (
                          <div className="offer-selected-products">
                            <p>
                              Selected Products (
                              {selectedProducts.length})
                            </p>

                            {selectedProducts.map((product) => (
                              <div
                                key={product.id}
                                className="offer-selected-product"
                              >
                                <span>{product.name}</span>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleProductRemove(product.id)
                                  }
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* PRODUCT RESULTS */}

                        <div className="offer-product-results">
                          {productLoading ? (
                            <p>Searching products...</p>
                          ) : products.length === 0 ? (
                            <p>No products found.</p>
                          ) : (
                            products.map((product) => {
                              const isSelected =
                                formData.products.includes(
                                  String(product.id)
                                );

                              return (
                                <div
                                  key={product.id}
                                  className="offer-product-result"
                                >
                                  <div>
                                    <strong>
                                      {product.name}
                                    </strong>

                                    <small>
                                      {product.sku ||
                                        `Product ID: ${product.id}`}
                                    </small>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isSelected}
                                    onClick={() =>
                                      handleProductSelect(product)
                                    }
                                  >
                                    {isSelected
                                      ? "Selected"
                                      : "+ Select"}
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* PRODUCT PAGINATION */}

                        <div className="offer-product-pagination">
                          <button
                            type="button"
                            disabled={
                              productPage <= 1 ||
                              productLoading
                            }
                            onClick={() =>
                              setProductPage(
                                (page) => page - 1
                              )
                            }
                          >
                            Previous
                          </button>

                          <span>
                            Page {productPage} · {productCount} products
                          </span>

                          <button
                            type="button"
                            disabled={
                              productLoading ||
                              productPage * PRODUCT_PAGE_SIZE >=
                                productCount
                            }
                            onClick={() =>
                              setProductPage(
                                (page) => page + 1
                              )
                            }
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}

                    {/* CATEGORY SEARCH */}

                    {(formData.offer_type === "CATEGORY" ||
                      formData.offer_type === "BOTH") && (
                      <div className="offer-form-field full-width">
                        <label>Select Categories *</label>

                        <input
                          type="text"
                          value={categorySearch}
                          onChange={(event) =>
                            setCategorySearch(event.target.value)
                          }
                          placeholder="Search categories..."
                        />

                        {/* SELECTED CATEGORIES */}

                        {selectedCategories.length > 0 && (
                          <div className="offer-selected-products">
                            <p>
                              Selected Categories (
                              {formData.categories.length})
                            </p>

                            {selectedCategories.map((category) => (
                              <div
                                key={category.id}
                                className="offer-selected-product"
                              >
                                <span>{category.name}</span>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCategoryRemove(category.id)
                                  }
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* CATEGORY RESULTS */}

                        <div className="offer-category-results">
                          {categoryLoading ? (
                            <p>Searching categories...</p>
                          ) : categories.length === 0 ? (
                            <p>No categories found.</p>
                          ) : (
                            categories.map((category) => (
                              <label
                                key={category.id}
                                className="offer-category-option"
                              >
                                <input
                                  type="checkbox"
                                  checked={formData.categories.includes(
                                    String(category.id)
                                  )}
                                  onChange={() =>
                                    handleCategoryToggle(category)
                                  }
                                />

                                <span>{category.name}</span>
                              </label>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* INCLUDE SUBCATEGORIES */}

                    {(formData.offer_type === "CATEGORY" ||
                      formData.offer_type === "BOTH") && (
                      <div className="offer-form-checkbox full-width">
                        <label>
                          <input
                            type="checkbox"
                            name="include_subcategories"
                            checked={
                              formData.include_subcategories
                            }
                            onChange={handleChange}
                          />

                          Include Subcategories
                        </label>
                      </div>
                    )}

                    {/* DISCOUNT VALUE */}

                    <div className="offer-form-field">
                      <label>Discount Value *</label>

                      <input
                        type="number"
                        name="discount_value"
                        value={formData.discount_value}
                        onChange={handleChange}
                        min="0.01"
                        step="0.01"
                        placeholder="Enter discount value"
                        required
                      />
                    </div>

                    {/* BANNER IMAGE */}

                    <div className="offer-form-field">
                      <label>Banner Image</label>

                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleBannerChange}
                      />
                    </div>

                    {bannerPreview && (
                      <div className="offer-existing-banner">
                        <img
                          src={bannerPreview}
                          alt="New offer banner preview"
                        />

                        <p>New banner preview</p>

                        <button
                          type="button"
                          onClick={() => setBannerImage(null)}
                        >
                          Remove selected image
                        </button>
                      </div>
                    )}

                    {existingBanner && !bannerImage && (
                      <div className="offer-existing-banner">
                        <img
                          src={existingBanner}
                          alt="Current offer banner"
                        />

                        <p>Current banner image</p>
                      </div>
                    )}

                    {/* START DATE */}

                    <div className="offer-form-field">
                      <label>Start Date *</label>

                      <input
                        type="datetime-local"
                        name="start_date"
                        value={formData.start_date}
                        onChange={handleChange}
                        required
                      />
                    </div>

                    {/* END DATE */}

                    <div className="offer-form-field">
                      <label>End Date *</label>

                      <input
                        type="datetime-local"
                        name="end_date"
                        value={formData.end_date}
                        onChange={handleChange}
                        required
                      />
                    </div>
                  </div>

                  {/* DISPLAY SETTINGS */}

                  <div className="offer-form-section-heading offer-settings-heading">
                    <h2>Display Settings</h2>

                    <p>
                      Choose how this offer should appear in your store.
                    </p>
                  </div>

                  <div className="offer-form-checkbox-group">
                    <label>
                      <input
                        type="checkbox"
                        name="show_on_home"
                        checked={formData.show_on_home}
                        onChange={handleChange}
                      />

                      Show on Home Page
                    </label>

                    <label>
                      <input
                        type="checkbox"
                        name="is_active"
                        checked={formData.is_active}
                        onChange={handleChange}
                      />

                      Active Offer
                    </label>
                  </div>

                  {/* FORM ACTIONS */}

                  <div className="offer-form-actions">
                    <button
                      type="button"
                      className="offer-cancel-button"
                      onClick={onClose}
                      disabled={saving}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className="offer-save-button"
                      disabled={saving}
                    >
                      {saving
                        ? "Saving..."
                        : isEdit
                          ? "Update Offer"
                          : "Create Offer"}
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default OfferForm;
