
import { useState, useEffect, useCallback } from "react";
import "./Categories.css";

import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";

import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../../services/categoryService";

import {
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
} from "../../services/collectionService";

function getSavedPage(key) {
  const saved = Number(sessionStorage.getItem(key));
  return Number.isInteger(saved) && saved > 0 ? saved : 1;
}

function Categories({ onNavigate, onLogout, adminUser }) {
  const [activeTab, setActiveTab] = useState("categories");

  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [allCategories, setAllCategories] = useState([]);

  // CATEGORY PAGINATION
  const [categoryPage, setCategoryPage] = useState(() =>
    getSavedPage("adminCategoriesPage")
  );
  const [categoryCount, setCategoryCount] = useState(0);
  const [categoryNext, setCategoryNext] = useState(false);
  const [categoryPrevious, setCategoryPrevious] = useState(false);

  // COLLECTION PAGINATION
  const [collectionPage, setCollectionPage] = useState(() =>
    getSavedPage("adminCollectionsPage")
  );
  const [collectionCount, setCollectionCount] = useState(0);
  const [collectionNext, setCollectionNext] = useState(false);
  const [collectionPrevious, setCollectionPrevious] = useState(false);

  const [loading, setLoading] = useState({
    categories: true,
    collections: true,
  });

  const [isFetching, setIsFetching] = useState({
    categories: false,
    collections: false,
  });

  const [error, setError] = useState("");

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);

  const [isEditingCategory, setIsEditingCategory] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState(null);

  const [showDeleteCategoryModal, setShowDeleteCategoryModal] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState(null);

  const [collectionForm, setCollectionForm] = useState({
    name: "",
    description: "",
    is_published: false,
  });

  const [collectionImage, setCollectionImage] = useState(null);
  const [isEditingCollection, setIsEditingCollection] = useState(false);
  const [editingCollectionId, setEditingCollectionId] = useState(null);

  const [showDeleteCollectionModal, setShowDeleteCollectionModal] = useState(false);
  const [deletingCollectionId, setDeletingCollectionId] = useState(null);

  const [categoryForm, setCategoryForm] = useState({
    name: "",
    description: "",
    parent_category: "",
    is_published: true,
  });

  const [categoryImage, setCategoryImage] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // FETCH CATEGORIES
  const fetchCategories = useCallback(async () => {
    try {
      setIsFetching((prev) => ({ ...prev, categories: true }));
      setError("");

      const [categoryResponse, allCategoryResponse] = await Promise.all([
        getCategories({ page: categoryPage }),
        getCategories({ page_size: 50 }),
      ]);

      const categoryData = categoryResponse.data;
      const allCategoryData = allCategoryResponse.data;

      setCategories(
        Array.isArray(categoryData)
          ? categoryData
          : categoryData.results || []
      );

      setCategoryCount(
        Array.isArray(categoryData)
          ? categoryData.length
          : categoryData.count || 0
      );

      setCategoryNext(Boolean(categoryData.next));
      setCategoryPrevious(Boolean(categoryData.previous));

      setAllCategories(
        Array.isArray(allCategoryData)
          ? allCategoryData
          : allCategoryData.results || []
      );

      sessionStorage.setItem(
        "adminCategoriesPage",
        String(categoryPage)
      );
    } catch (err) {
      console.error("Category loading error:", err.response?.data || err);

      setError(
        err.response?.data?.detail ||
          "Unable to load categories."
      );
    } finally {
      setLoading((prev) => ({ ...prev, categories: false }));
      setIsFetching((prev) => ({ ...prev, categories: false }));
    }
  }, [categoryPage]);

  // FETCH COLLECTIONS
  const fetchCollections = useCallback(async () => {
    try {
      setIsFetching((prev) => ({ ...prev, collections: true }));
      setError("");

      const response = await getCollections({
        page: collectionPage,
      });

      const data = response.data;

      setCollections(
        Array.isArray(data) ? data : data.results || []
      );

      setCollectionCount(
        Array.isArray(data)
          ? data.length
          : data.count || 0
      );

      setCollectionNext(Boolean(data.next));
      setCollectionPrevious(Boolean(data.previous));

      sessionStorage.setItem(
        "adminCollectionsPage",
        String(collectionPage)
      );
    } catch (err) {
      console.error("Collection loading error:", err.response?.data || err);

      setError(
        err.response?.data?.detail ||
          "Unable to load collections."
      );
    } finally {
      setLoading((prev) => ({ ...prev, collections: false }));
      setIsFetching((prev) => ({ ...prev, collections: false }));
    }
  }, [collectionPage]);

  // FETCH ONLY THE ACTIVE TAB
  useEffect(() => {
    if (activeTab === "categories") {
      fetchCategories();
    } else {
      fetchCollections();
    }
  }, [activeTab, fetchCategories, fetchCollections]);

  // CATEGORY PAGE CHANGE
  function handleCategoryPageChange(newPage) {
    if (newPage < 1 || newPage === categoryPage) return;

    sessionStorage.setItem(
      "adminCategoriesPage",
      String(newPage)
    );

    setCategoryPage(newPage);
  }

  // COLLECTION PAGE CHANGE
  function handleCollectionPageChange(newPage) {
    if (newPage < 1 || newPage === collectionPage) return;

    sessionStorage.setItem(
      "adminCollectionsPage",
      String(newPage)
    );

    setCollectionPage(newPage);
  }

  // OPEN CATEGORY EDIT MODAL
  const handleEditCategory = (category) => {
    setIsEditingCategory(true);
    setEditingCategoryId(category.id);

    setCategoryForm({
      name: category.name || "",
      description: category.description || "",
      parent_category: category.parent_category || "",
      is_published: category.is_published,
    });

    setCategoryImage(null);
    setFormError("");
    setShowCategoryModal(true);
  };

  // OPEN CATEGORY DELETE MODAL
  const handleDeleteCategory = (category) => {
    setDeletingCategoryId(category.id);
    setShowDeleteCategoryModal(true);
  };

  // CONFIRM CATEGORY DELETE
  const confirmDeleteCategory = async () => {
    try {
      setSaving(true);
      setError("");

      await deleteCategory(deletingCategoryId);

      setShowDeleteCategoryModal(false);
      setDeletingCategoryId(null);

      if (categoryPage > 1 && categories.length === 1) {
        handleCategoryPageChange(categoryPage - 1);
      } else {
        await fetchCategories();
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to delete category."
      );
    } finally {
      setSaving(false);
    }
  };

  // ADD / UPDATE CATEGORY
  const handleCategorySubmit = async (e) => {
    e.preventDefault();

    if (!categoryForm.name.trim()) {
      setFormError("Category name is required.");
      return;
    }

    try {
      setSaving(true);
      setFormError("");

      const formData = new FormData();

      formData.append("name", categoryForm.name.trim());
      formData.append("description", categoryForm.description);

      if (categoryForm.parent_category) {
        formData.append(
          "parent_category",
          categoryForm.parent_category
        );
      }

      formData.append("is_published", categoryForm.is_published);

      if (categoryImage) {
        formData.append("image", categoryImage);
      }

      if (isEditingCategory) {
        await updateCategory(editingCategoryId, formData);
      } else {
        await createCategory(formData);

        sessionStorage.setItem("adminCategoriesPage", "1");
        setCategoryPage(1);
      }

      setShowCategoryModal(false);

      setCategoryForm({
        name: "",
        description: "",
        parent_category: "",
        is_published: true,
      });

      setCategoryImage(null);
      setIsEditingCategory(false);
      setEditingCategoryId(null);

      if (isEditingCategory || categoryPage === 1) {
        await fetchCategories();
      }
    } catch (err) {
      const data = err.response?.data;

      setFormError(
        data?.name?.[0] ||
          data?.detail ||
          data?.parent_category?.[0] ||
          "Unable to save category."
      );
    } finally {
      setSaving(false);
    }
  };

  // OPEN COLLECTION EDIT MODAL
  const handleEditCollection = (collection) => {
    setIsEditingCollection(true);
    setEditingCollectionId(collection.id);

    setCollectionForm({
      name: collection.name || "",
      description: collection.description || "",
      is_published: collection.is_published,
    });

    setCollectionImage(null);
    setFormError("");
    setShowCollectionModal(true);
  };

  // OPEN COLLECTION DELETE MODAL
  const handleDeleteCollection = (collection) => {
    setDeletingCollectionId(collection.id);
    setShowDeleteCollectionModal(true);
  };

  // CONFIRM COLLECTION DELETE
  const confirmDeleteCollection = async () => {
    try {
      setSaving(true);
      setError("");

      await deleteCollection(deletingCollectionId);

      setShowDeleteCollectionModal(false);
      setDeletingCollectionId(null);

      if (collectionPage > 1 && collections.length === 1) {
        handleCollectionPageChange(collectionPage - 1);
      } else {
        await fetchCollections();
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to delete collection."
      );
    } finally {
      setSaving(false);
    }
  };

  // ADD / UPDATE COLLECTION
  const handleCollectionSubmit = async (e) => {
    e.preventDefault();

    if (!collectionForm.name.trim()) {
      setFormError("Collection name is required.");
      return;
    }

    try {
      setSaving(true);
      setFormError("");

      const formData = new FormData();

      formData.append("name", collectionForm.name.trim());
      formData.append("description", collectionForm.description);
      formData.append("is_published", collectionForm.is_published);

      if (collectionImage) {
        formData.append("image", collectionImage);
      }

      if (isEditingCollection) {
        await updateCollection(editingCollectionId, formData);
      } else {
        await createCollection(formData);

        sessionStorage.setItem("adminCollectionsPage", "1");
        setCollectionPage(1);
      }

      setShowCollectionModal(false);

      setCollectionForm({
        name: "",
        description: "",
        is_published: false,
      });

      setCollectionImage(null);
      setIsEditingCollection(false);
      setEditingCollectionId(null);

      if (isEditingCollection || collectionPage === 1) {
        await fetchCollections();
      }
    } catch (err) {
      const data = err.response?.data;

      setFormError(
        data?.name?.[0] ||
          data?.detail ||
          "Unable to save collection."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-customers-layout">
      <AdminSidebar
        activeItem="Categories"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-customers-main">
        <AdminNavbar
          title={
            activeTab === "categories"
              ? "Category Management"
              : "Collection Management"
          }
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="category-management-content">
          <section className="category-management-card">
            {/* TABS */}
            <div className="category-tabs">
              <button
                type="button"
                className={`category-tab ${
                  activeTab === "categories" ? "active" : ""
                }`}
                onClick={() => setActiveTab("categories")}
              >
                Categories
              </button>

              <button
                type="button"
                className={`category-tab ${
                  activeTab === "collections" ? "active" : ""
                }`}
                onClick={() => setActiveTab("collections")}
              >
                Collections
              </button>
            </div>

            {/* CATEGORIES */}
            {activeTab === "categories" && (
              <div className="category-tab-content">
                <div className="category-toolbar">
                  <div>
                    <h2>Categories</h2>
                    <p>Manage your product categories here.</p>
                  </div>

                  <button
                    type="button"
                    className="category-add-btn"
                    onClick={() => {
                      setIsEditingCategory(false);
                      setEditingCategoryId(null);

                      setCategoryForm({
                        name: "",
                        description: "",
                        parent_category: "",
                        is_published: true,
                      });

                      setCategoryImage(null);
                      setFormError("");
                      setShowCategoryModal(true);
                    }}
                  >
                    + Add Category
                  </button>
                </div>

                {loading.categories && categories.length === 0 ? (
                  <p>Loading categories...</p>
                ) : error && activeTab === "categories" ? (
                  <p className="category-error">{error}</p>
                ) : categories.length === 0 ? (
                  <p>No categories found.</p>
                ) : (
                  <div className="category-table-wrapper">
                    <table className="category-table">
                      <thead>
                        <tr>
                          <th>Image</th>
                          <th>Category Name</th>
                          <th>Parent Category</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>

                      <tbody>
                        {categories.map((category) => (
                          <tr key={category.id}>
                            <td>
                              {category.image ? (
                                <img
                                  src={category.image}
                                  alt={category.name}
                                  className="category-table-image"
                                />
                              ) : (
                                "—"
                              )}
                            </td>

                            <td>{category.name}</td>

                            <td>
                              {category.parent_category
                                ? allCategories.find(
                                    (item) =>
                                      item.id === category.parent_category
                                  )?.name || "Parent Category"
                                : "Main Category"}
                            </td>

                            <td>
                              {category.is_published
                                ? "Published"
                                : "Unpublished"}
                            </td>

                            <td>
                              <button
                                type="button"
                                onClick={() =>
                                  handleEditCategory(category)
                                }
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteCategory(category)
                                }
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {isFetching.categories && categories.length > 0 && (
                  <p>Updating categories...</p>
                )}

                {!loading.categories && !error && categoryCount > 5 && (
                  <div className="category-pagination">
                    <p>
                      Showing {categories.length} of {categoryCount} categories
                    </p>

                    <div className="category-pagination-controls">
                      <button
                        type="button"
                        disabled={!categoryPrevious || isFetching.categories}
                        onClick={() =>
                          handleCategoryPageChange(categoryPage - 1)
                        }
                      >
                        Previous
                      </button>

                      <span>Page {categoryPage}</span>

                      <button
                        type="button"
                        disabled={!categoryNext || isFetching.categories}
                        onClick={() =>
                          handleCategoryPageChange(categoryPage + 1)
                        }
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* COLLECTIONS */}
            {activeTab === "collections" && (
              <div className="category-tab-content">
                <div className="category-toolbar">
                  <div>
                    <h2>Collections</h2>
                    <p>
                      Manage your curated product collections here.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="category-add-btn"
                    onClick={() => {
                      setCollectionForm({
                        name: "",
                        description: "",
                        is_published: false,
                      });

                      setCollectionImage(null);
                      setFormError("");
                      setIsEditingCollection(false);
                      setEditingCollectionId(null);
                      setShowCollectionModal(true);
                    }}
                  >
                    + Add Collection
                  </button>
                </div>

                {loading.collections && collections.length === 0 ? (
                  <p>Loading collections...</p>
                ) : error && activeTab === "collections" ? (
                  <p className="category-error">{error}</p>
                ) : collections.length === 0 ? (
                  <p>No collections found.</p>
                ) : (
                  <div className="category-table-wrapper">
                    <table className="category-table">
                      <thead>
                        <tr>
                          <th>Image</th>
                          <th>Collection Name</th>
                          <th>Description</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>

                      <tbody>
                        {collections.map((collection) => (
                          <tr key={collection.id}>
                            <td>
                              {collection.image ? (
                                <img
                                  src={collection.image}
                                  alt={collection.name}
                                  className="category-table-image"
                                />
                              ) : (
                                "—"
                              )}
                            </td>

                            <td>{collection.name}</td>

                            <td>
                              {collection.description || "—"}
                            </td>

                            <td>
                              {collection.is_published
                                ? "Published"
                                : "Unpublished"}
                            </td>

                            <td>
                              <button
                                type="button"
                                onClick={() =>
                                  handleEditCollection(collection)
                                }
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteCollection(collection)
                                }
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {isFetching.collections && collections.length > 0 && (
                  <p>Updating collections...</p>
                )}

                {!loading.collections && !error && collectionCount > 5 && (
                  <div className="category-pagination">
                    <p>
                      Showing {collections.length} of {collectionCount} collections
                    </p>

                    <div className="category-pagination-controls">
                      <button
                        type="button"
                        disabled={!collectionPrevious || isFetching.collections}
                        onClick={() =>
                          handleCollectionPageChange(collectionPage - 1)
                        }
                      >
                        Previous
                      </button>

                      <span>Page {collectionPage}</span>

                      <button
                        type="button"
                        disabled={!collectionNext || isFetching.collections}
                        onClick={() =>
                          handleCollectionPageChange(collectionPage + 1)
                        }
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <footer className="admin-customers-footer">
            © 2026 STRAP SET. All rights reserved.
          </footer>
        </section>
      </main>

      {/* CATEGORY MODAL */}
      {showCategoryModal && (
        <div className="category-modal-overlay">
          <div className="category-modal">
            <div className="category-modal-header">
              <h2>
                {isEditingCategory ? "Edit Category" : "Add New Category"}
              </h2>

              <button
                type="button"
                onClick={() => {
                  setShowCategoryModal(false);
                  setIsEditingCategory(false);
                  setEditingCategoryId(null);
                  setCategoryImage(null);
                  setFormError("");
                }}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCategorySubmit}>
              <label>Category Name</label>
              <input
                type="text"
                value={categoryForm.name}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    name: e.target.value,
                  })
                }
                placeholder="Enter category name"
              />

              <label>Description</label>
              <textarea
                value={categoryForm.description}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    description: e.target.value,
                  })
                }
                placeholder="Enter category description"
              />

              <label>Parent Category</label>
              <select
                value={categoryForm.parent_category}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    parent_category: e.target.value,
                  })
                }
              >
                <option value="">Main Category</option>

                {allCategories
                  .filter((category) => category.id !== editingCategoryId)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>

              <label>Category Image</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  setCategoryImage(e.target.files[0] || null)
                }
              />

              <label className="category-publish-label">
                <input
                  type="checkbox"
                  checked={categoryForm.is_published}
                  onChange={(e) =>
                    setCategoryForm({
                      ...categoryForm,
                      is_published: e.target.checked,
                    })
                  }
                />
                Publish Category
              </label>

              {formError && (
                <p className="category-error">{formError}</p>
              )}

              <div className="category-modal-actions">
                <button
                  type="button"
                  onClick={() => {
                    setShowCategoryModal(false);
                    setIsEditingCategory(false);
                    setEditingCategoryId(null);
                    setCategoryImage(null);
                    setFormError("");
                  }}
                >
                  Cancel
                </button>

                <button type="submit" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : isEditingCategory
                      ? "Update Category"
                      : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COLLECTION MODAL */}
      {showCollectionModal && (
        <div className="category-modal-overlay">
          <div className="category-modal">
            <div className="category-modal-header">
              <h2>
                {isEditingCollection ? "Edit Collection" : "Add New Collection"}
              </h2>

              <button
                type="button"
                onClick={() => {
                  setShowCollectionModal(false);
                  setIsEditingCollection(false);
                  setEditingCollectionId(null);
                  setCollectionImage(null);
                  setFormError("");
                }}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCollectionSubmit}>
              <label>Collection Name</label>
              <input
                type="text"
                value={collectionForm.name}
                onChange={(e) =>
                  setCollectionForm({
                    ...collectionForm,
                    name: e.target.value,
                  })
                }
                placeholder="Enter collection name"
              />

              <label>Description</label>
              <textarea
                value={collectionForm.description}
                onChange={(e) =>
                  setCollectionForm({
                    ...collectionForm,
                    description: e.target.value,
                  })
                }
                placeholder="Enter collection description"
              />

              <label>Collection Image</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  setCollectionImage(e.target.files[0] || null)
                }
              />

              <label className="category-publish-label">
                <input
                  type="checkbox"
                  checked={collectionForm.is_published}
                  onChange={(e) =>
                    setCollectionForm({
                      ...collectionForm,
                      is_published: e.target.checked,
                    })
                  }
                />
                Publish Collection
              </label>

              {formError && (
                <p className="category-error">{formError}</p>
              )}

              <div className="category-modal-actions">
                <button
                  type="button"
                  onClick={() => {
                    setShowCollectionModal(false);
                    setIsEditingCollection(false);
                    setEditingCollectionId(null);
                    setCollectionImage(null);
                    setFormError("");
                  }}
                >
                  Cancel
                </button>

                <button type="submit" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : isEditingCollection
                      ? "Update Collection"
                      : "Save Collection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CATEGORY MODAL */}
      {showDeleteCategoryModal && (
        <div className="category-modal-overlay">
          <div className="category-modal">
            <div className="category-modal-header">
              <h2>Delete Category</h2>

              <button
                type="button"
                onClick={() => {
                  setShowDeleteCategoryModal(false);
                  setDeletingCategoryId(null);
                }}
              >
                ×
              </button>
            </div>

            <p>
              Are you sure you want to delete this category?
              This action cannot be undone.
            </p>

            <div className="category-modal-actions">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteCategoryModal(false);
                  setDeletingCategoryId(null);
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmDeleteCategory}
                disabled={saving}
              >
                {saving ? "Deleting..." : "Delete Category"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE COLLECTION MODAL */}
      {showDeleteCollectionModal && (
        <div className="category-modal-overlay">
          <div className="category-modal">
            <div className="category-modal-header">
              <h2>Delete Collection</h2>

              <button
                type="button"
                onClick={() => {
                  setShowDeleteCollectionModal(false);
                  setDeletingCollectionId(null);
                }}
              >
                ×
              </button>
            </div>

            <p>
              Are you sure you want to delete this collection?
              This action cannot be undone.
            </p>

            <div className="category-modal-actions">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteCollectionModal(false);
                  setDeletingCollectionId(null);
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmDeleteCollection}
                disabled={saving}
              >
                {saving ? "Deleting..." : "Delete Collection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Categories;
