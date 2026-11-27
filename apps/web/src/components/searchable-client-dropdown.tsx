"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { Search, ChevronDown, X, Check, Building2, UserX } from "lucide-react";
import { sortClientsHighestToLowest } from "@/lib/ui";

export type SearchableClientItem = {
  id: string;
  clientId: string;
  name: string;
  phone?: string | null;
  city?: string | null;
  type?: string | null;
};

interface SearchableClientDropdownProps {
  clients: SearchableClientItem[];
  value?: string | null;
  onChange: (clientId: string, client?: SearchableClientItem | null) => void;
  placeholder?: string;
  allowClear?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export function SearchableClientDropdown({
  clients,
  value,
  onChange,
  placeholder = "-- Choose Existing Client --",
  allowClear = true,
  clearLabel = "-- No Client Linked --",
  disabled = false,
  className = "",
  id,
}: SearchableClientDropdownProps) {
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

  // Focus search input when opened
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

  // Sort clients strictly highest ID to lowest ID
  const sortedClients = useMemo(() => {
    return sortClientsHighestToLowest(clients);
  }, [clients]);

  // Filter clients based on query
  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedClients;
    return sortedClients.filter((c) => {
      const matchId = (c.clientId || "").toLowerCase().includes(q);
      const matchName = (c.name || "").toLowerCase().includes(q);
      const matchCity = (c.city || "").toLowerCase().includes(q);
      const matchPhone = (c.phone || "").toLowerCase().includes(q);
      const matchType = (c.type || "").toLowerCase().includes(q);
      return matchId || matchName || matchCity || matchPhone || matchType;
    });
  }, [sortedClients, searchQuery]);

  const selectedClient = useMemo(() => {
    if (!value) return null;
    return clients.find((c) => c.id === value) || null;
  }, [clients, value]);

  const handleSelect = (client: SearchableClientItem | null) => {
    if (client) {
      onChange(client.id, client);
    } else {
      onChange("", null);
    }
    setIsOpen(false);
  };

  return (
    <div className={`relative ${className}`} ref={containerRef} id={id}>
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
          {selectedClient ? (
            <>
              <span className="shrink-0 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-mono font-bold text-blue-700 border border-blue-200">
                {selectedClient.clientId}
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {selectedClient.name}
              </span>
              {selectedClient.city && (
                <span className="text-xs text-slate-500 shrink-0 hidden sm:inline">
                  · {selectedClient.city}
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-400 select-none">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {allowClear && selectedClient && !disabled && (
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
                placeholder="Search by ID (e.g. 26), name, city, phone..."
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
                <div className="flex items-center gap-2">
                  <UserX className="h-3.5 w-3.5 text-slate-400" />
                  <span>{clearLabel}</span>
                </div>
                {!value && <Check className="h-3.5 w-3.5 text-blue-600" />}
              </button>
            )}

            {filteredClients.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                {clients.length === 0 ? (
                  <span>No clients available</span>
                ) : (
                  <span>No clients found matching &quot;{searchQuery}&quot;</span>
                )}
              </div>
            ) : (
              filteredClients.map((client) => {
                const isSelected = client.id === value;
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => handleSelect(client)}
                    className={`w-full px-3 py-2.5 text-left text-xs transition flex items-center justify-between gap-2 hover:bg-blue-50/80 cursor-pointer ${
                      isSelected ? "bg-blue-50/60 font-semibold" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0 rounded bg-blue-100/70 px-2 py-0.5 text-[11px] font-mono font-bold text-blue-800 border border-blue-200/80">
                        {client.clientId}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {client.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-2">
                          {client.city && <span>{client.city}</span>}
                          {client.phone && <span>· {client.phone}</span>}
                          {client.type && (
                            <span className="text-slate-400">· {client.type}</span>
                          )}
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
