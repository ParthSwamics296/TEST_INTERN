"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { Search, ChevronDown, X, Check, UserCheck } from "lucide-react";

export type SearchableEmployeeItem = {
  id: string;
  name: string;
  role: string | null;
  employeeNumber?: number;
  employeeCode?: string;
  phone?: string | null;
  status?: string;
};

export function getEmployeeDisplayCode(emp: {
  employeeCode?: string;
  employeeNumber?: number;
}): string {
  if (emp.employeeCode) return emp.employeeCode;
  if (emp.employeeNumber != null && !isNaN(emp.employeeNumber)) {
    return `RCX${String(emp.employeeNumber).padStart(5, "0")}`;
  }
  return "";
}

interface SearchableEmployeeDropdownProps {
  employees: SearchableEmployeeItem[];
  value?: string | null;
  onChange: (employeeId: string, employee?: SearchableEmployeeItem | null) => void;
  placeholder?: string;
  required?: boolean;
  allowClear?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export function SearchableEmployeeDropdown({
  employees,
  value,
  onChange,
  placeholder = "-- Choose Employee --",
  required = false,
  allowClear = false,
  disabled = false,
  className = "",
  id,
}: SearchableEmployeeDropdownProps) {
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

  const selectedEmployee = useMemo(() => {
    if (!value) return null;
    return employees.find((e) => e.id === value) || null;
  }, [employees, value]);

  // Filter employees based on search query
  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp) => {
      const code = getEmployeeDisplayCode(emp).toLowerCase();
      const numStr = emp.employeeNumber != null ? String(emp.employeeNumber) : "";
      const matchCode = code.includes(q) || numStr.includes(q);
      const matchName = (emp.name || "").toLowerCase().includes(q);
      const matchRole = (emp.role || "").toLowerCase().includes(q);
      const matchPhone = (emp.phone || "").toLowerCase().includes(q);
      return matchCode || matchName || matchRole || matchPhone;
    });
  }, [employees, searchQuery]);

  const handleSelect = (emp: SearchableEmployeeItem | null) => {
    if (emp) {
      onChange(emp.id, emp);
    } else {
      onChange("", null);
    }
    setIsOpen(false);
  };

  return (
    <div className={`relative ${className}`} ref={containerRef} id={id}>
      {/* Hidden input for HTML5 required form validation if needed */}
      {required && (
        <input
          type="text"
          value={value || ""}
          required={required}
          onChange={() => {}}
          tabIndex={-1}
          className="sr-only"
        />
      )}

      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-left text-sm text-slate-900 outline-none transition hover:border-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60 flex items-center justify-between gap-2 shadow-2xs ${
          isOpen ? "border-blue-600 ring-2 ring-blue-100" : ""
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {selectedEmployee ? (
            <>
              {getEmployeeDisplayCode(selectedEmployee) && (
                <span className="shrink-0 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-mono font-bold text-indigo-700 border border-indigo-200/80">
                  {getEmployeeDisplayCode(selectedEmployee)}
                </span>
              )}
              <span className="font-semibold text-slate-900 truncate">
                {selectedEmployee.name}
              </span>
              {selectedEmployee.role && (
                <span className="text-xs text-slate-500 shrink-0 hidden sm:inline">
                  ({selectedEmployee.role})
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-400 select-none">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {allowClear && selectedEmployee && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                handleSelect(null);
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
              title="Clear selection"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          {/* Search Input Bar */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/50">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by ID (e.g. RCX00012 or 12), name, role..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-1 focus:ring-blue-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* List Options */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {allowClear && (
              <button
                type="button"
                onClick={() => handleSelect(null)}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition hover:bg-slate-50 ${
                  !value ? "bg-blue-50/50 font-bold text-blue-700" : "text-slate-500"
                }`}
              >
                <span>{placeholder}</span>
                {!value && <Check className="h-3.5 w-3.5 text-blue-600" />}
              </button>
            )}

            {filteredEmployees.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                {employees.length === 0 ? (
                  <span>No employees available</span>
                ) : (
                  <span>No employees found matching &quot;{searchQuery}&quot;</span>
                )}
              </div>
            ) : (
              filteredEmployees.map((emp) => {
                const isSelected = emp.id === value;
                const code = getEmployeeDisplayCode(emp);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => handleSelect(emp)}
                    className={`w-full px-3 py-2.5 text-left text-xs transition flex items-center justify-between gap-2 hover:bg-blue-50/80 cursor-pointer ${
                      isSelected ? "bg-blue-50/60 font-semibold" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 font-bold text-indigo-700 text-[11px]">
                        {emp.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">{emp.name}</span>
                          {code && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.2 text-[10px] font-mono font-bold text-indigo-700 border border-indigo-200">
                              {code}
                            </span>
                          )}
                          {emp.status && (
                            <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[9px] font-medium text-slate-600">
                              {emp.status}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          <span>{emp.role || "No role specified"}</span>
                          {emp.phone && <span> · {emp.phone}</span>}
                        </div>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-4 w-4 text-blue-600 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
