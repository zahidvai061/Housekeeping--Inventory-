import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { STANDARD_UNITS } from '../data/initialInventory.ts';
import { createProduct, deleteProduct, updateProduct } from '../lib/api.ts';
import type { Product } from '../types.ts';

interface MasterInventoryViewProps {
  products: Product[];
  categories: string[];
  onRefresh: () => Promise<void>;
}

interface ProductFormState {
  name: string;
  category: string;
  customCategory: string;
  unit: string;
  customUnit: string;
  minStock: string;
  currentQuantity: string;
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  category: 'Cleaning Chemicals',
  customCategory: '',
  unit: 'PCS',
  customUnit: '',
  minStock: '5',
  currentQuantity: '0',
};

export function MasterInventoryView({
  products,
  categories,
  onRefresh,
}: MasterInventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'LOW' | 'ZERO'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (statusFilter === 'AVAILABLE' && p.currentQuantity <= 0) return false;
      if (statusFilter === 'ZERO' && p.currentQuantity !== 0) return false;
      if (statusFilter === 'LOW' && !(p.currentQuantity > 0 && p.currentQuantity <= p.minStock)) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, search, categoryFilter, statusFilter]);

  const openAddModal = () => {
    setEditingProduct(null);
    setForm({
      ...EMPTY_FORM,
      category: categories[0] || 'Cleaning Chemicals',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    const isKnownCat = categories.includes(product.category);
    const isKnownUnit = (STANDARD_UNITS as readonly string[]).includes(product.unit);
    setEditingProduct(product);
    setForm({
      name: product.name,
      category: isKnownCat ? product.category : '__CUSTOM__',
      customCategory: isKnownCat ? '' : product.category,
      unit: isKnownUnit ? product.unit : '__CUSTOM__',
      customUnit: isKnownUnit ? '' : product.unit,
      minStock: String(product.minStock),
      currentQuantity: String(product.currentQuantity),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const resolvedCategory =
      form.category === '__CUSTOM__' ? form.customCategory.trim() : form.category.trim();
    const resolvedUnit = (
      form.unit === '__CUSTOM__' ? form.customUnit.trim() : form.unit.trim()
    ).toUpperCase();
    const minStock = Number(form.minStock);
    const currentQuantity = Number(form.currentQuantity);

    if (!form.name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    if (!resolvedCategory) {
      setFormError('Category is required.');
      return;
    }
    if (!resolvedUnit) {
      setFormError('Unit is required.');
      return;
    }
    if (!Number.isFinite(minStock) || minStock < 0) {
      setFormError('Minimum stock must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(currentQuantity) || currentQuantity < 0) {
      setFormError('Current quantity must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, {
          name: form.name.trim(),
          category: resolvedCategory,
          unit: resolvedUnit,
          minStock,
          currentQuantity,
        });
        setActionMessage(`Updated "${form.name.trim()}".`);
      } else {
        await createProduct({
          name: form.name.trim(),
          category: resolvedCategory,
          unit: resolvedUnit,
          minStock,
          currentQuantity,
        });
        setActionMessage(`Added "${form.name.trim()}" to master catalog.`);
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProduct(deleteTarget.id);
      setActionMessage(
        `Removed "${deleteTarget.name}" from active catalog (past weekly reports remain intact).`,
      );
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: unknown) {
      setActionMessage(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Master Catalog · {products.length} Registered Items
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0B1F3A]">
            Master Inventory List
          </h1>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Product</span>
        </button>
      </div>

      {actionMessage && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-900 text-white text-xs font-medium rounded-lg">
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-slate-300 hover:text-white cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or categories..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1F3A]"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1F3A]"
            >
              <option value="ALL">All Categories ({products.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat} ({products.filter((p) => p.category === cat).length})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'AVAILABLE', label: 'In Stock' },
                { id: 'LOW', label: 'Low' },
                { id: 'ZERO', label: 'Zero' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`flex-1 min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-[#0B1F3A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Empty state */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            No products match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('ALL');
              setStatusFilter('ALL');
            }}
            className="mt-3 text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Professional Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Item Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Current Qty</th>
                    <th className="py-3 px-4 text-right">Previous Qty</th>
                    <th className="py-3 px-4 text-right">Min Stock</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProducts.map((item, idx) => {
                    const isZero = item.currentQuantity === 0;
                    const isLow = item.currentQuantity > 0 && item.currentQuantity <= item.minStock;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {item.name}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {item.category}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {item.currentQuantity} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                          {item.previousQuantity} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                          {item.minStock} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                          {isZero ? (
                            <span className="text-red-700">Out of Stock</span>
                          ) : isLow ? (
                            <span className="text-amber-700">Low Stock</span>
                          ) : (
                            <span className="text-emerald-700">In Stock</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`Edit ${item.name}`}
                              className="p-2 text-slate-600 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label={`Delete ${item.name}`}
                              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Touch-Friendly Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredProducts.map((item) => {
              const isZero = item.currentQuantity === 0;
              const isLow = item.currentQuantity > 0 && item.currentQuantity <= item.minStock;
              return (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.category} · Min {item.minStock} {item.unit}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {item.currentQuantity} {item.unit}
                      </p>
                      <p
                        className={`text-xs font-medium ${
                          isZero
                            ? 'text-red-700'
                            : isLow
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {isZero ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      Prev: {item.previousQuantity} {item.unit}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-medium text-[#0B1F3A] border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 id="product-modal-title" className="text-lg font-bold text-[#0B1F3A]">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Glass Cleaner R5"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Custom Category</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Unit
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  >
                    {STANDARD_UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Custom Unit</option>
                  </select>
                </div>
              </div>

              {form.category === '__CUSTOM__' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Category Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.customCategory}
                    onChange={(e) => setForm({ ...form, customCategory: e.target.value })}
                    placeholder="e.g. Spa & Pool Supplies"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
              )}

              {form.unit === '__CUSTOM__' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Custom Unit
                  </label>
                  <input
                    type="text"
                    required
                    value={form.customUnit}
                    onChange={(e) => setForm({ ...form, customUnit: e.target.value })}
                    placeholder="e.g. GALLON, SET, PAIR"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A] uppercase"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Minimum Stock Warning
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Current Stock Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.currentQuantity}
                    onChange={(e) => setForm({ ...form, currentQuantity: e.target.value })}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900">Delete Product?</h2>
            <p className="mt-2 text-sm text-slate-600">
              Remove <strong>{deleteTarget.name}</strong> from the active master inventory
              list? Past weekly inventory reports will remain safely preserved in history.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Product'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
