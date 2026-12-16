
import { useEffect, useState, useRef } from "react";
import Cropper from "react-easy-crop";
import adminApi from "../../services/AdminApi";
import "./AddProduct.css";

/* =====================================
   CROP AND RESIZE IMAGE
===================================== */

const createCroppedImage = (imageSrc, pixelCrop) => {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        reject(new Error("Unable to process image."));
        return;
      }

      canvas.width = 1000;
      canvas.height = 1000;

      ctx.drawImage(
        image,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        1000,
        1000
      );

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Image resizing failed."));
            return;
          }

          resolve(blob);
        },
        "image/jpeg",
        0.9
      );
    };

    image.onerror = () => {
      reject(new Error("Unable to load image for cropping."));
    };

    image.src = imageSrc;
  });
};

/* =====================================
   EMPTY VARIANT
===================================== */

const createVariantSku = () =>
  `SKU-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

const createEmptyVariant = () => ({
  id: null,
  size: "",
  color: "",
  sku: createVariantSku(),
  price: "",
  stock: "",
  is_active: true,
  images: [],
});

/* =====================================
   ADD / EDIT PRODUCT MODAL
===================================== */

function AddProduct({
  productId,
  onClose,
  onProductSaved,
}) {
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    category: "",
    collections: [],
    price: "",
    stock: "",
    is_published: false,
  });

  const [variants, setVariants] = useState([]);
  const [removedVariantIds, setRemovedVariantIds] = useState([]);

  const [activeCrop, setActiveCrop] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const [loading, setLoading] = useState(false);
  const [cropSaving, setCropSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const imageUrlsRef = useRef(new Set());

  const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

  /* =====================================
     OBJECT URL CLEANUP
  ===================================== */

  useEffect(() => {
    return () => {
      imageUrlsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      imageUrlsRef.current.clear();
    };
  }, []);

  const createPreview = (file) => {
    const preview = URL.createObjectURL(file);
    imageUrlsRef.current.add(preview);
    return preview;
  };

  const revokePreview = (preview) => {
    if (preview?.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
      imageUrlsRef.current.delete(preview);
    }
  };

  /* =====================================
     CLOSE MODAL
  ===================================== */

  const handleClose = () => {
    if (loading || cropSaving) return;
    onClose?.();
  };

  // Close with Escape key
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [loading, cropSaving]);

  /* =====================================
     LOAD CATEGORIES AND COLLECTIONS
  ===================================== */

  useEffect(() => {
    let isMounted = true;

    async function fetchDropdownData() {
      try {
        const [categoryResponse, collectionResponse] =
          await Promise.all([
            adminApi.get("admin/categories/"),
            adminApi.get("admin/collections/"),
          ]);

        if (!isMounted) return;

        const categoryData = categoryResponse.data;
        const collectionData = collectionResponse.data;

        setCategories(
          Array.isArray(categoryData.results)
            ? categoryData.results
            : Array.isArray(categoryData)
              ? categoryData
              : []
        );

        setCollections(
          Array.isArray(collectionData.results)
            ? collectionData.results
            : Array.isArray(collectionData)
              ? collectionData
              : []
        );
      } catch {
        if (isMounted) {
          setError("Unable to load categories and collections.");
        }
      }
    }

    fetchDropdownData();

    return () => {
      isMounted = false;
    };
  }, []);

  /* =====================================
     LOAD PRODUCT FOR EDITING
  ===================================== */

  useEffect(() => {
    if (!productId) return;

    let isMounted = true;

    async function fetchProductDetails() {
      try {
        setLoading(true);
        setError("");

        const [productResponse, variantResponse] =
          await Promise.all([
            adminApi.get(`admin/products/${productId}/`),
            adminApi.get(`admin/products/${productId}/variants/`),
          ]);

        if (!isMounted) return;

        const product = productResponse.data;

        const variantData = Array.isArray(variantResponse.data)
          ? variantResponse.data
          : variantResponse.data.results || [];

        setVariants(
          variantData.map((variant) => ({
            id: variant.id,
            size: variant.size || "",
            color: variant.color || "",
            sku: variant.sku || "",
            price: String(variant.price ?? ""),
            stock: String(variant.stock ?? ""),
            is_active: Boolean(variant.is_active),

            images: (variant.images || []).map((img) => ({
              id: img.id,
              file: null,
              preview: img.image,
              isPrimary: Boolean(img.is_primary),
              isExisting: true,
              isModified: false,
            })),
          }))
        );

        setFormData({
          name: product.name || "",
          description: product.description || "",
          category: String(
            typeof product.category === "object"
              ? product.category.id
              : product.category || ""
          ),
          collections: (product.collections || []).map(
            (collection) =>
              Number(
                typeof collection === "object"
                  ? collection.id
                  : collection
              )
          ),
          price: String(product.price ?? ""),
          stock: String(product.stock ?? ""),
          is_published: Boolean(product.is_published),
        });
      } catch (err) {
        if (isMounted) {
          setError(
            err.response?.data?.detail ||
              "Unable to load product details."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchProductDetails();

    return () => {
      isMounted = false;
    };
  }, [productId]);

  /* =====================================
     FORM HANDLERS
  ===================================== */

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));

    setError("");
  };

  const handleCollectionChange = (e) => {
    const selectedValues = Array.from(
      e.target.selectedOptions,
      (option) => Number(option.value)
    );

    setFormData((previous) => ({
      ...previous,
      collections: selectedValues,
    }));

    setError("");
  };

  /* =====================================
     VARIANT HANDLERS
  ===================================== */

  const handleAddVariant = () => {
    setVariants((previous) => [
      ...previous,
      createEmptyVariant(),
    ]);

    setError("");
  };

  const handleVariantChange = (index, field, value) => {
    setVariants((previous) =>
      previous.map((variant, i) =>
        i === index
          ? { ...variant, [field]: value }
          : variant
      )
    );

    setError("");
  };

  const handleRemoveVariant = (index) => {
    const variantToRemove = variants[index];

    if (variantToRemove?.id) {
      setRemovedVariantIds((previous) => [
        ...previous,
        variantToRemove.id,
      ]);
    }

    (variantToRemove?.images || []).forEach((img) => {
      revokePreview(img.preview);
    });

    if (activeCrop) {
      if (activeCrop.variantIndex === index) {
        setActiveCrop(null);
        setCroppedAreaPixels(null);
      } else if (activeCrop.variantIndex > index) {
        setActiveCrop((previous) => ({
          ...previous,
          variantIndex: previous.variantIndex - 1,
        }));
      }
    }

    setVariants((previous) =>
      previous.filter((_, i) => i !== index)
    );

    setError("");
  };

  /* =====================================
     VARIANT IMAGE UPLOAD
  ===================================== */

  const handleVariantImageChange = (e, variantIndex) => {
    const selectedFiles = Array.from(e.target.files || []);

    if (!selectedFiles.length) return;

    const validImages = [];
    const invalidMessages = [];

    selectedFiles.forEach((file) => {
      if (!file.type.startsWith("image/")) {
        invalidMessages.push(
          `${file.name}: Invalid image format.`
        );
        return;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        invalidMessages.push(
          `${file.name}: Image must be below 10 MB.`
        );
        return;
      }

      validImages.push({
        id: null,
        file,
        preview: createPreview(file),
        isPrimary: false,
        isExisting: false,
        isModified: false,
      });
    });

    setVariants((previous) =>
      previous.map((variant, index) => {
        if (index !== variantIndex) return variant;

        const combined = [
          ...(variant.images || []),
          ...validImages,
        ];

        if (
          combined.length > 0 &&
          !combined.some((img) => img.isPrimary)
        ) {
          combined[0] = {
            ...combined[0],
            isPrimary: true,
          };
        }

        return {
          ...variant,
          images: combined,
        };
      })
    );

    setError(
      invalidMessages.length
        ? invalidMessages.join(" ")
        : ""
    );

    e.target.value = "";
  };

  /* =====================================
     OPEN IMAGE CROP EDITOR
  ===================================== */

  const handleEditVariantImage = (
    variantIndex,
    imageIndex
  ) => {
    const image = variants[variantIndex]?.images?.[imageIndex];

    if (!image) return;

    setActiveCrop({ variantIndex, imageIndex });
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setError("");
    setSuccess("");
  };

  const handleCropComplete = (_, croppedPixels) => {
    setCroppedAreaPixels(croppedPixels);
  };

  /* =====================================
     APPLY CROP
  ===================================== */

  const handleSaveVariantCrop = async () => {
    if (cropSaving || !activeCrop) return;

    if (!croppedAreaPixels) {
      setError("Please select the crop area.");
      return;
    }

    const { variantIndex, imageIndex } = activeCrop;

    const selectedImage =
      variants[variantIndex]?.images?.[imageIndex];

    if (!selectedImage) return;

    setCropSaving(true);
    setError("");

    try {
      const croppedBlob = await createCroppedImage(
        selectedImage.preview,
        croppedAreaPixels
      );

      const croppedFile = new File(
        [croppedBlob],
        `variant-image-${Date.now()}.jpg`,
        { type: "image/jpeg" }
      );

      const newPreview = createPreview(croppedBlob);

      if (selectedImage.preview !== newPreview) {
        revokePreview(selectedImage.preview);
      }

      setVariants((previous) =>
        previous.map((variant, vIndex) => {
          if (vIndex !== variantIndex) return variant;

          return {
            ...variant,
            images: variant.images.map((img, i) =>
              i === imageIndex
                ? {
                    ...img,
                    file: croppedFile,
                    preview: newPreview,
                    isModified: true,
                  }
                : img
            ),
          };
        })
      );

      setActiveCrop(null);
      setCroppedAreaPixels(null);
      setCrop({ x: 0, y: 0 });
      setZoom(1);

      setSuccess("Image crop applied successfully!");
    } catch (err) {
      setError(
        err.message ||
          "Unable to crop image. Please try again."
      );
    } finally {
      setCropSaving(false);
    }
  };

  const handleCancelCrop = () => {
    setActiveCrop(null);
    setCroppedAreaPixels(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  };

  /* =====================================
     REMOVE VARIANT IMAGE
  ===================================== */

  const handleRemoveVariantImage = async (
    variantIndex,
    imageIndex
  ) => {
    const variant = variants[variantIndex];
    const image = variant?.images?.[imageIndex];

    if (!image || loading || cropSaving) return;

    if (image.isExisting) {
      const confirmDelete = window.confirm(
        "Are you sure you want to delete this variant image?"
      );

      if (!confirmDelete) return;

      try {
        setLoading(true);

        await adminApi.delete(
          `admin/product-images/${image.id}/`
        );

        revokePreview(image.preview);

        setVariants((previous) =>
          previous.map((item, index) => {
            if (index !== variantIndex) return item;

            const updated = item.images.filter(
              (_, i) => i !== imageIndex
            );

            if (
              updated.length > 0 &&
              !updated.some((img) => img.isPrimary)
            ) {
              updated[0] = {
                ...updated[0],
                isPrimary: true,
              };
            }

            return {
              ...item,
              images: updated,
            };
          })
        );

        if (
          activeCrop?.variantIndex === variantIndex &&
          activeCrop?.imageIndex === imageIndex
        ) {
          handleCancelCrop();
        } else if (
          activeCrop?.variantIndex === variantIndex &&
          activeCrop.imageIndex > imageIndex
        ) {
          setActiveCrop((previous) => ({
            ...previous,
            imageIndex: previous.imageIndex - 1,
          }));
        }

        setSuccess("Variant image deleted successfully!");
      } catch (err) {
        setError(
          err.response?.data?.detail ||
            "Unable to delete variant image."
        );
      } finally {
        setLoading(false);
      }

      return;
    }

    revokePreview(image.preview);

    setVariants((previous) =>
      previous.map((item, index) => {
        if (index !== variantIndex) return item;

        const updated = item.images.filter(
          (_, i) => i !== imageIndex
        );

        if (
          updated.length > 0 &&
          !updated.some((img) => img.isPrimary)
        ) {
          updated[0] = {
            ...updated[0],
            isPrimary: true,
          };
        }

        return {
          ...item,
          images: updated,
        };
      })
    );

    if (
      activeCrop?.variantIndex === variantIndex &&
      activeCrop?.imageIndex === imageIndex
    ) {
      handleCancelCrop();
    } else if (
      activeCrop?.variantIndex === variantIndex &&
      activeCrop.imageIndex > imageIndex
    ) {
      setActiveCrop((previous) => ({
        ...previous,
        imageIndex: previous.imageIndex - 1,
      }));
    }
  };

  /* =====================================
     SET VARIANT PRIMARY IMAGE
  ===================================== */

  const handleSetVariantPrimary = async (
    variantIndex,
    imageIndex
  ) => {
    const variant = variants[variantIndex];
    const image = variant?.images?.[imageIndex];

    if (!image || image.isPrimary || loading) return;

    if (image.isExisting && !image.isModified) {
      try {
        setLoading(true);

        await adminApi.patch(
          `admin/product-images/${image.id}/`,
          { is_primary: true }
        );

        setVariants((previous) =>
          previous.map((item, index) =>
            index === variantIndex
              ? {
                  ...item,
                  images: item.images.map((img, i) => ({
                    ...img,
                    isPrimary: i === imageIndex,
                  })),
                }
              : item
          )
        );

        setSuccess("Primary variant image updated!");
      } catch (err) {
        setError(
          err.response?.data?.detail ||
            "Unable to update primary variant image."
        );
      } finally {
        setLoading(false);
      }

      return;
    }

    setVariants((previous) =>
      previous.map((item, index) =>
        index === variantIndex
          ? {
              ...item,
              images: item.images.map((img, i) => ({
                ...img,
                isPrimary: i === imageIndex,
              })),
            }
          : item
      )
    );

    setError("");
    setSuccess("");
  };

  /* =====================================
     VALIDATION
  ===================================== */

  const validateForm = () => {
    if (!formData.name.trim()) {
      return "Product name is required.";
    }

    if (!formData.category) {
      return "Please select a category.";
    }

    const price = Number(formData.price);

    if (
      formData.price === "" ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      return "Price must be greater than zero.";
    }

    const stock = Number(formData.stock);

    if (
      formData.stock === "" ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      return "Enter a valid whole-number stock quantity.";
    }

    if (activeCrop) {
      return "Please apply or cancel the image crop before saving.";
    }

    for (let i = 0; i < variants.length; i++) {
      const variant = variants[i];

      if (
        !variant.size.trim() ||
        !variant.color.trim() ||
        !variant.sku.trim()
      ) {
        return `Please complete size, colour and SKU for Variant ${i + 1}.`;
      }

      if (
        variant.price === "" ||
        !Number.isFinite(Number(variant.price)) ||
        Number(variant.price) <= 0
      ) {
        return `Enter a valid price for Variant ${i + 1}.`;
      }

      if (
        variant.stock === "" ||
        !Number.isInteger(Number(variant.stock)) ||
        Number(variant.stock) < 0
      ) {
        return `Enter a valid stock quantity for Variant ${i + 1}.`;
      }
    }

    const combinations = variants.map(
      (variant) =>
        `${variant.size.trim().toLowerCase()}-${variant.color.trim().toLowerCase()}`
    );

    if (new Set(combinations).size !== combinations.length) {
      return "Duplicate size and colour combinations are not allowed.";
    }

    const skus = variants.map((variant) =>
      variant.sku.trim().toLowerCase()
    );

    if (new Set(skus).size !== skus.length) {
      return "Each variant must have a unique SKU.";
    }

    return "";
  };

  /* =====================================
     SAVE VARIANTS
  ===================================== */

  const saveVariants = async (savedProductId) => {
    for (const variantId of removedVariantIds) {
      await adminApi.delete(
        `admin/products/${savedProductId}/variants/${variantId}/delete/`
      );
    }

    const savedVariants = [];

    for (const variant of variants) {
      const variantData = {
        product: savedProductId,
        size: variant.size.trim(),
        color: variant.color.trim(),
        sku: variant.sku.trim(),
        price: Number(variant.price),
        stock: Number(variant.stock),
        is_active: variant.is_active,
      };

      let response;

      if (variant.id) {
        response = await adminApi.patch(
          `admin/products/${savedProductId}/variants/${variant.id}/`,
          variantData
        );
      } else {
        response = await adminApi.post(
          `admin/products/${savedProductId}/variants/`,
          variantData
        );
      }

      if (!response.data?.id) {
        throw new Error(
          "Variant was saved but its ID was not returned."
        );
      }

      savedVariants.push({
        ...variant,
        id: response.data.id,
      });
    }

    return savedVariants;
  };

  /* =====================================
     SAVE VARIANT IMAGES
  ===================================== */

  const saveVariantImages = async (
    savedProductId,
    savedVariants
  ) => {
    for (const variant of savedVariants) {
      for (const selectedImage of variant.images || []) {
        if (!selectedImage.file) continue;

        const imageData = new FormData();

        imageData.append("product", String(savedProductId));
        imageData.append("variant", String(variant.id));
        imageData.append("image", selectedImage.file);
        imageData.append(
          "is_primary",
          String(selectedImage.isPrimary)
        );

        if (selectedImage.isExisting) {
          await adminApi.patch(
            `admin/product-images/${selectedImage.id}/`,
            imageData
          );
        } else {
          await adminApi.post(
            "admin/product-images/",
            imageData
          );
        }
      }
    }
  };

  /* =====================================
     CREATE / UPDATE PRODUCT
  ===================================== */

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (loading || cropSaving) return;

    setError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    let productSaved = false;

    try {
      const productData = {
        ...formData,
        name: formData.name.trim(),
        category: Number(formData.category),
        collections: formData.collections,
        price: Number(formData.price),
        stock: Number(formData.stock),
      };

      let savedProductId;

      if (productId) {
        await adminApi.patch(
          `admin/products/${productId}/`,
          productData
        );

        savedProductId = productId;
      } else {
        const productResponse = await adminApi.post(
          "admin/products/",
          productData
        );

        savedProductId = productResponse.data.id;
      }

      productSaved = true;

      const savedVariants = await saveVariants(savedProductId);

      await saveVariantImages(
        savedProductId,
        savedVariants
      );

      setSuccess(
        productId
          ? "Product, variants and images updated successfully!"
          : "Product, variants and images created successfully!"
      );

      setTimeout(() => {
        onProductSaved?.();
      }, 1000);
    } catch (err) {
      const responseData = err.response?.data;

      if (productSaved) {
        const firstError = responseData
          ? Object.values(responseData)
              .flat()
              .find((message) => typeof message === "string")
          : null;

        setError(
          firstError ||
            err.message ||
            "Product was saved, but a variant or image operation failed. Please check the product."
        );
      } else if (responseData) {
        const firstError = Object.values(responseData)
          .flat()
          .find((message) => typeof message === "string");

        setError(firstError || "Unable to save product.");
      } else {
        setError(
          err.message ||
            "Something went wrong. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  /* =====================================
     COMPONENT UI
  ===================================== */

  return (
    <div
      className="product-form-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div
        className="product-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-modal-title"
      >
        {/* MODAL HEADER */}
        <div className="product-form-modal-header">
          <div>
            <h2 id="product-modal-title">
              {productId ? "Edit Product" : "Add New Product"}
            </h2>

            <p>
              {productId
                ? "Update the product details and variants."
                : "Create a new product for your store."}
            </p>
          </div>

          <button
            type="button"
            className="product-form-modal-close"
            onClick={handleClose}
            disabled={loading || cropSaving}
          >
            ×
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="product-form-modal-body">
          {loading && productId && variants.length === 0 ? (
            <div className="add-product-loading">
              Loading product details...
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="add-product-form"
            >
              {error && (
                <div className="add-product-error">
                  {error}
                </div>
              )}

              {success && (
                <div className="add-product-success">
                  {success}
                </div>
              )}

              {/* BASIC INFORMATION */}
              <div className="add-product-card">
                <h2>Basic Information</h2>

                <div className="add-product-field">
                  <label>Product Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Enter product name"
                    maxLength={255}
                    required
                    disabled={loading}
                  />
                </div>

                <div className="add-product-field">
                  <label>Description</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Enter product description"
                    rows="5"
                    disabled={loading}
                  />
                </div>

                <div className="add-product-grid">
                  <div className="add-product-field">
                    <label>Category *</label>
                    <select
                      name="category"
                      value={formData.category}
                      onChange={handleChange}
                      required
                      disabled={loading}
                    >
                      <option value="">Select category</option>

                      {categories.map((category) => (
                        <option
                          key={category.id}
                          value={category.id}
                        >
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="add-product-field">
                    <label>Collections</label>
                    <select
                      multiple
                      value={formData.collections.map(String)}
                      onChange={handleCollectionChange}
                      className="add-product-multiple-select"
                      disabled={loading}
                    >
                      {collections.map((collection) => (
                        <option
                          key={collection.id}
                          value={collection.id}
                        >
                          {collection.name}
                        </option>
                      ))}
                    </select>

                    <small>
                      Hold Ctrl (Windows) to select multiple collections.
                    </small>
                  </div>
                </div>
              </div>

              {/* PRICING AND INVENTORY */}
              <div className="add-product-card">
                <h2>Pricing and Inventory</h2>

                <div className="add-product-grid">
                  <div className="add-product-field">
                    <label>Base Price (₹) *</label>
                    <input
                      type="number"
                      name="price"
                      value={formData.price}
                      onChange={handleChange}
                      placeholder="Enter price"
                      min="0.01"
                      step="0.01"
                      required
                      disabled={loading}
                    />
                  </div>

                  <div className="add-product-field">
                    <label>Base Stock Quantity *</label>
                    <input
                      type="number"
                      name="stock"
                      value={formData.stock}
                      onChange={handleChange}
                      placeholder="Enter stock quantity"
                      min="0"
                      step="1"
                      required
                      disabled={loading}
                    />
                  </div>
                </div>

                <small>
                  If this product has size and colour variants, customers will see the stock of their selected variant.
                </small>
              </div>

              {/* PRODUCT VARIANTS */}
              <div className="add-product-card">
                <h2>Product Variants</h2>

                <p>
                  Add the available belt sizes, colours and individual stock quantities.
                </p>

                <div className="add-product-variant-list">
                  {variants.length === 0 && (
                    <p>
                      No variants added yet. Click Add Variant to add belt sizes and colours.
                    </p>
                  )}

                  {variants.map((variant, index) => (
                    <div
                      className="add-product-variant-item"
                      key={variant.id || `new-${index}`}
                    >
                      <div className="add-product-variant-heading">
                        <h3>Variant {index + 1}</h3>

                        <button
                          type="button"
                          onClick={() => handleRemoveVariant(index)}
                          disabled={loading}
                        >
                          Remove
                        </button>
                      </div>

                      <div className="add-product-grid">
                        <div className="add-product-field">
                          <label>Belt Size *</label>

                          <select
                            value={variant.size}
                            onChange={(e) =>
                              handleVariantChange(
                                index,
                                "size",
                                e.target.value
                              )
                            }
                            disabled={loading}
                          >
                            <option value="">Select Size</option>

                            {[
                              "30",
                              "32",
                              "34",
                              "36",
                              "38",
                              "40",
                              "S",
                              "M",
                              "L",
                              "XL",
                            ].map((size) => (
                              <option key={size} value={size}>
                                {size}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="add-product-field">
                          <label>Colour *</label>

                          <input
                            type="text"
                            list="strapset-color-options"
                            value={variant.color}
                            onChange={(e) =>
                              handleVariantChange(
                                index,
                                "color",
                                e.target.value
                              )
                            }
                            placeholder="Type or pick colour (e.g. Espresso, Tan)"
                            maxLength={40}
                            disabled={loading}
                          />

                          <datalist id="strapset-color-options">
                            <option value="Black" />
                            <option value="Brown" />
                            <option value="Tan" />
                            <option value="Espresso" />
                            <option value="Cognac" />
                            <option value="Off White" />
                            <option value="Slate" />
                          </datalist>
                        </div>

                        <div className="add-product-field">
                          <label>SKU *</label>

                          <input
                            type="text"
                            value={variant.sku}
                            onChange={(e) =>
                              handleVariantChange(
                                index,
                                "sku",
                                e.target.value
                              )
                            }
                            placeholder="Auto-generated unique SKU"
                            disabled={loading}
                          />
                        </div>

                        <div className="add-product-field">
                          <label>Variant Price (₹) *</label>

                          <input
                            type="number"
                            value={variant.price}
                            onChange={(e) =>
                              handleVariantChange(
                                index,
                                "price",
                                e.target.value
                              )
                            }
                            placeholder="Enter price"
                            min="0.01"
                            step="0.01"
                            disabled={loading}
                          />
                        </div>

                        <div className="add-product-field">
                          <label>Variant Stock *</label>

                          <input
                            type="number"
                            value={variant.stock}
                            onChange={(e) =>
                              handleVariantChange(
                                index,
                                "stock",
                                e.target.value
                              )
                            }
                            placeholder="Enter stock"
                            min="0"
                            step="1"
                            disabled={loading}
                          />
                        </div>

                        <div className="add-product-field">
                          <label>Variant Status</label>

                          <select
                            value={String(variant.is_active)}
                            onChange={(e) =>
                              handleVariantChange(
                                index,
                                "is_active",
                                e.target.value === "true"
                              )
                            }
                            disabled={loading}
                          >
                            <option value="true">Active</option>
                            <option value="false">Inactive</option>
                          </select>
                        </div>
                      </div>

                      {/* VARIANT IMAGES */}
                      <div className="variant-image-section">
                        <h4>
                          {variant.color || "Variant"} Images
                        </h4>

                        <div className="add-product-field">
                          <label>Upload Images</label>

                          <input
                            type="file"
                            multiple
                            accept="image/*"
                            onChange={(e) =>
                              handleVariantImageChange(e, index)
                            }
                            disabled={loading}
                          />

                          <small>
                            Upload multiple images for this variant.
                            Maximum 10 MB per image.
                          </small>
                        </div>

                        {/* VARIANT IMAGE GRID */}
                        {variant.images?.length > 0 && (
                          <div className="variant-image-grid">
                            {variant.images.map((img, imageIndex) => (
                              <div
                                className="variant-image-item"
                                key={img.id || img.preview}
                              >
                                <img
                                  src={img.preview}
                                  alt={`${variant.color} variant ${imageIndex + 1}`}
                                />

                                {img.isPrimary && (
                                  <span className="variant-primary-label">
                                    Primary Image
                                  </span>
                                )}

                                {img.isExisting && (
                                  <small>
                                    {img.isModified
                                      ? "Edited image - pending save"
                                      : "Existing Image"}
                                  </small>
                                )}

                                {!img.isExisting && (
                                  <small>New Image</small>
                                )}

                                <div className="variant-image-actions">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleEditVariantImage(
                                        index,
                                        imageIndex
                                      )
                                    }
                                    disabled={loading || cropSaving}
                                  >
                                    Edit / Crop
                                  </button>

                                  {!img.isPrimary && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetVariantPrimary(
                                          index,
                                          imageIndex
                                        )
                                      }
                                      disabled={loading || cropSaving}
                                    >
                                      Set Primary
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveVariantImage(
                                        index,
                                        imageIndex
                                      )
                                    }
                                    disabled={loading || cropSaving}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* CROP EDITOR */}
                        {activeCrop?.variantIndex === index &&
                          variant.images?.[activeCrop.imageIndex] && (
                            <div className="product-crop-section">
                              <h3>
                                Crop {variant.color || "Variant"} Image
                              </h3>

                              <div className="product-crop-container">
                                <Cropper
                                  image={
                                    variant.images[
                                      activeCrop.imageIndex
                                    ].preview
                                  }
                                  crop={crop}
                                  zoom={zoom}
                                  aspect={1}
                                  onCropChange={setCrop}
                                  onZoomChange={setZoom}
                                  onCropComplete={handleCropComplete}
                                />
                              </div>

                              <div className="product-zoom-control">
                                <label>Zoom</label>

                                <input
                                  type="range"
                                  min={1}
                                  max={3}
                                  step={0.1}
                                  value={zoom}
                                  onChange={(e) =>
                                    setZoom(Number(e.target.value))
                                  }
                                />
                              </div>

                              <div className="variant-image-actions">
                                <button
                                  type="button"
                                  onClick={handleSaveVariantCrop}
                                  disabled={cropSaving}
                                >
                                  {cropSaving
                                    ? "Applying..."
                                    : "Apply Crop"}
                                </button>

                                <button
                                  type="button"
                                  onClick={handleCancelCrop}
                                  disabled={cropSaving}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="add-product-variant-button"
                  onClick={handleAddVariant}
                  disabled={loading}
                >
                  + Add Belt Variant
                </button>
              </div>

              {/* PUBLICATION STATUS */}
              <div className="add-product-card">
                <h2>Publication Status</h2>

                <label className="add-product-publish">
                  <input
                    type="checkbox"
                    name="is_published"
                    checked={formData.is_published}
                    onChange={handleChange}
                    disabled={loading}
                  />

                  Publish this product immediately
                </label>
              </div>

              {/* FORM ACTIONS */}
              <div className="add-product-actions">
                <button
                  type="button"
                  className="add-product-cancel"
                  onClick={handleClose}
                  disabled={loading || cropSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="add-product-save"
                  disabled={loading || cropSaving}
                >
                  {loading
                    ? "Saving..."
                    : productId
                      ? "Update Product"
                      : "Save Product"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default AddProduct;
