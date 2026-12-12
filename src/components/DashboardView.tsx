import { useState } from 'react';
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, ClipboardCheck, Package, XCircle } from 'lucide-react';
import { HOTEL_LOGO_URL, HOTEL_NAME } from '../lib/branding.ts';
import { formatDateTime } from '../lib/reportUtils.ts';
import type { Product, WeeklyReport } from '../types.ts';
import type { AppTab } from './LayoutShell.tsx';

interface DashboardViewProps {
  products: Product[];
  categories: string[];
  reports: WeeklyReport[];
  onNavigate: (tab: AppTab) => void;
  onOpenLatestReport: () => void;
}

export function DashboardView({
  products,
  categories,
  reports,
  onNavigate,
  onOpenLatestReport,
}: DashboardViewProps) {
  const [logoError, setLogoError] = useState(false);
  const totalItems = products.length;
  const availableItems = products.filter((p) => p.currentQuantity > 0).length;
  const zeroStockItems = products.filter((p) => p.currentQuantity === 0).length;
  const lowStockItems = products.filter(
    (p) => p.currentQuantity > 0 && p.currentQuantity <= p.minStock,
  ).length;
  const latestReport = reports[0] ?? null;

  const attentionItems = products
    .filter((p) => p.currentQuantity === 0 || p.currentQuantity <= p.minStock)
    .sort((a, b) => {
      if (a.currentQuantity === 0 && b.currentQuantity > 0) return -1;
      if (a.currentQuantity > 0 && b.currentQuantity === 0) return 1;
      return a.name.localeCompare(b.name);
    });

  const categoryRows = categories.map((cat) => {
    const items = products.filter((p) => p.category === cat);
    const available = items.filter((p) => p.currentQuantity > 0).length;
    const low = items.filter(
      (p) => p.currentQuantity > 0 && p.currentQuantity <= p.minStock,
    ).length;
    const zero = items.filter((p) => p.currentQuantity === 0).length;
    return {
      category: cat,
      total: items.length,
      available,
      low,
      zero,
    };
  });

  return (
    <div className="space-y-8">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-4">
          {!logoError && (
            <div className="hidden sm:flex w-14 h-14 rounded-xl bg-white border border-slate-200 p-1.5 items-center justify-center shrink-0 overflow-hidden">
              <img
                src={HOTEL_LOGO_URL}
                alt={`${HOTEL_NAME} logo`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain"
              />
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-slate-500">
              {HOTEL_NAME} · Store Overview
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F3A] text-balance">
              Housekeeping Store Management
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {latestReport && (
            <button
              type="button"
              onClick={onOpenLatestReport}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Latest Report</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('weekly-entry')}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Start Weekly Count</span>
          </button>
        </div>
      </div>

      {/* 5-Metric KPI Strip */}
      <section aria-label="Inventory metrics" className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Items</span>
            <Package className="w-4 h-4 text-[#0B1F3A]" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums font-mono">
            {totalItems}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {categories.length} active categories
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Available Items</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums font-mono">
            {availableItems}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Quantity above zero
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Zero-Stock Items</span>
            <XCircle className="w-4 h-4 text-red-700" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-red-700 tabular-nums font-mono">
            {zeroStockItems}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Out of stock
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Low-Stock Items</span>
            <AlertTriangle className="w-4 h-4 text-amber-700" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-amber-700 tabular-nums font-mono">
            {lowStockItems}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            At or below minimum
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Latest Inventory Date</span>
            <CalendarClock className="w-4 h-4 text-[#0B1F3A]" />
          </div>
          <p className="mt-3 text-sm sm:text-base font-semibold text-slate-900 tabular-nums leading-snug">
            {latestReport ? formatDateTime(latestReport.submittedAt) : 'Not counted yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {latestReport
              ? `Week #${latestReport.weekNumber} · ${reports.length} saved`
              : 'Submit first weekly count'}
          </p>
        </div>
      </section>

      {/* Main Content Split: Category Breakdown + Attention List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Stock by Category
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('master-list')}
              className="text-xs font-medium text-[#0B1F3A] hover:underline cursor-pointer"
            >
              Manage Catalog
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {categoryRows.map((row) => {
              const pct = row.total > 0 ? Math.round((row.available / row.total) * 100) : 0;
              return (
                <div key={row.category} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {row.category}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                      {row.available}/{row.total} in stock
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0B1F3A] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                    <span>{pct}% available</span>
                    <span aria-hidden="true">·</span>
                    <span className={row.low > 0 ? 'text-amber-700 font-medium' : ''}>
                      {row.low} low
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={row.zero > 0 ? 'text-red-700 font-medium' : ''}>
                      {row.zero} zero
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Replenishment & Low-Stock Warnings */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F3A]">
                Replenishment Alerts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Items currently out of stock or at/below minimum threshold
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
              {attentionItems.length} items
            </span>
          </div>

          {attentionItems.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900">
                All registered stock levels are above minimum thresholds.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Continue weekly counts to track consumption changes.
              </p>
            </div>
          ) : (
            <div className="max-h-[440px] overflow-y-auto divide-y divide-slate-100">
              {attentionItems.map((item) => {
                const isZero = item.currentQuantity === 0;
                return (
                  <div
                    key={item.id}
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {item.category} · Min {item.minStock} {item.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 text-right">
                      <div>
                        <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                          {item.currentQuantity} {item.unit}
                        </p>
                        <p
                          className={`text-xs font-medium ${
                            isZero ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {isZero ? 'Out of Stock' : 'Low Stock'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
