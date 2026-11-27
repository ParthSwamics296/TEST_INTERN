"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { Search, ChevronDown, X, Check, FolderKanban } from "lucide-react";

export type SearchableProjectItem = {
  id: string;
  name: string;
  projectId?: string | null;
  projectCode?: string | null;
  status?: string | null;
};

interface SearchableProjectDropdownProps {
  projects: SearchableProjectItem[];
  value?: string | null;
  onChange: (projectId: string, project?: SearchableProjectItem | null) => void;
  placeholder?: string;
  allowClear?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export function SearchableProjectDropdown({
  projects,
  value,
  onChange,
  placeholder = "-- Select Project / Site Allocation --",
  allowClear = true,
  clearLabel = "No Project (General Site / HQ)",
  disabled = false,
  className = "",
  id,
}: SearchableProjectDropdownProps) {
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

  const selectedProject = useMemo(() => {
    if (!value) return null;
    return projects.find((p) => p.id === value) || null;
  }, [projects, value]);

  // Filter projects based on search query
  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((proj) => {
      const name = proj.name?.toLowerCase() || "";
      const code = (proj.projectId || proj.projectCode || "").toLowerCase();
      return name.includes(q) || code.includes(q);
    });
  }, [projects, searchQuery]);

  const handleSelect = (project: SearchableProjectItem) => {
    onChange(project.id, project);
    setIsOpen(false);
  };

  const handleClear = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onChange("", null);
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full text-xs ${className}`}
      id={id}
    >
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition text-left ${
          disabled
            ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
            : isOpen
            ? "bg-white border-blue-500 ring-2 ring-blue-500/10 shadow-xs"
            : "bg-white border-slate-200 hover:border-slate-300 shadow-xs"
        }`}
      >
        <div className="flex items-center gap-2 overflow-hidden">
          <FolderKanban
            size={14}
            className={
              selectedProject ? "text-blue-600 shrink-0" : "text-slate-400 shrink-0"
            }
          />
          {selectedProject ? (
            <div className="truncate font-medium text-slate-800">
              {(selectedProject.projectId || selectedProject.projectCode) && (
                <span className="font-semibold text-blue-700 mr-1.5">
                  {selectedProject.projectId || selectedProject.projectCode} ·
                </span>
              )}
              <span>{selectedProject.name}</span>
            </div>
          ) : (
            <span className="text-slate-400 font-normal truncate">
              {allowClear && clearLabel ? clearLabel : placeholder}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 text-slate-400">
          {allowClear && selectedProject && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              onKeyDown={(e) => e.key === "Enter" && handleClear()}
              className="p-0.5 hover:text-slate-600 hover:bg-slate-100 rounded transition cursor-pointer"
              title="Clear selection"
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown
            size={14}
            className={`transition-transform duration-200 ${
              isOpen ? "rotate-180 text-blue-600" : ""
            }`}
          />
        </div>
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          {/* Search Header */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/50">
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search project name or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 placeholder:text-slate-400 text-slate-700"
              />
            </div>
          </div>

          {/* Project List */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-50 p-1">
            {allowClear && (
              <button
                type="button"
                onClick={() => handleClear()}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition ${
                  !value
                    ? "bg-blue-50/70 text-blue-800 font-semibold"
                    : "hover:bg-slate-50 text-slate-500"
                }`}
              >
                <span className="italic">{clearLabel}</span>
                {!value && <Check size={13} className="text-blue-600" />}
              </button>
            )}

            {filteredProjects.length === 0 ? (
              <div className="p-4 text-center text-slate-400 italic text-[11px]">
                No projects found matching &ldquo;{searchQuery}&rdquo;
              </div>
            ) : (
              filteredProjects.map((proj) => {
                const isSelected = proj.id === value;
                const code = proj.projectId || proj.projectCode;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => handleSelect(proj)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition ${
                      isSelected
                        ? "bg-blue-50 text-blue-900 font-medium"
                        : "hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {code && (
                          <span className="font-semibold text-blue-700 bg-blue-100/60 px-1.5 py-0.5 rounded text-[10px]">
                            {code}
                          </span>
                        )}
                        <span className="font-medium text-slate-800">
                          {proj.name}
                        </span>
                      </div>
                    </div>
                    {isSelected && (
                      <Check size={14} className="text-blue-600 shrink-0 ml-1" />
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
