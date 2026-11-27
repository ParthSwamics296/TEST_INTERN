"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { Search, ChevronDown, X, Check, CalendarClock, CreditCard } from "lucide-react";

export type SearchablePeriodicBillItem = {
  id: string;
  billNumber: number;
  name: string;
  categoryKey: string;
  monthlyAmount: number;
  billingDay: number;
  vendorPayee?: string | null;
  location?: string | null;
  status: string;
};

function formatCurrency(val: number | null | undefined): string {
  const num = Number(val || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

interface SearchablePeriodicBillDropdownProps {
  bills: SearchablePeriodicBillItem[];
  value?: string | null;
  onChange: (billId: string, bill?: SearchablePeriodicBillItem | null) => void;
  placeholder?: string;
  required?: boolean;
  allowClear?: boolean;
  disabled?: boolean;
  categoryFilter?: string;
  className?: string;
  id?: string;
}

export function SearchablePeriodicBillDropdown({
  bills,
  value,
  onChange,
  placeholder = "-- Choose Periodic Bill --",
  required = false,
  allowClear = true,
  disabled = false,
  categoryFilter,
  className = "",
  id,
}: SearchablePeriodicBillDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Auto focus search input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery("");
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const selectedBill = useMemo(() => {
    if (!value) return null;
    return bills.find((b) => b.id === value) || null;
  }, [bills, value]);

  // Filter bills based on search query and categoryFilter
  const filteredBills = useMemo(() => {
    let result = bills;
    if (categoryFilter && categoryFilter !== "ALL") {
      result = result.filter(
        (b) => b.categoryKey.toLowerCase() === categoryFilter.toLowerCase()
      );
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return result;

    return result.filter((b) => {
      const matchName = b.name.toLowerCase().includes(q);
      const matchNumber = String(b.billNumber).includes(q);
      const matchPayee = b.vendorPayee?.toLowerCase().includes(q) ?? false;
      const matchLoc = b.location?.toLowerCase().includes(q) ?? false;
      const matchCat = b.categoryKey.toLowerCase().includes(q);
      return matchName || matchNumber || matchPayee || matchLoc || matchCat;
    });
  }, [bills, searchQuery, categoryFilter]);

  function handleSelect(bill: SearchablePeriodicBillItem) {
    onChange(bill.id, bill);
    setIsOpen(false);
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation();
    onChange("", null);
  }

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {/* Hidden input for HTML form validation */}
      {required && (
        <input
          type="text"
          value={value || ""}
          required
          tabIndex={-1}
          className="sr-only"
          onChange={() => {}}
        />
      )}

      {/* Trigger Button */}
      <div
        id={id}
        tabIndex={disabled ? -1 : 0}
        role="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-left text-xs font-medium shadow-2xs transition outline-none ${
          disabled
            ? "cursor-not-allowed bg-slate-50 text-slate-400 border-slate-200"
            : isOpen
            ? "border-blue-600 ring-2 ring-blue-600/20"
            : "border-slate-300 text-slate-800 hover:border-slate-400"
        }`}
      >
        <div className="flex items-center gap-2.5 truncate">
          <CalendarClock
            size={16}
            className={`shrink-0 ${selectedBill ? "text-blue-600" : "text-slate-400"}`}
          />
          {selectedBill ? (
            <div className="flex items-center gap-2 truncate">
              <span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 ring-1 ring-blue-600/20">
                #{selectedBill.billNumber}
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {selectedBill.name}
              </span>
              <span className="text-slate-400 text-[11px] hidden sm:inline truncate">
                ({formatCurrency(selectedBill.monthlyAmount)}/mo · Day {selectedBill.billingDay})
              </span>
            </div>
          ) : (
            <span className="text-slate-400 font-normal">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {allowClear && selectedBill && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
              title="Clear selection"
            >
              <X size={14} />
            </button>
          )}
          <ChevronDown
            size={15}
            className={`text-slate-400 transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </div>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-full min-w-[320px] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl animate-in fade-in zoom-in-95">
          {/* Search Box */}
          <div className="relative mb-2">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by bill #, name, payee..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8.5 pr-8 py-2 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-blue-500 focus:bg-white focus:ring-1 focus:ring-blue-500 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Bill List */}
          <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
            {filteredBills.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-slate-400">
                No periodic bills found matching "{searchQuery}"
              </div>
            ) : (
              filteredBills.map((bill) => {
                const isSelected = bill.id === value;
                const isDiscontinued = bill.status === "DISCONTINUED";

                return (
                  <div
                    key={bill.id}
                    onClick={() => handleSelect(bill)}
                    className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs cursor-pointer transition ${
                      isSelected
                        ? "bg-blue-50/80 text-blue-900 font-semibold"
                        : "hover:bg-slate-50 text-slate-700"
                    } ${isDiscontinued ? "opacity-60" : ""}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-100/70 px-1.5 py-0.2 rounded">
                          #{bill.billNumber}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {bill.name}
                        </span>
                        {isDiscontinued && (
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                            Discontinued
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-medium mt-0.5 flex items-center gap-2">
                        <span>{formatCurrency(bill.monthlyAmount)} / mo</span>
                        <span>·</span>
                        <span>Due Day: {bill.billingDay}th</span>
                        {bill.vendorPayee && (
                          <>
                            <span>·</span>
                            <span className="truncate max-w-[120px]">{bill.vendorPayee}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <Check size={16} className="text-blue-600 shrink-0" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer note */}
          <div className="border-t border-slate-100 mt-2 pt-2 px-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>{filteredBills.length} recurring bill{filteredBills.length === 1 ? "" : "s"}</span>
            <span className="text-[10px]">Expenses link to bill ledger</span>
          </div>
        </div>
      )}
    </div>
  );
}
