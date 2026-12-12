import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Minus, Plus, RotateCcw, Search } from 'lucide-react';
import { submitWeeklyInventory } from '../lib/api.ts';
import type { Product, WeeklyReport } from '../types.ts';

interface WeeklyEntryViewProps {
  products: Product[];
  categories: string[];
  onSubmitted: (report: WeeklyReport) => Promise<void>;
}

export function WeeklyEntryView({
  products,
  categories,
  onSubmitted,
}: WeeklyEntryViewProps) {
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync draft state whenever product catalog loads or changes
  useEffect(() => {
    setQuantities((prev) => {
      const next: Record<string, string> = {};
      for (const product of products) {
        next[product.id] =
          prev[product.id] !== undefined
            ? prev[product.id]
            : String(product.currentQuantity);
      }
      return next;
    });
  }, [products]);

  const parsedValue = (productId: string, fallback: number): number => {
    const raw = quantities[productId];
    if (raw === undefined || raw.trim() === '') return 0;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return fallback;
    return Math.round(num * 100) / 100;
  };

  const adjustQuantity = (productId: string, delta: number, fallback: number) => {
    const curr = parsedValue(productId, fallback);
    const next = Math.max(0, Math.round((curr + delta) * 100) / 100);
    setQuantities((prev) => ({ ...prev, [productId]: String(next) }));
  };

  const handleSetZeroAll = () => {
    const next: Record<string, string> = {};
    for (const p of products) next[p.id] = '0';
    setQuantities(next);
  };

  const handleResetToCurrent = () => {
    const next: Record<string, string> = {};
    for (const p of products) next[p.id] = String(p.currentQuantity);
    setQuantities(next);
  };

  const visibleCategories = useMemo(() => {
    if (categoryFilter !== 'ALL') return [categoryFilter];
    return categories;
  }, [categories, categoryFilter]);

  const liveStats = useMemo(() => {
    let available = 0;
    let outOfStock = 0;
    let lowStock = 0;
    let changed = 0;

    for (const p of products) {
      const qty = parsedValue(p.id, p.currentQuantity);
      if (qty > 0) available += 1;
      else outOfStock += 1;
      if (qty > 0 && qty <= p.minStock) lowStock += 1;
      if (qty !== p.currentQuantity) changed += 1;
    }

    return { available, outOfStock, lowStock, changed };
  }, [products, quantities]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const payloadItems: Array<{ productId: string; quantity: number }> = [];
    for (const p of products) {
      const raw = (quantities[p.id] ?? '').trim();
      const qty = raw === '' ? 0 : Number(raw);
      if (!Number.isFinite(qty) || qty < 0) {
        setError(`Invalid quantity entered for "${p.name}".`);
        return;
      }
      payloadItems.push({
        productId: p.id,
        quantity: Math.round(qty * 100) / 100,
      });
    }

    setSubmitting(true);
    try {
      const res = await submitWeeklyInventory({
        notes: notes.trim(),
        items: payloadItems,
      });
      setNotes('');
      await onSubmitted(res.report);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit weekly count.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Weekly Stock Take · Previous vs Current Comparison
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0B1F3A]">
            Weekly Inventory Entry
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetToCurrent}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Last Saved</span>
          </button>
          <button
            type="button"
            onClick={handleSetZeroAll}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <span>Clear All to 0</span>
          </button>
        </div>
      </div>

      {/* Live Preview Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <span className="text-xs text-slate-500">Available</span>
          <p className="text-lg font-bold font-mono tabular-nums text-emerald-700">
            {liveStats.available}
          </p>
        </div>
        <div>
          <span className="text-xs text-slate-500">Out of Stock</span>
          <p className="text-lg font-bold font-mono tabular-nums text-red-700">
            {liveStats.outOfStock}
          </p>
        </div>
        <div>
          <span className="text-xs text-slate-500">Low Stock Alerts</span>
          <p className="text-lg font-bold font-mono tabular-nums text-amber-700">
            {liveStats.lowStock}
          </p>
        </div>
        <div>
          <span className="text-xs text-slate-500">Items Modified</span>
          <p className="text-lg font-bold font-mono tabular-nums text-[#0B1F3A]">
            {liveStats.changed}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-800"
        >
          {error}
        </div>
      )}

      {/* Search & Category Jump */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Quick find item while counting..."
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1F3A]"
          />
        </div>
        <div className="md:col-span-6">
          <select
            aria-label="Jump to category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1F3A]"
          >
            <option value="ALL">All Categories ({products.length} items)</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Groups */}
      <div className="space-y-6">
        {visibleCategories.map((cat) => {
          const q = search.trim().toLowerCase();
          const items = products.filter(
            (p) => p.category === cat && (!q || p.name.toLowerCase().includes(q)),
          );
          if (items.length === 0) return null;

          return (
            <section
              key={cat}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-semibold text-[#0B1F3A]">
                  {cat}
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {items.length} items
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {items.map((product) => {
                  const rawStr = quantities[product.id] ?? String(product.currentQuantity);
                  const currentVal = parsedValue(product.id, product.currentQuantity);
                  const prevVal = product.currentQuantity;
                  const delta = Math.round((currentVal - prevVal) * 100) / 100;
                  const isZero = currentVal === 0;
                  const isLow = currentVal > 0 && currentVal <= product.minStock;

                  return (
                    <div
                      key={product.id}
                      className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      {/* Item Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span className="text-sm font-semibold text-slate-900">
                            {product.name}
                          </span>
                          <span className="text-xs text-slate-500 font-mono">
                            {product.unit} · Min {product.minStock}
                          </span>
                          {isZero && (
                            <span className="text-xs font-semibold text-red-700">
                              · Out of Stock
                            </span>
                          )}
                          {isLow && (
                            <span className="text-xs font-semibold text-amber-700">
                              · Low Stock Warning
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Previous Qty + Current Qty Stepper + Net Change */}
                      <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5">
                        {/* Previous Quantity */}
                        <div className="text-left sm:text-right min-w-[76px]">
                          <span className="block text-[11px] text-slate-500">
                            Previous
                          </span>
                          <span className="text-sm font-mono tabular-nums text-slate-700 font-medium">
                            {prevVal} {product.unit}
                          </span>
                        </div>

                        {/* Stepper + Input for Current Quantity */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustQuantity(product.id, -1, prevVal)}
                            aria-label={`Decrease ${product.name}`}
                            className="w-11 h-11 flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>

                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
                            aria-label={`Current quantity for ${product.name}`}
                            value={rawStr}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              setQuantities((prev) => ({
                                ...prev,
                                [product.id]: e.target.value,
                              }))
                            }
                            className="w-20 sm:w-24 h-11 px-2 text-center text-base font-bold font-mono tabular-nums text-[#0B1F3A] bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
                          />

                          <button
                            type="button"
                            onClick={() => adjustQuantity(product.id, 1, prevVal)}
                            aria-label={`Increase ${product.name}`}
                            className="w-11 h-11 flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Change Delta */}
                        <div className="text-right min-w-[54px]">
                          <span className="block text-[11px] text-slate-500">
                            Change
                          </span>
                          <span
                            className={`text-sm font-mono tabular-nums font-semibold ${
                              delta > 0
                                ? 'text-emerald-700'
                                : delta < 0
                                  ? 'text-red-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : '0'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Notes & Final Submit Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <label
            htmlFor="weekly-notes"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Weekly Count Notes (Optional)
          </label>
          <textarea
            id="weekly-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Received 10 cartons of Auto Cut Tissue on Thursday delivery..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <p className="text-xs text-slate-500">
            Submitting creates a permanent, timestamped weekly inventory record and generates the automatic report.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Saving Weekly Count...' : 'Submit Weekly Inventory'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
