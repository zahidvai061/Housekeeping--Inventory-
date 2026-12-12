import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileDown,
  FileText,
  History,
  Printer,
} from 'lucide-react';
import { downloadAuthenticatedFile } from '../lib/api.ts';
import { HOTEL_LOGO_URL, HOTEL_NAME } from '../lib/branding.ts';
import {
  copyTextToClipboard,
  downloadReportPdf,
  formatDateTime,
  generateWhatsAppReportText,
  partitionReportItems,
} from '../lib/reportUtils.ts';
import type { WeeklyReport } from '../types.ts';

interface ReportsViewProps {
  reports: WeeklyReport[];
  selectedReportId: string | null;
  onSelectReport: (id: string) => void;
  onStartNewCount: () => void;
}

type ReportSubView = 'report' | 'history' | 'compare';
type CompareFilter = 'all' | 'changed' | 'increased' | 'decreased' | 'newly-zero';

export function ReportsView({
  reports,
  selectedReportId,
  onSelectReport,
  onStartNewCount,
}: ReportsViewProps) {
  const [subView, setSubView] = useState<ReportSubView>('report');
  const [copied, setCopied] = useState(false);
  const [showPlainText, setShowPlainText] = useState(false);
  const [compareBaselineId, setCompareBaselineId] = useState<string>('');
  const [compareFilter, setCompareFilter] = useState<CompareFilter>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState(false);

  const activeReport = useMemo(() => {
    if (reports.length === 0) return null;
    if (selectedReportId) {
      const found = reports.find((r) => r.id === selectedReportId);
      if (found) return found;
    }
    return reports[0];
  }, [reports, selectedReportId]);

  const activeIndex = activeReport
    ? reports.findIndex((r) => r.id === activeReport.id)
    : -1;

  // Previous week defaults to the report immediately older than activeReport
  const defaultPreviousReport =
    activeIndex >= 0 && activeIndex + 1 < reports.length
      ? reports[activeIndex + 1]
      : null;

  const baselineReport = useMemo(() => {
    if (compareBaselineId) {
      const found = reports.find((r) => r.id === compareBaselineId);
      if (found && found.id !== activeReport?.id) return found;
    }
    return defaultPreviousReport;
  }, [compareBaselineId, reports, activeReport, defaultPreviousReport]);

  const handleCopyWhatsApp = async () => {
    if (!activeReport) return;
    const text = generateWhatsAppReportText(activeReport);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      setActionError('Clipboard permission was blocked. Use Plain Text Preview to copy manually.');
    }
  };

  const handleDownloadCsv = async () => {
    if (!activeReport) return;
    setActionError(null);
    try {
      await downloadAuthenticatedFile(
        `/api/export/reports/${encodeURIComponent(activeReport.id)}.csv`,
        `housekeeping-week-${activeReport.weekNumber}.csv`,
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to download CSV.');
    }
  };

  if (reports.length === 0 || !activeReport) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center max-w-2xl mx-auto">
        <FileText className="w-10 h-10 text-[#0B1F3A] mx-auto mb-3" />
        <h1 className="text-xl font-bold text-[#0B1F3A]">
          No Weekly Inventory Reports Yet
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
          Submit your first weekly stock count to automatically generate formatted
          Available Stock and Out of Stock reports for WhatsApp, PDF, and printing.
        </p>
        <button
          type="button"
          onClick={onStartNewCount}
          className="mt-6 inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] rounded-lg cursor-pointer"
        >
          Start First Weekly Count
        </button>
      </div>
    );
  }

  const { available, outOfStock } = partitionReportItems(activeReport.items);
  const whatsAppText = generateWhatsAppReportText(activeReport);

  // Build comparison rows between activeReport and baselineReport (or embedded previousQuantity)
  const comparisonRows = useMemo(() => {
    const baselineMap = new Map(
      (baselineReport?.items ?? []).map((item) => [item.productId, item.currentQuantity]),
    );
    const rows = activeReport.items.map((item) => {
      const prevQty = baselineReport
        ? baselineMap.get(item.productId) ?? item.previousQuantity
        : item.previousQuantity;
      const diff = Math.round((item.currentQuantity - prevQty) * 100) / 100;
      return {
        ...item,
        comparePrev: prevQty,
        compareDiff: diff,
      };
    });

    return rows.filter((row) => {
      if (compareFilter === 'changed') return row.compareDiff !== 0;
      if (compareFilter === 'increased') return row.compareDiff > 0;
      if (compareFilter === 'decreased') return row.compareDiff < 0;
      if (compareFilter === 'newly-zero') {
        return row.currentQuantity === 0 && row.comparePrev > 0;
      }
      return true;
    });
  }, [activeReport, baselineReport, compareFilter]);

  return (
    <div className="space-y-6">
      {/* Top Bar & View Switcher */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Immutable Weekly Records · {reports.length} Total Weeks Saved
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0B1F3A]">
            Weekly Inventory Reports
          </h1>
        </div>

        {/* Sub-view Tabs (View Report, View Weekly History, Compare Previous Week) */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setSubView('report')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors ${
              subView === 'report'
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Current Report</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('history')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors ${
              subView === 'history'
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>View Weekly History ({reports.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('compare')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors ${
              subView === 'compare'
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Compare Previous Week</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="no-print px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-800">
          {actionError}
        </div>
      )}

      {/* SUBVIEW 1: GENERATED REPORT & ACTIONS */}
      {subView === 'report' && (
        <div className="space-y-5">
          {/* Action Toolbar */}
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label
                htmlFor="report-week-select"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Viewing Week:
              </label>
              <select
                id="report-week-select"
                value={activeReport.id}
                onChange={(e) => onSelectReport(e.target.value)}
                className="min-h-[42px] px-3 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
              >
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    Week #{r.weekNumber} — {formatDateTime(r.submittedAt)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied for WhatsApp' : 'Copy WhatsApp Report'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void downloadReportPdf(activeReport);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>Download PDF</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Report</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPlainText((v) => !v)}
                className="inline-flex items-center min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-[#0B1F3A] underline cursor-pointer"
              >
                {showPlainText ? 'Formatted View' : 'WhatsApp Text Preview'}
              </button>
            </div>
          </div>

          {showPlainText ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <h2 className="text-sm font-semibold text-[#0B1F3A]">
                  WhatsApp Plain-Text Format
                </h2>
                <button
                  type="button"
                  onClick={handleCopyWhatsApp}
                  className="text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
                >
                  {copied ? 'Copied' : 'Copy Text'}
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-mono text-xs sm:text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto leading-relaxed">
                {whatsAppText}
              </pre>
            </div>
          ) : (
            /* Printable Hotel Report Document */
            <article className="print-sheet bg-white border border-slate-200 rounded-xl overflow-hidden max-w-4xl mx-auto">
              {/* Executive Report Header */}
              <div className="bg-[#0B1F3A] text-white px-6 py-6 sm:px-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {!logoError && (
                      <div className="w-14 h-14 rounded-lg bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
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
                      <p className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
                        {HOTEL_NAME}
                      </p>
                      <h2 className="text-lg sm:text-xl font-bold tracking-wide mt-0.5">
                        HOUSEKEEPING STORE
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
                        WEEKLY INVENTORY REPORT
                      </p>
                    </div>
                  </div>
                  <div className="sm:text-right text-xs sm:text-sm text-slate-200 space-y-0.5">
                    <p className="font-semibold text-white">
                      Date: {formatDateTime(activeReport.submittedAt)}
                    </p>
                    <p>
                      Week #{activeReport.weekNumber} · Submitted by {activeReport.submittedBy}
                    </p>
                  </div>
                </div>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50 text-center">
                <div className="py-3 px-4">
                  <span className="text-[11px] font-medium text-slate-500">Total Items</span>
                  <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {activeReport.summary.totalItems}
                  </p>
                </div>
                <div className="py-3 px-4">
                  <span className="text-[11px] font-medium text-slate-500">Available Stock</span>
                  <p className="text-base font-bold font-mono tabular-nums text-emerald-700">
                    {available.length}
                  </p>
                </div>
                <div className="py-3 px-4">
                  <span className="text-[11px] font-medium text-slate-500">Out of Stock</span>
                  <p className="text-base font-bold font-mono tabular-nums text-red-700">
                    {outOfStock.length}
                  </p>
                </div>
                <div className="py-3 px-4">
                  <span className="text-[11px] font-medium text-slate-500">Low Stock</span>
                  <p className="text-base font-bold font-mono tabular-nums text-amber-700">
                    {activeReport.summary.lowStockItems}
                  </p>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-8">
                {/* Section 1: AVAILABLE STOCK */}
                <section>
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
                    <h3 className="text-sm font-bold tracking-wide text-[#0B1F3A]">
                      AVAILABLE STOCK
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {available.length} items
                    </span>
                  </div>

                  {available.length === 0 ? (
                    <p className="py-4 text-sm text-slate-500 italic">None</p>
                  ) : (
                    <ol className="divide-y divide-slate-100">
                      {available.map((item, idx) => {
                        const isLow = item.currentQuantity <= item.minStock;
                        return (
                          <li
                            key={item.productId}
                            className="py-2.5 flex items-center justify-between gap-4 text-sm"
                          >
                            <div className="min-w-0 flex items-baseline gap-2.5">
                              <span className="font-mono tabular-nums text-xs text-slate-400 w-6 shrink-0">
                                {idx + 1}.
                              </span>
                              <span className="font-medium text-slate-900">
                                {item.name}
                              </span>
                              {isLow && (
                                <span className="text-xs font-medium text-amber-700">
                                  · Low Stock (Min {item.minStock})
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-4 shrink-0 text-right">
                              <span className="font-mono tabular-nums font-semibold text-slate-900">
                                {item.currentQuantity} {item.unit}
                              </span>
                              <span
                                className={`font-mono tabular-nums text-xs w-12 ${
                                  item.delta > 0
                                    ? 'text-emerald-700'
                                    : item.delta < 0
                                      ? 'text-red-700'
                                      : 'text-slate-400'
                                }`}
                              >
                                {item.delta > 0
                                  ? `+${item.delta}`
                                  : item.delta < 0
                                    ? `${item.delta}`
                                    : '0'}
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>

                {/* Section 2: OUT OF STOCK */}
                <section>
                  <div className="flex items-center justify-between pb-2.5 border-b border-red-200">
                    <h3 className="text-sm font-bold tracking-wide text-red-700">
                      OUT OF STOCK
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-red-700">
                      {outOfStock.length} items
                    </span>
                  </div>

                  {outOfStock.length === 0 ? (
                    <p className="py-4 text-sm text-slate-500 italic">None</p>
                  ) : (
                    <ol className="divide-y divide-slate-100">
                      {outOfStock.map((item, idx) => (
                        <li
                          key={item.productId}
                          className="py-2.5 flex items-center justify-between gap-4 text-sm"
                        >
                          <div className="min-w-0 flex items-baseline gap-2.5">
                            <span className="font-mono tabular-nums text-xs text-slate-400 w-6 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="font-medium text-slate-900">
                              {item.name}
                            </span>
                            <span className="text-xs text-slate-400 hidden sm:inline">
                              · {item.category}
                            </span>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 text-right">
                            <span className="font-mono tabular-nums font-semibold text-red-700">
                              0 {item.unit}
                            </span>
                            <span className="font-mono tabular-nums text-xs text-slate-400 w-12">
                              {item.delta < 0 ? `${item.delta}` : '0'}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                {activeReport.notes && (
                  <div className="pt-4 border-t border-slate-200">
                    <p className="text-xs font-semibold text-slate-700">
                      Storekeeper Notes
                    </p>
                    <p className="mt-1 text-sm text-slate-600">{activeReport.notes}</p>
                  </div>
                )}
              </div>
            </article>
          )}
        </div>
      )}

      {/* SUBVIEW 2: IMMUTABLE WEEKLY HISTORY */}
      {subView === 'history' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F3A]">
                Weekly Inventory History
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Permanent historical audit log · Records are preserved and cannot be deleted
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {reports.length} records
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {reports.map((rep) => {
              const isSelected = rep.id === activeReport.id;
              return (
                <div
                  key={rep.id}
                  className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <CalendarClock className="w-4 h-4 text-[#0B1F3A]" />
                      <span className="text-sm font-bold text-[#0B1F3A]">
                        Week #{rep.weekNumber}
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {formatDateTime(rep.submittedAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Prepared by {rep.submittedBy} · Available: {rep.summary.availableItems} · Out of Stock: {rep.summary.outOfStockItems} · Low Stock: {rep.summary.lowStockItems}
                    </p>
                    {rep.notes && (
                      <p className="text-xs text-slate-500 italic">“{rep.notes}”</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectReport(rep.id);
                        setSubView('report');
                      }}
                      className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] rounded-lg cursor-pointer"
                    >
                      Open Report
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectReport(rep.id);
                        setSubView('compare');
                      }}
                      className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-[#0B1F3A] border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      Compare
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SUBVIEW 3: COMPARE PREVIOUS WEEK */}
      {subView === 'compare' && (
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Target Week
                </label>
                <select
                  value={activeReport.id}
                  onChange={(e) => onSelectReport(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      Week #{r.weekNumber} ({formatDateTime(r.submittedAt)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Compare Against Baseline
                </label>
                {reports.length > 1 ? (
                  <select
                    value={baselineReport?.id ?? ''}
                    onChange={(e) => setCompareBaselineId(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {reports
                      .filter((r) => r.id !== activeReport.id)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          Week #{r.weekNumber} ({formatDateTime(r.submittedAt)})
                        </option>
                      ))}
                  </select>
                ) : (
                  <div className="min-h-[42px] px-3 py-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg flex items-center">
                    Comparing against pre-count baseline quantities
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'changed', label: 'Changed' },
                  { id: 'increased', label: 'Increased' },
                  { id: 'decreased', label: 'Decreased' },
                  { id: 'newly-zero', label: 'Newly Zero' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCompareFilter(tab.id)}
                  className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    compareFilter === tab.id
                      ? 'bg-white text-[#0B1F3A] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Item</th>
                    <th className="py-3 px-4 hidden sm:table-cell">Category</th>
                    <th className="py-3 px-4 text-right">Previous</th>
                    <th className="py-3 px-4 text-right">Current</th>
                    <th className="py-3 px-4 text-right">Net Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {comparisonRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                        No items match this comparison filter.
                      </td>
                    </tr>
                  ) : (
                    comparisonRows.map((row) => (
                      <tr key={row.productId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {row.name}
                          <span className="block sm:hidden text-xs text-slate-500 font-normal">
                            {row.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 hidden sm:table-cell">
                          {row.category}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {row.comparePrev} {row.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {row.currentQuantity} {row.unit}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                            row.compareDiff > 0
                              ? 'text-emerald-700'
                              : row.compareDiff < 0
                                ? 'text-red-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {row.compareDiff > 0
                            ? `+${row.compareDiff}`
                            : row.compareDiff < 0
                              ? `${row.compareDiff}`
                              : '0'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
