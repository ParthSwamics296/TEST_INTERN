"use client";

import { useEffect, useMemo, useState } from "react";
import {
  apiRequest,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/lib/ui";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  History,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

export type BudgetaryLead = {
  id: string;
  name: string;
  eventType?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  eventDurationDays?: number | null;
};

type CustomOption = {
  id: string;
  category: string;
  key: string;
  label: string;
  sortOrder: number;
};

export type LineType = "pixel" | "simple";

export interface FormLineItem {
  id: string;
  type: LineType;
  service: string;
  description: string;
  // For pixel lines
  height?: string;
  width?: string;
  pixelPitch?: string;
  // For simple lines (or area for pixel)
  qty?: string;
  qtyUnit: string;
  days: string;
  durationUnit: string;
  rate: string;
  rateUnit: string;
}

export interface BudgetaryRecord {
  id: string;
  leadId: string;
  budgetaryId: string;
  serviceTo: string;
  category: string;
  budgetaryDate: string;
  fileId?: string | null;
  version: number;
  status: string;
  totalAmount: number;
  formData: any;
  calculation: any;
  createdAt: string;
  file?: {
    id: string;
    originalName: string;
    sizeBytes: number;
    createdAt: string;
    deletedAt?: string | null;
  } | null;
}

interface BudgetaryBuilderModalProps {
  open: boolean;
  lead: BudgetaryLead | null;
  initialBudgetary?: BudgetaryRecord | null;
  targetFileId?: string | null;
  onClose: () => void;
  onSuccess?: () => void;
}

function formatINR(val: number): string {
  return (
    "Rs. " +
    val.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function formatNumber(val: number): string {
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getTodayFormatted(): string {
  const d = new Date();
  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

function getDefaultScope(hours = "7:00 PM to 5:00 AM"): string {
  return [
    "1. One-Time Pixel LED Installation & Setup",
    "• Installation, Wiring, Programming & Testing Included",
    "",
    "2. Rent, Program Update, Service and Maintenance",
    "• Daily Monitoring & Technical Maintenance",
  ].join("\n");
}

const DEFAULT_TERMS = [
  "1. This is only an estimate for the project. Final Quotation will be issued afterwards.",
  "2. If you wish to extend the service, as per rate will be charged per day.",
  "3. RCX Light is not responsible for delays or issues caused by extreme weather or external conditions.",
  "4. All materials remain the property of RCX Light; any damage, theft, or loss will be chargeable.",
  "5. This budgetary is valid for 1 week only.",
].join("\n");

export default function BudgetaryBuilderModal({
  open,
  lead,
  initialBudgetary,
  targetFileId,
  onClose,
  onSuccess,
}: BudgetaryBuilderModalProps) {
  // Step state: "form" | "preview"
  const [step, setStep] = useState<"form" | "preview">("form");

  // Form Header Fields
  const [serviceTo, setServiceTo] = useState("");
  const [category, setCategory] = useState("");
  const [budgetaryDate, setBudgetaryDate] = useState<string>(getTodayFormatted());

  // Multi-line items with 2 distinct types: Pixel (H x W x Pitch) and Simple (Qty x Rate)
  const [items, setItems] = useState<FormLineItem[]>([
    {
      id: "item-base",
      type: "pixel",
      service: "Pixel LED Installation with One Day Service",
      description: "",
      height: "40",
      width: "60",
      pixelPitch: "6.5 x 6 inches",
      days: "1",
      rate: "20",
      qtyUnit: "sq. ft.",
      durationUnit: "day",
      rateUnit: "per sq. ft.",
    },
    {
      id: "item-rent",
      type: "simple",
      service: "Rent, Program Update, Service and Maintenance",
      description: "(Daily Running Duration: 7:00 PM to 5:00 AM)",
      qty: "2400",
      qtyUnit: "sq. ft.",
      days: "29",
      rate: "2",
      durationUnit: "days",
      rateUnit: "per sq. ft. per day",
    },
  ]);

  // Adjustments & Options
  const [discountPercent, setDiscountPercent] = useState<string>("0");
  const [transportation, setTransportation] = useState<string>("0");

  // Editable Scope of Work & Terms
  const [scopeOfWork, setScopeOfWork] = useState<string>(getDefaultScope());
  const [termsText, setTermsText] = useState<string>(DEFAULT_TERMS);

  // Enums from customizable custom options
  const [pixelPitchOptions, setPixelPitchOptions] = useState<CustomOption[]>([]);
  const [nextBudgetaryId, setNextBudgetaryId] = useState<string>("RCXBG260060");

  // Previous budgetaries list & template management
  const [previousBudgetaries, setPreviousBudgetaries] = useState<BudgetaryRecord[]>([]);
  const [selectedPreviousId, setSelectedPreviousId] = useState<string>("");
  const [editingBudgetary, setEditingBudgetary] = useState<BudgetaryRecord | null>(null);
  const [saveMode, setSaveMode] = useState<"new" | "replace">("new");
  const [loadedNote, setLoadedNote] = useState<string>("");

  // Status & loading
  const [loadingDefaults, setLoadingDefaults] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string>("");
  const [successInfo, setSuccessInfo] = useState<{ id: string; filename: string } | null>(null);

  // Helper to reset to default blank template
  const resetToDefaultTemplate = () => {
    setEditingBudgetary(null);
    setSaveMode("new");
    setSelectedPreviousId("DEFAULT");
    setLoadedNote("Default blank template loaded");
    setServiceTo(lead?.name || "");
    setCategory(lead?.eventType || "Event Illumination");
    setBudgetaryDate(getTodayFormatted());

    const initialTotalDays =
      lead?.eventDurationDays && lead.eventDurationDays > 0 ? lead.eventDurationDays : 30;
    const rentDays = Math.max(1, initialTotalDays - 1);

    setItems([
      {
        id: "item-base",
        type: "pixel",
        service: "Pixel LED Installation with One Day Service",
        description: "",
        height: "40",
        width: "60",
        pixelPitch: "6.5 x 6 inches",
        days: "1",
        rate: "20",
        qtyUnit: "sq. ft.",
        durationUnit: "day",
        rateUnit: "per sq. ft.",
      },
      {
        id: "item-rent",
        type: "simple",
        service: "Rent, Program Update, Service and Maintenance",
        description: "(Daily Running Duration: 7:00 PM to 5:00 AM)",
        qty: "2400",
        qtyUnit: "sq. ft.",
        days: String(rentDays),
        rate: "2",
        durationUnit: rentDays === 1 ? "day" : "days",
        rateUnit: "per sq. ft. per day",
      },
    ]);
    setDiscountPercent("0");
    setTransportation("0");
    setScopeOfWork(getDefaultScope());
    setTermsText(DEFAULT_TERMS);
  };

  // Helper to apply any budgetary record into the form
  const applyBudgetaryRecord = (rec: BudgetaryRecord, isEditingThisRecord: boolean) => {
    const data = rec.formData || {};
    if (data.serviceTo) setServiceTo(data.serviceTo);
    if (data.category) setCategory(data.category);
    if (data.budgetaryDate) setBudgetaryDate(data.budgetaryDate);
    if (data.discountPercent !== undefined) setDiscountPercent(String(data.discountPercent));
    if (data.transportation !== undefined) setTransportation(String(data.transportation));
    if (data.scopeOfWork) setScopeOfWork(data.scopeOfWork);
    if (data.termsAndConditions) {
      if (Array.isArray(data.termsAndConditions)) {
        setTermsText(data.termsAndConditions.join("\n"));
      } else if (typeof data.termsAndConditions === "string") {
        setTermsText(data.termsAndConditions);
      }
    }

    if (Array.isArray(data.items) && data.items.length > 0) {
      const loadedItems: FormLineItem[] = data.items.map((it: any, idx: number) => {
        const isPixel = it.type === "pixel" || (!it.type && it.service?.toLowerCase().includes("pixel"));
        return {
          id: `loaded-item-${idx}-${Date.now()}`,
          type: isPixel ? "pixel" : "simple",
          service: it.service || "",
          description: it.description || "",
          height: it.height !== undefined ? String(it.height) : "40",
          width: it.width !== undefined ? String(it.width) : "60",
          pixelPitch: it.pixelPitch || "6.5 x 6 inches",
          qty: it.qty !== undefined ? String(it.qty) : (it.area ? String(it.area) : "2400"),
          qtyUnit: it.qtyUnit || "sq. ft.",
          days: it.days !== undefined ? String(it.days) : "1",
          durationUnit: it.durationUnit || (Number(it.days) === 1 ? "day" : "days"),
          rate: it.rate !== undefined ? String(it.rate) : "20",
          rateUnit: it.rateUnit || (Number(it.days) === 1 ? "per sq. ft." : "per sq. ft. per day"),
        };
      });
      setItems(loadedItems);
    }

    if (isEditingThisRecord) {
      setEditingBudgetary(rec);
      setSaveMode("replace");
      setLoadedNote(`Editing ${rec.budgetaryId} (v${rec.version || 1})`);
    } else {
      setLoadedNote(`Loaded from ${rec.budgetaryId} (v${rec.version || 1})`);
    }
  };

  // Dropdown change handler
  const handleSelectPreviousBudgetary = (id: string) => {
    setSelectedPreviousId(id);
    if (!id || id === "DEFAULT") {
      resetToDefaultTemplate();
      return;
    }
    const found = previousBudgetaries.find((b) => b.id === id);
    if (found) {
      // If the selected record is the one we are editing, retain edit mode, else load as template
      const isCurrentEdit = Boolean(editingBudgetary && editingBudgetary.id === found.id);
      applyBudgetaryRecord(found, isCurrentEdit);
    }
  };

  // Initialize and load options when modal opens or lead changes
  useEffect(() => {
    if (!open || !lead) return;

    setStep("form");
    setError("");
    setSuccessInfo(null);
    setServiceTo(lead.name || "");
    setCategory(lead.eventType || "Event Illumination");
    setBudgetaryDate(getTodayFormatted());

    // Fetch next sequential ID, customizable enums, all previous budgetaries, and last budgetary
    setLoadingDefaults(true);
    Promise.all([
      apiRequest<{ nextId: string }>(`/crm/leads/${lead.id}/budgetary/next-id`).catch(() => ({
        nextId: "RCXBG260060",
      })),
      apiRequest<CustomOption[]>("/crm/custom-options?category=BUDGETARY_PIXEL_PITCH").catch(() => []),
      apiRequest<{ items: BudgetaryRecord[] }>(`/crm/leads/${lead.id}/budgetaries`).catch(() => ({ items: [] })),
      apiRequest<{ item: BudgetaryRecord | null }>(`/crm/leads/${lead.id}/budgetary/last`).catch(() => ({ item: null })),
    ])
      .then(([idRes, pitchRes, prevRes, lastRes]) => {
        if (idRes && idRes.nextId) {
          setNextBudgetaryId(idRes.nextId);
        }
        if (pitchRes && pitchRes.length > 0) {
          setPixelPitchOptions(pitchRes);
        } else {
          setPixelPitchOptions([
            { id: "1", category: "BUDGETARY_PIXEL_PITCH", key: "6.5 x 6 inches", label: "6.5 x 6 inches", sortOrder: 1 },
            { id: "2", category: "BUDGETARY_PIXEL_PITCH", key: "7 x 6 inches", label: "7 x 6 inches", sortOrder: 2 },
            { id: "3", category: "BUDGETARY_PIXEL_PITCH", key: "8 x 6 inches", label: "8 x 6 inches", sortOrder: 3 },
            { id: "4", category: "BUDGETARY_PIXEL_PITCH", key: "10 x 8 inches", label: "10 x 8 inches", sortOrder: 4 },
          ]);
        }

        let prevList = prevRes?.items || [];
        const lastItem = lastRes?.item;
        if (lastItem && !prevList.some((b) => b.id === lastItem.id)) {
          prevList = [lastItem, ...prevList];
        }
        setPreviousBudgetaries(prevList);

        // 1. If explicitly opened to edit an existing budgetary record
        if (initialBudgetary) {
          setEditingBudgetary(initialBudgetary);
          setSaveMode("replace");
          setSelectedPreviousId(initialBudgetary.id);
          applyBudgetaryRecord(initialBudgetary, true);
        } else if (lastRes?.item) {
          // 2. Requirement: building new budgetary should automatically fetch last budgetary records
          setEditingBudgetary(null);
          setSaveMode("new");
          setSelectedPreviousId(lastRes.item.id);
          applyBudgetaryRecord(lastRes.item, false);
          // Retain current lead info for fresh budgetary
          if (lead.name) setServiceTo(lead.name);
          if (lead.eventType) setCategory(lead.eventType);
          setBudgetaryDate(getTodayFormatted());
          setLoadedNote(`Auto-filled from ${lastRes.item.budgetaryId} (v${lastRes.item.version || 1})`);
        } else {
          // 3. Fallback to default blank template
          resetToDefaultTemplate();
        }
      })
      .finally(() => {
        setLoadingDefaults(false);
      });
  }, [open, lead, initialBudgetary]);

  // Escape key handler
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !generating) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, generating, onClose]);

  // Update item field helper
  const updateItem = (id: string, patch: Partial<FormLineItem>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const updated = { ...it, ...patch };

        // Auto update units if days changed
        if (patch.days !== undefined) {
          const d = parseInt(patch.days, 10) || 1;
          if (updated.durationUnit === "day" || updated.durationUnit === "days") {
            updated.durationUnit = d === 1 ? "day" : "days";
          }
          if (
            updated.rateUnit === "per sq. ft." ||
            updated.rateUnit === "per sq. ft. per day"
          ) {
            updated.rateUnit = d === 1 ? "per sq. ft." : "per sq. ft. per day";
          }
        }
        return updated;
      }),
    );
  };

  // Add Pixel Line (With Height, Width, Pitch)
  const handleAddPixelLine = () => {
    const defaultPitch = pixelPitchOptions[0]?.label || "6.5 x 6 inches";
    const newItem: FormLineItem = {
      id: `item-${Date.now()}`,
      type: "pixel",
      service: "Pixel LED Installation with One Day Service",
      description: "",
      height: "40",
      width: "60",
      pixelPitch: defaultPitch,
      days: "1",
      rate: "20",
      qtyUnit: "sq. ft.",
      durationUnit: "day",
      rateUnit: "per sq. ft.",
    };
    setItems((prev) => [...prev, newItem]);
  };

  // Add Simple Line (For Rent, Transportation, Maintenance, or General Services)
  const handleAddSimpleLine = () => {
    const firstPixel = items.find((i) => i.type === "pixel");
    const defaultQty = firstPixel
      ? String((parseFloat(firstPixel.height || "0") || 40) * (parseFloat(firstPixel.width || "0") || 60))
      : "2400";

    const newItem: FormLineItem = {
      id: `item-${Date.now()}`,
      type: "simple",
      service: "Rent, Program Update, Service and Maintenance",
      description: "(Daily Running Duration: 7:00 PM to 5:00 AM)",
      qty: defaultQty,
      qtyUnit: "sq. ft.",
      days: "29",
      rate: "2",
      durationUnit: "days",
      rateUnit: "per sq. ft. per day",
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  // Live Calculations for Line Items
  const lineCalculations = useMemo(() => {
    return items.map((it) => {
      if (it.type === "pixel") {
        const h = Math.max(0, parseFloat(it.height || "0") || 0);
        const w = Math.max(0, parseFloat(it.width || "0") || 0);
        const area = h * w;
        const itemDays = Math.max(1, parseInt(it.days || "1", 10) || 1);
        const itemRate = Math.max(0, parseFloat(it.rate || "0") || 0);
        const amount = area * itemDays * itemRate;
        const pitch = it.pixelPitch || "6.5 x 6 inches";
        const autoDesc =
          h > 0 && w > 0
            ? `(Height: ${h} Feet × Width: ${w} Feet, Pixel Pitch: ${pitch})`
            : "";

        return {
          ...it,
          description: autoDesc,
          h,
          w,
          area,
          qtyVal: area,
          itemDays,
          itemRate,
          amount,
        };
      } else {
        const qtyVal = Math.max(0, parseFloat(it.qty || "0") || 0);
        const itemDays = Math.max(1, parseInt(it.days || "1", 10) || 1);
        const itemRate = Math.max(0, parseFloat(it.rate || "0") || 0);
        const amount = qtyVal * itemDays * itemRate;

        return {
          ...it,
          description: it.description?.trim() || "",
          h: 0,
          w: 0,
          area: qtyVal,
          qtyVal,
          itemDays,
          itemRate,
          amount,
        };
      }
    });
  }, [items]);

  // Financial Totals
  const subtotal = useMemo(() => {
    return lineCalculations.reduce((sum, it) => sum + it.amount, 0);
  }, [lineCalculations]);

  const dPct = Math.max(0, Math.min(100, parseFloat(discountPercent) || 0));
  const trans = Math.max(0, parseFloat(transportation) || 0);
  const discountAmount = subtotal * (dPct / 100);
  const taxableAmount = subtotal - discountAmount + trans;
  const taxAmount = taxableAmount * 0.18;
  const totalAmount = taxableAmount + taxAmount;

  // Parsed terms list for preview and payload
  const termsList = useMemo(() => {
    return termsText
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean);
  }, [termsText]);

  if (!open || !lead) return null;

  // Handle Generate and Upload (with optional mode override: "new" or "replace")
  const handleGenerate = async (overrideMode?: "new" | "replace") => {
    if (!lead) return;
    if (!serviceTo.trim()) {
      setError("To recipient name is required.");
      setStep("form");
      return;
    }
    if (!category.trim()) {
      setError("Subject / Category is required.");
      setStep("form");
      return;
    }
    if (subtotal <= 0) {
      setError("Please ensure at least one line item has valid dimensions/quantity and rate.");
      setStep("form");
      return;
    }

    const effectiveMode = overrideMode || saveMode;
    const isReplace = effectiveMode === "replace" && Boolean(editingBudgetary?.budgetaryId);

    try {
      setGenerating(true);
      setError("");

      const payload = {
        mode: isReplace ? "replace" : "new",
        budgetaryId: isReplace ? editingBudgetary?.budgetaryId : undefined,
        targetFileId: isReplace ? (targetFileId || editingBudgetary?.fileId || undefined) : undefined,
        serviceTo: serviceTo.trim(),
        category: category.trim(),
        budgetaryDate,
        discountPercent: dPct,
        transportation: trans,
        runningHours: "7:00 PM to 5:00 AM",
        scopeOfWork: scopeOfWork.trim(),
        termsAndConditions: termsList,
        items: lineCalculations.map((it) => ({
          type: it.type,
          service: it.service.trim(),
          description: it.description?.trim() || undefined,
          qty: it.type === "simple" ? it.qtyVal : undefined,
          height: it.type === "pixel" ? it.h : undefined,
          width: it.type === "pixel" ? it.w : undefined,
          pixelPitch: it.type === "pixel" ? it.pixelPitch : undefined,
          days: it.itemDays,
          rate: it.itemRate,
          qtyUnit: it.qtyUnit || "sq. ft.",
          durationUnit: it.durationUnit || (it.itemDays === 1 ? "day" : "days"),
          rateUnit: it.rateUnit || (it.itemDays === 1 ? "per sq. ft." : "per sq. ft. per day"),
          amount: it.amount,
        })),
        // Fallbacks for backward compatibility
        height: lineCalculations[0]?.h || 40,
        width: lineCalculations[0]?.w || 60,
        days: Math.max(1, ...lineCalculations.map((i) => i.itemDays)),
        baseRate: lineCalculations[0]?.itemRate || 20,
        pixelPitch: lineCalculations[0]?.pixelPitch || "6.5 x 6 inches",
      };

      const result = await apiRequest<{
        success: boolean;
        budgetaryId: string;
        file: { id: string; originalName: string };
        pdfBase64?: string;
      }>(`/crm/leads/${lead.id}/budgetary`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      // Automatically trigger browser download of the generated PDF
      if (result.pdfBase64) {
        const byteCharacters = atob(result.pdfBase64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = result.file.originalName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      setSuccessInfo({ id: result.budgetaryId, filename: result.file.originalName });
      if (onSuccess) {
        onSuccess();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate budgetary PDF.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-md overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !generating) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="budgetary-builder-title"
        className={`w-full ${step === "preview" ? "max-w-4xl" : "max-w-3xl"
          } h-full sm:h-auto max-h-[100dvh] sm:max-h-[95vh] rounded-none sm:rounded-3xl border-0 sm:border border-slate-200/80 bg-white shadow-2xl transition-all duration-200 flex flex-col my-auto overflow-hidden`}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 sm:px-6 sm:py-4 bg-slate-50/60 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md shrink-0">
              <Calculator size={18} className="sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2
                  id="budgetary-builder-title"
                  className="text-sm sm:text-lg font-bold text-slate-900 tracking-tight"
                >
                  Budgetary Builder
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold shrink-0 ${saveMode === "replace" && editingBudgetary
                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                    : "bg-blue-100 text-blue-800"
                    }`}
                >
                  {saveMode === "replace" && editingBudgetary
                    ? `Editing ${editingBudgetary.budgetaryId} (v${editingBudgetary.version})`
                    : nextBudgetaryId}
                </span>
                {loadingDefaults && (
                  <RefreshCw size={12} className="animate-spin text-slate-400 shrink-0" />
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate max-w-[200px] sm:max-w-none">
                Lead: <span className="font-semibold text-slate-700">{lead.name}</span>
                {lead.city ? ` · ${lead.city}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Step Switcher (Desktop) */}
            <div className="hidden sm:flex items-center rounded-lg bg-slate-200/70 p-1 text-xs font-medium text-slate-600">
              <button
                type="button"
                onClick={() => setStep("form")}
                disabled={generating}
                className={`rounded-md px-3 py-1 transition ${step === "form"
                  ? "bg-white text-blue-700 font-semibold shadow-xs"
                  : "hover:text-slate-900"
                  }`}
              >
                1. Form Inputs
              </button>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep("preview");
                }}
                disabled={generating}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 transition ${step === "preview"
                  ? "bg-white text-blue-700 font-semibold shadow-xs"
                  : "hover:text-slate-900"
                  }`}
              >
                <Eye size={13} />
                2. Document Preview
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              aria-label="Close modal"
              className="rounded-xl border border-slate-200 bg-white p-1.5 sm:p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Mobile Step Switcher Bar */}
        <div className="flex sm:hidden border-b border-slate-200 bg-slate-100/90 p-1 text-xs font-medium text-slate-600 shrink-0">
          <button
            type="button"
            onClick={() => setStep("form")}
            disabled={generating}
            className={`flex-1 rounded-lg py-1.5 text-center transition font-semibold text-[11px] ${step === "form"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            1. Form Inputs
          </button>
          <button
            type="button"
            onClick={() => {
              setError("");
              setStep("preview");
            }}
            disabled={generating}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-center transition font-semibold text-[11px] ${step === "preview"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <Eye size={12} />
            2. Preview PDF
          </button>
        </div>

        {/* Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-800">
              <AlertCircle size={16} className="shrink-0 text-rose-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successInfo ? (
            <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-sm animate-[bounce_1s_ease-out]">
                <CheckCircle2 size={36} />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-slate-900">
                  Budgetary Saved Successfully!
                </h3>
                <p className="text-sm text-slate-600">
                  Quotation <span className="font-semibold text-slate-900">{successInfo.id}</span>{" "}
                  has been saved to lead files and records, and downloaded to your computer.
                </p>
                <p className="text-xs text-slate-400 mt-1">File: {successInfo.filename}</p>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={onClose} className={buttonPrimary}>
                  Done & Close
                </button>
              </div>
            </div>
          ) : step === "form" ? (
            /* ══════════════════════════════════════════════════════════════
               STEP 1: MULTI-LINE FORM INPUTS (PIXEL & SIMPLE LINE OPTIONS)
            ══════════════════════════════════════════════════════════════ */
            <div className="space-y-5">
              {/* TOP TOOLBAR: PREVIOUS BUDGETARIES PICKER */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <History size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                      <span>Previous Budgetaries</span>
                      {loadedNote && (
                        <span className="rounded-md bg-blue-100 text-blue-800 text-[10px] font-semibold px-2 py-0.5 shrink-0 truncate max-w-[200px]">
                          {loadedNote}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      Select past budgetary to auto-fill records, or start fresh
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-1 sm:max-w-xs">
                  <select
                    value={selectedPreviousId}
                    onChange={(e) => handleSelectPreviousBudgetary(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 font-medium outline-none focus:border-blue-600 shadow-2xs"
                  >
                    <option value="">-- Choose past budgetary to auto-fill --</option>
                    <option value="DEFAULT">Default Template (2 lines)</option>
                    {previousBudgetaries.map((b) => {
                      const ver = `v${b.version || 1}`;
                      const arch = b.status === "SUPERSEDED" ? " · Archived" : "";
                      const isOther = b.leadId && lead?.id && b.leadId !== lead.id ? " [Template]" : "";
                      const cleanServiceTo = b.serviceTo ? b.serviceTo.replace(/\s+/g, " ") : "";
                      return (
                        <option key={b.id} value={b.id}>
                          {b.budgetaryId} ({ver}{arch}) · {cleanServiceTo} ({formatINR(Number(b.totalAmount))}){isOther}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* EDIT / REPLACE SELECTION BANNER (when editing an existing budgetary) */}
              {editingBudgetary && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 p-3 sm:px-4 text-xs text-amber-950 shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-200 text-amber-800 shrink-0 font-bold">
                      <Pencil size={14} />
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">
                        Editing: {editingBudgetary.budgetaryId} (Version {editingBudgetary.version})
                      </p>
                      <p className="text-[11px] text-amber-800">
                        Choose whether to replace the existing PDF file or save as a new record.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 bg-white/90 border border-amber-200 rounded-xl px-3 py-1.5 shrink-0">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-800">
                      <input
                        type="radio"
                        name="saveMode"
                        value="replace"
                        checked={saveMode === "replace"}
                        onChange={() => setSaveMode("replace")}
                        className="text-amber-600 focus:ring-amber-500"
                      />
                      <span>Replace & Update</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-800 ml-2">
                      <input
                        type="radio"
                        name="saveMode"
                        value="new"
                        checked={saveMode === "new"}
                        onChange={() => setSaveMode("new")}
                        className="text-blue-600 focus:ring-blue-500"
                      />
                      <span>Save as New</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Recipient, Subject & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                <div className="sm:col-span-6">
                  <label className={labelClass}>To (Recipient Name) *</label>
                  <textarea
                    rows={2}
                    value={serviceTo}
                    onChange={(e) => setServiceTo(e.target.value)}
                    placeholder="e.g. Tilak / Phoenix Mall"
                    className={`${inputClass} resize-y min-h-[52px] leading-snug`}
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>Subject / Category *</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. website_inquiry / wedding"
                    className={inputClass}
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>Budgetary Date</label>
                  <input
                    type="text"
                    value={budgetaryDate}
                    onChange={(e) => setBudgetaryDate(e.target.value)}
                    placeholder="DD-MM-YYYY"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Line Items Section Header with TWO ADD BUTTONS */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Layers size={17} className="text-blue-600" />
                    <span className="text-sm font-bold text-slate-900">Line Items</span>
                  </div>

                  {/* Two Buttons: One for Pixel Line, One for Simple Line */}
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleAddPixelLine}
                      title="Add a Pixel LED line with Height, Width, Pitch, Days, Rate"
                      className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 transition shadow-2xs"
                    >
                      <Plus size={14} />
                      <span>+ Pixel Line</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddSimpleLine}
                      title="Add a Simple / Rental line with Description text, Qty, Duration, Rate"
                      className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 transition shadow-2xs"
                    >
                      <FileText size={14} />
                      <span>+ Simple Line</span>
                    </button>
                  </div>
                </div>

                {/* Line Item Blocks */}
                <div className="space-y-3">
                  {items.map((item, index) => {
                    const calcItem = lineCalculations[index];
                    const isPixel = item.type === "pixel";

                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3 sm:p-4 space-y-3 transition ${isPixel
                          ? "border-blue-200/80 bg-blue-50/20 hover:border-blue-300"
                          : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                          }`}
                      >
                        {/* Line Top Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 shrink-0">
                              {index + 1}
                            </span>
                            <span className="text-xs font-bold text-slate-800 truncate">
                              {item.service || (isPixel ? "Pixel Line" : "Simple Line")}
                            </span>
                            {isPixel ? (
                              <span className="hidden sm:inline-flex rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800 shrink-0">
                                Pixel (Height × Width)
                              </span>
                            ) : (
                              <span className="hidden sm:inline-flex rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 shrink-0">
                                Simple (Qty × Rate)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isPixel ? (
                              <span className="sm:hidden rounded-md bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-blue-800">
                                Pixel
                              </span>
                            ) : (
                              <span className="sm:hidden rounded-md bg-slate-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700">
                                Simple
                              </span>
                            )}
                            <span className="text-xs font-extrabold text-blue-800">
                              {formatINR(calcItem?.amount || 0)}
                            </span>
                            {items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(item.id)}
                                title="Delete Line Item"
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Service Title */}
                        <div>
                          <label className={labelClass}>Service *</label>
                          <input
                            type="text"
                            value={item.service}
                            onChange={(e) => updateItem(item.id, { service: e.target.value })}
                            placeholder="e.g. Pixel LED Installation with One Day Service"
                            className={inputClass}
                            required
                          />
                        </div>

                        {/* Description Field */}
                        {isPixel ? (
                          /* Pixel line: Auto-generated from Height, Width, and Pitch - No manual sub-description field */
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-blue-800 bg-blue-50/70 px-3 py-2 rounded-xl border border-blue-200/60 leading-snug">
                            <span className="text-slate-500 font-medium">Description:</span>
                            <span className="font-semibold text-slate-800">
                              (Height: {item.height || 0} Feet × Width: {item.width || 0} Feet, Pixel Pitch: {item.pixelPitch || "6.5 x 6 inches"})
                            </span>
                          </div>
                        ) : (
                          <div>
                            <label className={labelClass}>Description</label>
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) =>
                                updateItem(item.id, { description: e.target.value })
                              }
                              placeholder="e.g. Program update and maintenance details (leave blank for clean line)"
                              className={inputClass}
                            />
                          </div>
                        )}

                        {/* Numeric Parameters Grid */}
                        {isPixel ? (
                          /* PIXEL LINE: Height, Width, Pitch, Days, Rate */
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Height (Ft)
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={item.height}
                                onChange={(e) => updateItem(item.id, { height: e.target.value })}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Width (Ft)
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={item.width}
                                onChange={(e) => updateItem(item.id, { width: e.target.value })}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Pixel Pitch
                              </label>
                              <select
                                value={item.pixelPitch}
                                onChange={(e) =>
                                  updateItem(item.id, { pixelPitch: e.target.value })
                                }
                                className={inputClass}
                              >
                                {pixelPitchOptions.map((opt) => (
                                  <option key={opt.id} value={opt.label}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Days / Duration
                              </label>
                              <input
                                type="number"
                                step="1"
                                min="1"
                                value={item.days}
                                onChange={(e) => updateItem(item.id, { days: e.target.value })}
                                className={inputClass}
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Rate (₹)
                              </label>
                              <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs font-bold text-slate-400">
                                  ₹
                                </span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={item.rate}
                                  onChange={(e) => updateItem(item.id, { rate: e.target.value })}
                                  className={`${inputClass} pl-6`}
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* SIMPLE LINE: Qty, Qty Unit, Days, Rate, Rate Unit */
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Quantity
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={item.qty}
                                onChange={(e) => updateItem(item.id, { qty: e.target.value })}
                                placeholder="2400"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Qty Unit
                              </label>
                              <input
                                type="text"
                                value={item.qtyUnit}
                                onChange={(e) => updateItem(item.id, { qtyUnit: e.target.value })}
                                placeholder="sq. ft."
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Duration ({item.durationUnit || "days"})
                              </label>
                              <input
                                type="number"
                                step="1"
                                min="1"
                                value={item.days}
                                onChange={(e) => updateItem(item.id, { days: e.target.value })}
                                placeholder="29"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Rate (₹)
                              </label>
                              <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs font-bold text-slate-400">
                                  ₹
                                </span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={item.rate}
                                  onChange={(e) => updateItem(item.id, { rate: e.target.value })}
                                  placeholder="2"
                                  className={`${inputClass} pl-6`}
                                />
                              </div>
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Rate Unit
                              </label>
                              <input
                                type="text"
                                value={item.rateUnit}
                                onChange={(e) => updateItem(item.id, { rateUnit: e.target.value })}
                                placeholder="per sq. ft. per day"
                                className={inputClass}
                              />
                            </div>
                          </div>
                        )}

                        {/* For pixel lines: show calculated area (height × width) */}
                        {isPixel && (
                          <div className="text-xs text-slate-600 bg-white/80 px-3 py-1.5 rounded-xl border border-slate-200/60">
                            <span>
                              Area:{" "}
                              <strong className="text-slate-900 font-bold">
                                {formatNumber(calcItem?.area || 0)} {item.qtyUnit || "sq. ft."}
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Adjustments: Discount, Transportation */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Adjustments
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Discount %</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max="100"
                        value={discountPercent}
                        onChange={(e) => setDiscountPercent(e.target.value)}
                        className={`${inputClass} pr-7`}
                      />
                      <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-400">
                        %
                      </span>
                    </div>
                    {discountAmount > 0 && (
                      <p className="mt-1 text-[11px] text-rose-600 font-medium">
                        -{formatINR(discountAmount)}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className={labelClass}>Transportation (₹ Flat)</label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={transportation}
                        onChange={(e) => setTransportation(e.target.value)}
                        className={`${inputClass} pl-7`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Scope of Work */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Scope of Work</label>
                  <button
                    type="button"
                    onClick={() => setScopeOfWork(getDefaultScope())}
                    className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                  >
                    <RotateCcw size={12} />
                    <span>Reset to Default</span>
                  </button>
                </div>
                <textarea
                  rows={7}
                  value={scopeOfWork}
                  onChange={(e) => setScopeOfWork(e.target.value)}
                  className={`${inputClass} font-mono text-xs leading-relaxed`}
                  placeholder="Enter scope of work..."
                />
              </div>

              {/* Terms and Conditions */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Terms and Conditions</label>
                  <button
                    type="button"
                    onClick={() => setTermsText(DEFAULT_TERMS)}
                    className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                  >
                    <RotateCcw size={12} />
                    <span>Reset to Default</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={termsText}
                  onChange={(e) => setTermsText(e.target.value)}
                  className={`${inputClass} font-mono text-xs leading-relaxed`}
                  placeholder="Enter terms and conditions (one per line)..."
                />
              </div>

              {/* Live Calculation Snapshot Card */}
              <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-white p-4">
                <div className="flex items-center justify-between border-b border-blue-100 pb-2 mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-900">
                    Financial Summary
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">Subtotal:</span>
                    <p className="font-bold text-slate-900">{formatINR(subtotal)}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Discount & Transport:</span>
                    <p className="font-bold text-slate-900">
                      -{formatINR(discountAmount)} / +{formatINR(trans)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Taxable Amount:</span>
                    <p className="font-bold text-slate-900">{formatINR(taxableAmount)}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Total (with 18% IGST):</span>
                    <p className="text-sm font-extrabold text-blue-700">{formatINR(totalAmount)}</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ══════════════════════════════════════════════════════════════
               STEP 2: FULL-FIDELITY DOCUMENT PREVIEW SHEET
               (Matching BudgetTemplate - Template.pdf)
            ══════════════════════════════════════════════════════════════ */
            <div className="flex flex-col items-center">
              <div className="mb-3 flex items-center justify-between w-full max-w-2xl px-2 text-xs text-slate-500">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Eye size={14} className="text-blue-600" />
                  Print & PDF Layout Preview
                </span>
                <span>Template: BudgetTemplate - Template.pdf</span>
              </div>

              {/* A4 Sheet Container */}
              <div className="w-full max-w-2xl rounded-2xl border border-slate-300 bg-white p-3.5 sm:p-8 shadow-xl text-slate-900 font-sans space-y-4 sm:space-y-5">
                {/* 1. Header with Logo & RCX LIGHT */}
                <div className="flex flex-col items-center justify-center border-b border-slate-100 pb-3 sm:pb-4">
                  <div className="h-14 w-14 sm:h-16 sm:w-16 mb-1 flex items-center justify-center">
                    <img
                      src="/rcx_logo.png"
                      alt="RCX LIGHT"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <h1 className="text-base sm:text-lg font-black tracking-wider text-black uppercase">
                    RCX LIGHT
                  </h1>
                </div>

                {/* 2. Budgetary ID & Date (Date is NOT bold) */}
                <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-slate-900">
                  <div>
                    Budgetary ID:{" "}
                    <span className="font-normal text-slate-800 ml-1">
                      {saveMode === "replace" && editingBudgetary
                        ? editingBudgetary.budgetaryId
                        : nextBudgetaryId}
                    </span>
                  </div>
                  <div>
                    Budgetary Date:{" "}
                    <span className="font-normal text-slate-800 ml-1">{budgetaryDate}</span>
                  </div>
                </div>

                {/* 3. Document Title */}
                <div className="text-center py-0.5 sm:py-1">
                  <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
                    Budgetary
                  </h2>
                </div>

                {/* 4. Recipient ("To:") & Subject */}
                <div className="space-y-1.5 text-xs text-slate-900">
                  <div className="flex items-start gap-1">
                    <span className="font-bold shrink-0">To:</span>{" "}
                    <span className="text-slate-800 font-medium whitespace-pre-line">
                      {serviceTo || "—"}
                    </span>
                  </div>
                  <div className="flex items-start gap-1">
                    <span className="font-bold shrink-0">Subject:</span>{" "}
                    <span className="text-slate-800 font-medium">
                      Illumination Budget for {category || "—"}
                    </span>
                  </div>
                </div>

                {/* 5. Main Items Table with Vertically Centered Cells */}
                <div className="space-y-1">
                  <div className="sm:hidden flex items-center justify-between text-[10px] text-slate-400 px-0.5">
                    <span className="font-medium text-slate-500">Items Table</span>
                    <span>← Scroll table horizontally →</span>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-[#c5cbd1]">
                    <table className="w-full min-w-[500px] border-collapse text-[10.5px] sm:text-[11px]">
                    <thead>
                      <tr className="bg-[#64748b] text-white font-bold text-center">
                        <th className="py-2 px-3 text-left border-r border-[#475569] w-5/12">
                          Description
                        </th>
                        <th className="py-2 px-2 border-r border-[#475569] w-2/12">Qty</th>
                        <th className="py-2 px-2 border-r border-[#475569] w-1/12">Duration</th>
                        <th className="py-2 px-2 border-r border-[#475569] w-2/12">Rate</th>
                        <th className="py-2 px-3 text-right w-2/12">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#c5cbd1] text-slate-800">
                      {lineCalculations.map((item) => (
                        <tr key={item.id}>
                          {/* Description */}
                          <td className="py-2.5 px-3 border-r border-[#c5cbd1] font-medium align-middle">
                            <div className="font-bold text-slate-900 leading-tight">{item.service}</div>
                            {item.description && (
                              <div className="text-[10px] text-slate-500 font-normal mt-0.5 leading-tight">
                                {item.description}
                              </div>
                            )}
                          </td>
                          {/* Qty */}
                          <td className="py-2.5 px-2 text-center border-r border-[#c5cbd1] align-middle">
                            <div className="font-medium text-slate-900">
                              {formatNumber(item.area)}
                            </div>
                            <div className="text-[10px] text-slate-500">{item.qtyUnit}</div>
                          </td>
                          {/* Duration */}
                          <td className="py-2.5 px-2 text-center border-r border-[#c5cbd1] align-middle">
                            <div className="font-medium text-slate-900">{item.itemDays}</div>
                            <div className="text-[10px] text-slate-500">{item.durationUnit}</div>
                          </td>
                          {/* Rate */}
                          <td className="py-2.5 px-2 text-center border-r border-[#c5cbd1] align-middle">
                            <div className="font-medium text-slate-900">
                              {formatINR(item.itemRate)}
                            </div>
                            <div className="text-[10px] text-slate-500">{item.rateUnit}</div>
                          </td>
                          {/* Amount */}
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 border-[#c5cbd1] align-middle whitespace-nowrap">
                            {formatINR(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

                {/* 6. Scope of Work (Left) & Financial Totals (Right) Split */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-0 border border-[#c5cbd1] rounded-lg overflow-hidden text-[11px]">
                  {/* Left Column: Scope of Work */}
                  <div className="border-b sm:border-b-0 sm:border-r border-[#c5cbd1] flex flex-col">
                    <div className="bg-[#64748b] text-white font-bold px-3 py-1.5">
                      Scope of Work
                    </div>
                    <div className="p-3 text-[10.5px] leading-relaxed text-slate-800 space-y-1.5 flex-1">
                      {scopeOfWork.split("\n").map((line, idx) => {
                        const trimmed = line.trimEnd();
                        if (!trimmed) return <div key={idx} className="h-1" />;
                        if (/^\d+\./.test(trimmed)) {
                          return (
                            <p key={idx} className="font-bold text-slate-900">
                              {trimmed}
                            </p>
                          );
                        }
                        if (trimmed.startsWith("•") || trimmed.startsWith("-")) {
                          return (
                            <p key={idx} className="text-slate-700 pl-2">
                              {trimmed}
                            </p>
                          );
                        }
                        return (
                          <p key={idx} className="text-slate-700 pl-4">
                            {trimmed}
                          </p>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Column: Financial Totals */}
                  <div className="flex flex-col justify-between">
                    {/* 5 Equal, compact rows */}
                    <div className="flex justify-between items-center py-1.5 px-3 border-b border-[#c5cbd1]">
                      <span className="text-slate-600 font-medium text-[11px]">Subtotal</span>
                      <span className="font-bold text-slate-900 text-[11px]">
                        {formatINR(subtotal)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1.5 px-3 border-b border-[#c5cbd1]">
                      <span className="text-slate-600 font-medium text-[11px]">
                        Discount({dPct}%)
                      </span>
                      <span className="font-medium text-slate-800 text-[11px]">
                        {discountAmount > 0 ? `-${formatINR(discountAmount)}` : formatINR(0)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1.5 px-3 border-b border-[#c5cbd1]">
                      <span className="text-slate-600 font-medium text-[11px]">
                        Transportation
                      </span>
                      <span className="font-medium text-slate-800 text-[11px]">
                        {formatINR(trans)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1.5 px-3 border-b border-[#c5cbd1]">
                      <span className="text-slate-600 font-medium text-[11px]">
                        Taxable Amount
                      </span>
                      <span className="font-medium text-slate-800 text-[11px]">
                        {formatINR(taxableAmount)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1.5 px-3 border-b border-[#c5cbd1]">
                      <span className="text-slate-600 font-medium text-[11px]">IGST(18%)</span>
                      <span className="font-medium text-slate-800 text-[11px]">
                        {formatINR(taxAmount)}
                      </span>
                    </div>

                    {/* Total Amount row with slightly more height and light gray background */}
                    <div className="flex justify-between items-center py-2.5 px-3 bg-[#f1f5f9] font-bold">
                      <span className="text-slate-900 text-xs">Total Amount (INR)</span>
                      <span className="text-sm font-extrabold text-slate-950">
                        {formatINR(totalAmount)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 7. Terms and Conditions with Increased Spacing */}
                <div className="pt-2 text-[10px] leading-relaxed text-slate-700 space-y-1.5">
                  <p className="font-bold text-slate-900 text-[10.5px]">
                    Terms and Conditions:
                  </p>
                  <div className="space-y-1 text-slate-600">
                    {termsList.map((term, idx) => (
                      <p key={idx}>{term}</p>
                    ))}
                  </div>
                </div>

                {/* 8. Legal Footer */}
                <div className="border-t border-slate-200 pt-3 text-[8px] text-center text-slate-500 leading-tight space-y-0.5">
                  <p>
                    Company: RCX Light Private Limited, Address: Mauna Muhalla, Chapra, Bihar,
                    841301, India, GSTIN: 10AALCR0047E1ZY, PAN: AALCR0047E,
                  </p>
                  <p>
                    CIN: U52190BR2021PTC052042, Website: rcxlight.com, E-mail: contact@rcxlight.com,
                    Contact: +91 8292 3717 84, +91 8877 5542 66
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer / Navigation */}
        {!successInfo && (
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-t border-slate-100 px-3.5 py-2.5 sm:px-6 sm:py-4 bg-slate-50/80 shrink-0">
            {step === "form" ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={generating}
                  className={`${buttonSecondary} w-full sm:w-auto text-center justify-center`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setStep("preview");
                  }}
                  disabled={subtotal <= 0}
                  className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 transition disabled:opacity-50 w-full sm:w-auto"
                >
                  <span>Review Document Preview</span>
                  <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setStep("form")}
                  disabled={generating}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 sm:py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition shadow-2xs w-full sm:w-auto"
                >
                  <ArrowLeft size={16} />
                  <span>Back to Edit</span>
                </button>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  {editingBudgetary ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleGenerate("new")}
                        disabled={generating}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-blue-600 bg-blue-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-blue-700 hover:bg-blue-100 transition shadow-2xs cursor-pointer w-full sm:w-auto"
                        title="Save as a new sequential budgetary ID"
                      >
                        <Plus size={15} />
                        <span>Save as New ({nextBudgetaryId})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGenerate("replace")}
                        disabled={generating}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md hover:from-amber-700 hover:to-orange-700 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer w-full sm:w-auto"
                        title="Replace existing PDF file and update records"
                      >
                        {generating ? (
                          <>
                            <RefreshCw size={15} className="animate-spin" />
                            <span>Updating...</span>
                          </>
                        ) : (
                          <>
                            <Pencil size={15} />
                            <span>Replace & Update ({editingBudgetary.budgetaryId})</span>
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleGenerate("new")}
                      disabled={generating}
                      className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer w-full sm:w-auto"
                    >
                      {generating ? (
                        <>
                          <RefreshCw size={16} className="animate-spin" />
                          <span>Generating & Saving PDF...</span>
                        </>
                      ) : (
                        <>
                          <Download size={16} />
                          <span>Confirm & Generate PDF ({nextBudgetaryId})</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
