"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "./auth-gate";
import BudgetaryBuilderModal from "@/components/budgetary-builder-modal";
import {
  displayDate,
  displayDateTime,
  formatFileSize,
  apiRequest,
  statusBadgeClass,
  inputClass,
  labelClass,
  buttonPrimary,
  buttonSecondary,
  buttonDanger,
  buttonGhost,
} from "@/lib/ui";
import {
  Activity,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Contact,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  History,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";

export type RecordType = "UserAccount" | "Role" | "Employee" | "AuditLog" | "Lead";
export type DetailField = { label: string; value: ReactNode };

type AuditItem = {
  id: string;
  actorAccountId: string | null;
  actor: { loginCode: string; displayName: string | null } | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: string;
  summary: string;
  metadata: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
};

type FileItem = {
  id: string;
  employeeId?: string;
  leadId?: string;
  category: string;
  isCurrent?: boolean;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

type FullLead = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  eventType: string | null;
  eventTiming: string | null;
  eventDate: string | null;
  eventDurationDays: number | null;
  budgetMin: number | null;
  budgetMax: number | null;
  buildingSize: string | null;
  buildingLocation: string | null;
  area: number | null;
  areaUnit: string | null;
  summaryNote: string | null;
  installationType: string | null;
  lightingTypes: string[];
  status: string;
  profileSentAt: string | null;
  siteVisitAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  source: { id: string; name: string; code: string; type: string } | null;
  management: {
    id: string;
    assignedToAccountId: string | null;
    managementNote: string | null;
    assignedTo: { id: string; loginCode: string; displayName: string | null } | null;
  } | null;
  contacts: Array<{
    id: string;
    contactId: string;
    role: string;
    isPrimary: boolean;
    contact: {
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
      city: string | null;
    };
  }>;
  submissions: Array<{
    id: string;
    provider: string;
    externalLeadId: string | null;
    submittedAt: string | null;
    receivedAt: string;
    rawPayload: unknown;
    submittedName: string | null;
    submittedPhone: string | null;
    submittedEmail: string | null;
  }>;
  activities: Array<{
    id: string;
    type: string;
    occurredAt: string;
    note: string | null;
    previousStatus: string | null;
    newStatus: string | null;
    metadata: unknown;
    createdBy: { id: string; loginCode: string; displayName: string | null } | null;
  }>;
  followUps: Array<{
    id: string;
    dueAt: string | null;
    status: string;
    note: string | null;
    outcome: string | null;
    assignedTo: { id: string; loginCode: string; displayName: string | null } | null;
  }>;
  meetings: Array<{
    id: string;
    title: string;
    description: string | null;
    startsAt: string;
    endsAt: string;
    location: string | null;
    meetingUrl?: string | null;
    status: string;
    organizer: { id: string; loginCode: string; displayName: string | null } | null;
    attendees: Array<{
      id: string;
      accountId: string;
      invitationStatus: string;
      account: { id: string; loginCode: string; displayName: string | null };
    }>;
  }>;
  files: Array<{
    id: string;
    category: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: string;
    uploadedBy: { id: string; loginCode: string; displayName: string | null } | null;
  }>;
};

export type LeadTab =
  | "data"
  | "files"
  | "activities"
  | "followups"
  | "meetings"
  | "contacts"
  | "management"
  | "submission"
  | "audit";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  recordType: RecordType;
  recordId: string;
  fields: DetailField[];
  employeeId?: string | null;
  actions?: ReactNode;
  auditTargetType?: string | null;
  auditTargetId?: string | null;
  onRecordUpdated?: () => void;
  initialTab?: LeadTab;
};

export function getWhatsAppLink(
  phone: string | null | undefined,
  name: string,
  eventType?: string | null
) {
  if (!phone) return "";
  let digits = phone.replace(/[^0-9]/g, "");
  if (digits.length === 10) {
    digits = `91${digits}`;
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = `91${digits.slice(1)}`;
  }
  const text = `Hello ${name}, greetings from RCX Light! Sharing our company profile and catalog for your ${eventType || "upcoming event"}. Please let us know if you have any questions or require an estimate.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function toLocalDatetimeString(date: Date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const yr = date.getFullYear();
  const mo = pad(date.getMonth() + 1);
  const da = pad(date.getDate());
  const hr = pad(date.getHours());
  const mi = pad(date.getMinutes());
  return `${yr}-${mo}-${da}T${hr}:${mi}`;
}

const LEAD_STATUS_OPTIONS = [
  { value: "NEW", label: "New Lead" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "QUALIFIED", label: "Qualified" },
  { value: "NOT_QUALIFIED", label: "Not Qualified" },
  { value: "SITE_VISIT", label: "Site Visit" },
  { value: "QUOTATION_SENT", label: "Proposal / Quote Sent" },
  { value: "NEGOTIATION", label: "In Negotiation" },
  { value: "WON", label: "Won" },
  { value: "LOST", label: "Lost" },
  { value: "ON_HOLD", label: "On Hold" },
];

const FOLLOW_UP_TYPE_OPTIONS = [
  { value: "PHONE_CALL", label: "Phone Call" },
  { value: "CHAT", label: "WhatsApp / Chat" },
  { value: "IN_PERSON_MEETING", label: "In-Person Meeting" },
  { value: "EMAIL", label: "Email" },
  { value: "OTHER", label: "Other Conversation" },
];

export default function RecordDetailDrawer(props: Props) {
  const {
    open,
    onClose,
    title,
    subtitle,
    recordType,
    recordId,
    fields,
    employeeId,
    actions,
    auditTargetType,
    auditTargetId,
    onRecordUpdated,
    initialTab,
  } = props;

  const { user } = useAuth();

  // Normalize initialTab: legacy tabs map gracefully to activities
  const normalizedInitialTab =
    initialTab === "followups" || initialTab === "meetings" || initialTab === "management"
      ? "activities"
      : initialTab || "data";

  const [tab, setTab] = useState<LeadTab>(normalizedInitialTab);
  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [activeFiles, setActiveFiles] = useState<FileItem[]>([]);
  const [archivedFiles, setArchivedFiles] = useState<FileItem[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [filesError, setFilesError] = useState("");

  // Lead specific state
  const [lead, setLead] = useState<FullLead | null>(null);
  const [loadingLead, setLoadingLead] = useState(false);
  const [leadError, setLeadError] = useState("");

  // Lead Edit Mode state (pure lead info ONLY: name, phone, email, event, building, budget, notes)
  const [editLeadMode, setEditLeadMode] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editState, setEditState] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editEventType, setEditEventType] = useState("");
  const [editEventTiming, setEditEventTiming] = useState("");
  const [editEventDate, setEditEventDate] = useState("");
  const [editBudgetMin, setEditBudgetMin] = useState("");
  const [editBudgetMax, setEditBudgetMax] = useState("");
  const [editBuildingSize, setEditBuildingSize] = useState("");
  const [editBuildingLocation, setEditBuildingLocation] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editAreaUnit, setEditAreaUnit] = useState("");
  const [editSummaryNote, setEditSummaryNote] = useState("");
  const [editInstallationType, setEditInstallationType] = useState("");
  const [editLightingTypes, setEditLightingTypes] = useState<string[]>([]);
  const [installationOptions, setInstallationOptions] = useState<string[]>(["Rental", "Permanent"]);
  const [lightingOptions, setLightingOptions] = useState<string[]>([
    "Pixel",
    "Gobo",
    "Projector",
    "Par Light",
    "Rope Light",
  ]);
  const [savingLead, setSavingLead] = useState(false);

  useEffect(() => {
    void apiRequest<Array<{ label: string }>>("/crm/custom-options?category=INSTALLATION_TYPE")
      .then((res) => {
        if (res && res.length > 0) setInstallationOptions(res.map((r) => r.label));
      })
      .catch(() => {});
    void apiRequest<Array<{ label: string }>>("/crm/custom-options?category=LIGHTING_FIXTURE_TYPE")
      .then((res) => {
        if (res && res.length > 0) setLightingOptions(res.map((r) => r.label));
      })
      .catch(() => {});
  }, []);

  const toggleEditLightingType = (type: string) => {
    setEditLightingTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  };

  // Files state
  const [uploadingFile, setUploadingFile] = useState(false);
  const [fileCategory, setFileCategory] = useState("DOCUMENT");
  const [previewFile, setPreviewFile] = useState<{
    url: string;
    previewUrl: string;
    downloadUrl: string;
    name: string;
    mimeType: string;
    sizeBytes?: number;
  } | null>(null);

  // Team assignees
  const [teamAccounts, setTeamAccounts] = useState<
    Array<{ id: string; displayName: string | null; loginCode: string }>
  >([]);

  // ── ACTION 1: Log Follow-up Modal State ──
  const [showLogFollowUpModal, setShowLogFollowUpModal] = useState(false);
  const [logFollowUpCompletedId, setLogFollowUpCompletedId] = useState<string | null>(null);
  const [logFollowUpCompletedTaskNote, setLogFollowUpCompletedTaskNote] = useState<string>("");
  const [logFollowUpTime, setLogFollowUpTime] = useState("");
  const [logFollowUpType, setLogFollowUpType] = useState("PHONE_CALL");
  const [logFollowUpWhatHappened, setLogFollowUpWhatHappened] = useState("");
  const [logFollowUpStatus, setLogFollowUpStatus] = useState("");
  const [submittingLogFollowUp, setSubmittingLogFollowUp] = useState(false);

  // ── ACTION 2: Schedule Next Follow-up Modal State ──
  const [showScheduleFollowUpModal, setShowScheduleFollowUpModal] = useState(false);
  const [scheduleFollowUpDue, setScheduleFollowUpDue] = useState("");
  const [scheduleFollowUpWhy, setScheduleFollowUpWhy] = useState("");
  const [scheduleFollowUpWho, setScheduleFollowUpWho] = useState("");
  const [submittingScheduleFollowUp, setSubmittingScheduleFollowUp] = useState(false);

  // ── ACTION 3: Assign Lead Modal State ──
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignModalWho, setAssignModalWho] = useState("");
  const [assignModalNote, setAssignModalNote] = useState("");
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // ── ACTION 4: Schedule Meeting Modal State ──
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingStartsAt, setMeetingStartsAt] = useState("");
  const [meetingEndsAt, setMeetingEndsAt] = useState("");
  const [meetingLocation, setMeetingLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingDescription, setMeetingDescription] = useState("");
  const [meetingAttendees, setMeetingAttendees] = useState<string[]>([]);
  const [schedulingMeeting, setSchedulingMeeting] = useState(false);

  // ── ACTION 6: Send Profile Modal State ──
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileRemarks, setProfileRemarks] = useState("");
  const [submittingProfile, setSubmittingProfile] = useState(false);

  // ── ACTION 7: Budgetary Builder Modal State ──
  const [showBudgetaryModal, setShowBudgetaryModal] = useState(false);
  const [selectedBudgetaryForEdit, setSelectedBudgetaryForEdit] = useState<any>(null);
  const [targetFileIdForBudgetary, setTargetFileIdForBudgetary] = useState<string | null>(null);
  const [leadBudgetaries, setLeadBudgetaries] = useState<any[]>([]);

  // ── ACTION 8: Convert Lead to Project ──
  const [convertingToProject, setConvertingToProject] = useState(false);

  const handleConvertToProject = async () => {
    if (!lead || recordType !== "Lead") return;
    const confirmConvert = window.confirm(
      `Convert lead "${lead.name}" into a Project? This will create an active Project, preserve and link all files without duplicating storage, and mark the lead as Won.`
    );
    if (!confirmConvert) return;

    setConvertingToProject(true);
    try {
      const newProject = await apiRequest<{ id: string; projectId: string }>(
        `/projects/convert-lead/${lead.id}`,
        {
          method: "POST",
          body: JSON.stringify({}),
        }
      );
      if (onRecordUpdated) onRecordUpdated();
      window.location.href = `/crm/projects?openProject=${newProject.id}`;
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to convert lead to project");
    } finally {
      setConvertingToProject(false);
    }
  };

  // Expandable state for Activity Stream items
  const [expandedTimelineIds, setExpandedTimelineIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedTimelineIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // ── Lead Contacts Management State & Handlers ──
  const [showAddLeadContactModal, setShowAddLeadContactModal] = useState(false);
  const [leadContactMode, setLeadContactMode] = useState<"directory" | "new">("directory");
  const [contactSearchQuery, setContactSearchQuery] = useState("");
  const [contactSearchResults, setContactSearchResults] = useState<
    Array<{
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
      city: string | null;
    }>
  >([]);
  const [isSearchingContacts, setIsSearchingContacts] = useState(false);
  const [selectedDirectoryContact, setSelectedDirectoryContact] = useState<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
  } | null>(null);
  const [newContactName, setNewContactName] = useState("");
  const [newContactPhone, setNewContactPhone] = useState("");
  const [newContactEmail, setNewContactEmail] = useState("");
  const [newContactRole, setNewContactRole] = useState("CLIENT");
  const [newContactIsPrimary, setNewContactIsPrimary] = useState(false);
  const [savingLeadContact, setSavingLeadContact] = useState(false);
  const [leadContactActionError, setLeadContactActionError] = useState("");

  useEffect(() => {
    if (!showAddLeadContactModal || leadContactMode !== "directory") return;
    const timer = setTimeout(() => {
      setIsSearchingContacts(true);
      apiRequest<Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>>(
        `/crm/contacts/search?search=${encodeURIComponent(contactSearchQuery)}`
      )
        .then((res) => {
          setContactSearchResults(Array.isArray(res) ? res : []);
        })
        .catch(() => {
          setContactSearchResults([]);
        })
        .finally(() => {
          setIsSearchingContacts(false);
        });
    }, contactSearchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [showAddLeadContactModal, leadContactMode, contactSearchQuery]);

  const handleAddLeadContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setSavingLeadContact(true);
    setLeadContactActionError("");
    try {
      if (leadContactMode === "directory") {
        if (!selectedDirectoryContact) {
          throw new Error("Please search and select an existing contact from the directory.");
        }
        await apiRequest(`/crm/leads/${lead.id}/contacts`, {
          method: "POST",
          body: JSON.stringify({
            contactId: selectedDirectoryContact.id,
            role: newContactRole,
            isPrimary: newContactIsPrimary,
          }),
        });
      } else {
        if (!newContactName.trim()) {
          throw new Error("Contact name is required.");
        }
        await apiRequest(`/crm/leads/${lead.id}/contacts`, {
          method: "POST",
          body: JSON.stringify({
            name: newContactName.trim(),
            phone: newContactPhone.trim() || undefined,
            email: newContactEmail.trim() || undefined,
            role: newContactRole,
            isPrimary: newContactIsPrimary,
          }),
        });
      }
      setShowAddLeadContactModal(false);
      setSelectedDirectoryContact(null);
      setContactSearchQuery("");
      setNewContactName("");
      setNewContactPhone("");
      setNewContactEmail("");
      setNewContactRole("CLIENT");
      setNewContactIsPrimary(false);
      await loadLead();
      onRecordUpdated?.();
    } catch (err) {
      setLeadContactActionError(err instanceof Error ? err.message : "Failed to add contact.");
    } finally {
      setSavingLeadContact(false);
    }
  };

  const handleSetPrimaryLeadContact = async (contactId: string) => {
    if (!lead) return;
    try {
      await apiRequest(`/crm/leads/${lead.id}/contacts/${contactId}`, {
        method: "PATCH",
        body: JSON.stringify({
          isPrimary: true,
        }),
      });
      await loadLead();
      onRecordUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update primary contact.");
    }
  };

  const handleRemoveLeadContact = async (contactId: string, contactName: string) => {
    if (!lead) return;
    if (!window.confirm(`Are you sure you want to remove ${contactName} from this lead?`)) {
      return;
    }
    try {
      await apiRequest(`/crm/leads/${lead.id}/contacts/${contactId}`, {
        method: "DELETE",
      });
      await loadLead();
      onRecordUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to remove contact from lead.");
    }
  };

  const effectiveAuditTargetType =
    auditTargetType !== undefined ? auditTargetType : recordType;
  const effectiveAuditTargetId =
    auditTargetId !== undefined ? auditTargetId : recordId;

  // Load Lead details
  const loadLead = async () => {
    if (recordType !== "Lead" || !recordId) return;
    setLoadingLead(true);
    setLeadError("");
    try {
      const data = await apiRequest<FullLead>(`/crm/leads/${recordId}`);
      setLead(data);
      // Pre-fill pure edit state
      setEditName(data.name || "");
      setEditPhone(data.phone || "");
      setEditEmail(data.email || "");
      setEditCity(data.city || "");
      setEditState(data.state || "");
      setEditAddress(data.address || "");
      setEditEventType(data.eventType || "");
      setEditEventTiming(data.eventTiming || "");
      setEditEventDate(data.eventDate ? data.eventDate.slice(0, 10) : "");
      setEditBudgetMin(data.budgetMin ? String(data.budgetMin) : "");
      setEditBudgetMax(data.budgetMax ? String(data.budgetMax) : "");
      setEditBuildingSize(data.buildingSize || "");
      setEditBuildingLocation(data.buildingLocation || "");
      setEditArea(data.area ? String(data.area) : "");
      setEditAreaUnit(data.areaUnit || "");
      setEditSummaryNote(data.summaryNote || "");
      setEditInstallationType(data.installationType || "");
      setEditLightingTypes(data.lightingTypes || []);

      apiRequest<{ items: any[] }>(`/crm/leads/${recordId}/budgetaries`)
        .then((bRes) => setLeadBudgetaries(bRes.items || []))
        .catch(() => setLeadBudgetaries([]));
    } catch (err: unknown) {
      setLeadError(err instanceof Error ? err.message : "Failed to load lead details.");
    } finally {
      setLoadingLead(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setTab(
      initialTab === "followups" || initialTab === "meetings" || initialTab === "management"
        ? "activities"
        : initialTab || "data"
    );
    setEditLeadMode(false);
    setShowLogFollowUpModal(false);
    setShowScheduleFollowUpModal(false);
    setShowAssignModal(false);
    setShowMeetingModal(false);
    setShowProfileModal(false);
    setAudit([]);
    setActiveFiles([]);
    setArchivedFiles([]);
    setAuditError("");
    setFilesError("");

    if (recordType === "Lead") {
      void loadLead();
      void apiRequest<any>("/crm/leads/assignees")
        .then((res) => {
          const list = Array.isArray(res) ? res : res.items || res.data || [];
          setTeamAccounts(list);
        })
        .catch(() => {
          void apiRequest<any>("/accounts?limit=100")
            .then((res) => {
              const list = Array.isArray(res) ? res : res.items || res.data || [];
              setTeamAccounts(list);
            })
            .catch(() => {});
        });
    }
  }, [open, recordId, recordType, initialTab]);

  // Load Audit history
  useEffect(() => {
    if (!open || tab !== "audit") return;
    if (!effectiveAuditTargetType || !effectiveAuditTargetId) {
      setAudit([]);
      setLoadingAudit(false);
      return;
    }
    let cancelled = false;
    setLoadingAudit(true);
    setAuditError("");
    const query = new URLSearchParams({
      targetType: effectiveAuditTargetType,
      targetId: effectiveAuditTargetId,
      page: "1",
      pageSize: "50",
    });
    void apiRequest<{ items: AuditItem[] }>(`/audit?${query.toString()}`)
      .then((result) => {
        if (!cancelled) setAudit(result.items ?? []);
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setAuditError(
            error instanceof Error ? error.message : "Could not load audit history."
          );
      })
      .finally(() => {
        if (!cancelled) setLoadingAudit(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, effectiveAuditTargetType, effectiveAuditTargetId]);

  // Load Employee files if applicable
  useEffect(() => {
    if (!open || tab !== "files" || recordType !== "Employee" || !employeeId) return;
    let cancelled = false;
    setLoadingFiles(true);
    setFilesError("");
    void Promise.all([
      apiRequest<FileItem[]>(`/employees/${employeeId}/files`),
      apiRequest<FileItem[]>(`/employees/${employeeId}/files/archived`),
    ])
      .then(([active, archived]) => {
        if (!cancelled) {
          setActiveFiles(active ?? []);
          setArchivedFiles(archived ?? []);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setFilesError(error instanceof Error ? error.message : "Could not load files.");
      })
      .finally(() => {
        if (!cancelled) setLoadingFiles(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, employeeId, recordType]);

  // Handle Save Pure Lead Info (Name, Phone, Email, Event, Building, Budget, Notes ONLY)
  const handleSaveLeadInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingLead) return;
    setSavingLead(true);
    try {
      await apiRequest(`/crm/leads/${recordId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim() || undefined,
          phone: editPhone.trim() || null,
          email: editEmail.trim() || null,
          city: editCity.trim() || null,
          state: editState.trim() || null,
          address: editAddress.trim() || null,
          eventType: editEventType.trim() || null,
          eventTiming: editEventTiming.trim() || null,
          eventDate: editEventDate || null,
          budgetMin: editBudgetMin ? Number(editBudgetMin) : null,
          budgetMax: editBudgetMax ? Number(editBudgetMax) : null,
          buildingSize: editBuildingSize.trim() || null,
          buildingLocation: editBuildingLocation.trim() || null,
          area: editArea ? Number(editArea) : null,
          areaUnit: editAreaUnit.trim() || null,
          summaryNote: editSummaryNote.trim() || null,
          installationType: editInstallationType || null,
          lightingTypes: editLightingTypes,
        }),
      });
      await loadLead();
      setEditLeadMode(false);
      onRecordUpdated?.();
      alert("Lead information saved successfully.");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update lead information.");
    } finally {
      setSavingLead(false);
    }
  };

  // ── ACTION 1 HANDLERS: Log Follow-up ──
  const handleOpenLogFollowUp = () => {
    setLogFollowUpCompletedId(null);
    setLogFollowUpCompletedTaskNote("");
    setLogFollowUpTime(toLocalDatetimeString());
    setLogFollowUpType("PHONE_CALL");
    setLogFollowUpWhatHappened("");
    setLogFollowUpStatus(lead?.status || "NEW");
    setShowLogFollowUpModal(true);
  };

  const handleOpenLogFollowUpForScheduled = (f: { id: string; note: string | null; dueAt?: string | null }) => {
    setLogFollowUpCompletedId(f.id);
    setLogFollowUpCompletedTaskNote(f.note || "Scheduled Follow-up");
    setLogFollowUpTime(toLocalDatetimeString());
    setLogFollowUpType("PHONE_CALL");
    setLogFollowUpWhatHappened("");
    setLogFollowUpStatus(lead?.status || "NEW");
    setShowLogFollowUpModal(true);
  };

  const handleLogFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logFollowUpWhatHappened.trim() || submittingLogFollowUp) return;
    setSubmittingLogFollowUp(true);
    try {
      // 1. If completing an existing scheduled follow-up
      if (logFollowUpCompletedId) {
        await apiRequest(`/crm/follow-ups/${logFollowUpCompletedId}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: "COMPLETED",
            outcome: logFollowUpWhatHappened.trim(),
          }),
        });
      }

      // 2. Post activity log (stores what happened, type, occurredAt time, updated by/at)
      await apiRequest(`/crm/leads/${recordId}/activities/notes`, {
        method: "POST",
        body: JSON.stringify({
          type: logFollowUpType,
          note: logFollowUpCompletedTaskNote
            ? `Follow-up completed for task "${logFollowUpCompletedTaskNote}": ${logFollowUpWhatHappened.trim()}`
            : logFollowUpWhatHappened.trim(),
          occurredAt: logFollowUpTime ? new Date(logFollowUpTime).toISOString() : new Date().toISOString(),
        }),
      });

      // 3. If status updated, update lead status
      if (logFollowUpStatus && logFollowUpStatus !== lead?.status) {
        await apiRequest(`/crm/leads/${recordId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: logFollowUpStatus }),
        });
      }

      setShowLogFollowUpModal(false);
      setLogFollowUpCompletedId(null);
      setLogFollowUpCompletedTaskNote("");
      setLogFollowUpWhatHappened("");
      await loadLead();
      onRecordUpdated?.();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to log follow-up.");
    } finally {
      setSubmittingLogFollowUp(false);
    }
  };

  // ── ACTION 2 HANDLERS: Schedule Next Follow-up ──
  const handleScheduleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleFollowUpWhy.trim() || submittingScheduleFollowUp) return;
    setSubmittingScheduleFollowUp(true);
    try {
      await apiRequest(`/crm/leads/${recordId}/follow-ups`, {
        method: "POST",
        body: JSON.stringify({
          note: scheduleFollowUpWhy.trim(),
          dueAt: scheduleFollowUpDue ? new Date(scheduleFollowUpDue).toISOString() : null,
          assignedToAccountId: scheduleFollowUpWho || undefined,
        }),
      });

      // Also log activity stream event for the schedule creation
      const assignedUser = teamAccounts.find((a) => a.id === scheduleFollowUpWho);
      await apiRequest(`/crm/leads/${recordId}/activities/notes`, {
        method: "POST",
        body: JSON.stringify({
          type: "FOLLOW_UP_SCHEDULED",
          note: `Scheduled next follow-up: "${scheduleFollowUpWhy.trim()}" due ${
            scheduleFollowUpDue ? displayDateTime(scheduleFollowUpDue) : "no set time"
          }${assignedUser ? ` · Assigned to ${assignedUser.loginCode} · ${assignedUser.displayName || "User"}` : ""}`,
        }),
      });

      setShowScheduleFollowUpModal(false);
      setScheduleFollowUpWhy("");
      setScheduleFollowUpDue("");
      setScheduleFollowUpWho("");
      await loadLead();
      onRecordUpdated?.();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to schedule follow-up.");
    } finally {
      setSubmittingScheduleFollowUp(false);
    }
  };

  // ── ACTION 3 HANDLERS: Assign Lead ──
  const handleOpenAssignModal = () => {
    setAssignModalWho(lead?.management?.assignedToAccountId || "");
    setAssignModalNote(lead?.management?.managementNote || "");
    setShowAssignModal(true);
  };

  const handleAssignModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingAssign) return;
    setSubmittingAssign(true);
    try {
      await apiRequest(`/crm/leads/${recordId}/management`, {
        method: "PATCH",
        body: JSON.stringify({
          assignedToAccountId: assignModalWho || null,
          managementNote: assignModalNote || null,
        }),
      });

      const assignedUser = teamAccounts.find((a) => a.id === assignModalWho);
      const assignNote = assignedUser
        ? `Lead assigned to ${assignedUser.loginCode} · ${assignedUser.displayName || "User"}${
            assignModalNote ? `. Note: ${assignModalNote}` : ""
          }`
        : `Lead unassigned${assignModalNote ? `. Note: ${assignModalNote}` : ""}`;

      await apiRequest(`/crm/leads/${recordId}/activities/notes`, {
        method: "POST",
        body: JSON.stringify({
          type: "ASSIGNMENT_UPDATED",
          note: assignNote,
        }),
      });

      setShowAssignModal(false);
      await loadLead();
      onRecordUpdated?.();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to assign lead.");
    } finally {
      setSubmittingAssign(false);
    }
  };

  // ── ACTION 4 HANDLERS: Schedule Meeting ──
  const handleScheduleMeetingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingTitle.trim() || !meetingStartsAt || schedulingMeeting) return;
    setSchedulingMeeting(true);
    try {
      await apiRequest(`/crm/leads/${recordId}/meetings`, {
        method: "POST",
        body: JSON.stringify({
          title: meetingTitle.trim(),
          startsAt: new Date(meetingStartsAt).toISOString(),
          endsAt: meetingEndsAt
            ? new Date(meetingEndsAt).toISOString()
            : new Date(meetingStartsAt).toISOString(),
          location: meetingLocation.trim() || undefined,
          meetingUrl: meetingUrl.trim() || undefined,
          description: meetingDescription.trim() || undefined,
          attendeeAccountIds: meetingAttendees.length > 0 ? meetingAttendees : undefined,
        }),
      });

      await apiRequest(`/crm/leads/${recordId}/activities/notes`, {
        method: "POST",
        body: JSON.stringify({
          type: "MEETING_SCHEDULED",
          note: `Meeting scheduled: "${meetingTitle.trim()}" starting ${displayDateTime(meetingStartsAt)}${
            meetingLocation ? ` at ${meetingLocation}` : ""
          }`,
        }),
      });

      setShowMeetingModal(false);
      setMeetingTitle("");
      setMeetingStartsAt("");
      setMeetingEndsAt("");
      setMeetingLocation("");
      setMeetingUrl("");
      setMeetingDescription("");
      setMeetingAttendees([]);
      await loadLead();
      onRecordUpdated?.();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to schedule meeting.");
    } finally {
      setSchedulingMeeting(false);
    }
  };

  // ── ACTION 6 HANDLERS: Send Profile ──
  const handleSendProfileConfirm = async () => {
    if (submittingProfile) return;
    setSubmittingProfile(true);
    try {
      await apiRequest(`/crm/leads/${recordId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "PROFILE_SENT",
          profileSentAt: new Date().toISOString(),
        }),
      });
      await apiRequest(`/crm/leads/${recordId}/activities/notes`, {
        method: "POST",
        body: JSON.stringify({
          type: "PROFILE_SENT",
          note: profileRemarks.trim() || "Profile and catalog sent to client via WhatsApp",
        }),
      });
      setShowProfileModal(false);
      setProfileRemarks("");
      await loadLead();
      onRecordUpdated?.();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to record profile sent.");
    } finally {
      setSubmittingProfile(false);
    }
  };

  // Upload Lead File
  const handleUploadLeadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploadingFile) return;
    setUploadingFile(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", fileCategory);
    try {
      await fetch(`/api/crm/leads/${recordId}/files`, {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      await loadLead();
      onRecordUpdated?.();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to upload file.");
    } finally {
      setUploadingFile(false);
      e.target.value = "";
    }
  };

  // Archive Lead File
  const handleArchiveLeadFile = async (fileId: string, fileName: string) => {
    if (!window.confirm(`Archive "${fileName}"? Stored record will be safely retained.`))
      return;
    try {
      await apiRequest(`/crm/leads/${recordId}/files/${fileId}`, { method: "DELETE" });
      await loadLead();
      onRecordUpdated?.();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to archive file.");
    }
  };

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  // ── COMPOSE THE UNIFIED ACTIVITY STREAM ──
  type UnifiedTimelineItem = {
    id: string;
    kind: "followup_done" | "followup_scheduled" | "activity_note" | "meeting" | "status_change" | "profile_sent" | "assignment";
    timestamp: string;
    categoryPill: string;
    pillClass: string;
    icon: ReactNode;
    title: string;
    summary: string;
    actorName: string | null;
    rawFollowUp?: FullLead["followUps"][0];
    rawMeeting?: FullLead["meetings"][0];
    scheduledDue?: string | null;
    statusBadge?: string | null;
  };

  const timelineItems: UnifiedTimelineItem[] = [];

  if (lead) {
    // 1. Activities (Logs, Notes, Calls, Status Updates, Profile Sends)
    (lead.activities || []).forEach((act) => {
      let kind: UnifiedTimelineItem["kind"] = "activity_note";
      let categoryPill = act.type.replace(/_/g, " ");
      let pillClass = "bg-slate-100 text-slate-700 border-slate-200";
      let icon = <MessageSquare size={14} className="text-slate-600" />;

      if (act.type === "STATUS_CHANGED") {
        kind = "status_change";
        categoryPill = "Status Update";
        pillClass = "bg-blue-50 text-blue-700 border-blue-200";
        icon = <RefreshCw size={14} className="text-blue-600" />;
      } else if (act.type === "PROFILE_SENT") {
        kind = "profile_sent";
        categoryPill = "Profile Sent";
        pillClass = "bg-emerald-50 text-emerald-800 border-emerald-200";
        icon = <Send size={14} className="text-emerald-600" />;
      } else if (act.type === "ASSIGNMENT_UPDATED") {
        kind = "assignment";
        categoryPill = "Lead Assigned";
        pillClass = "bg-violet-50 text-violet-800 border-violet-200";
        icon = <UserCheck size={14} className="text-violet-600" />;
      } else if (act.type === "FOLLOW_UP_SCHEDULED") {
        kind = "followup_scheduled";
        categoryPill = "Follow-up Scheduled";
        pillClass = "bg-amber-50 text-amber-800 border-amber-200";
        icon = <Clock size={14} className="text-amber-600" />;
      } else if (
        act.type === "PHONE_CALL" ||
        act.type === "CALL_ATTEMPTED" ||
        act.type === "CALL_NOT_RECEIVED" ||
        act.type === "RESPONSE_RECEIVED" ||
        act.type === "WHATSAPP" ||
        act.type === "IN_PERSON_MEETING" ||
        act.type === "QUOTATION_DISCUSSION"
      ) {
        kind = "followup_done";
        categoryPill = "Follow-up Logged";
        pillClass = "bg-blue-50 text-blue-800 border-blue-200";
        icon = <MessageSquare size={14} className="text-blue-600" />;
      }

      timelineItems.push({
        id: `act-${act.id}`,
        kind,
        timestamp: act.occurredAt || lead.updatedAt,
        categoryPill,
        pillClass,
        icon,
        title:
          act.newStatus
            ? `Status changed to ${act.newStatus.replace(/_/g, " ")}`
            : act.type.replace(/_/g, " "),
        summary: act.note || "No details provided",
        actorName: act.createdBy
          ? `${act.createdBy.loginCode} · ${act.createdBy.displayName || "User"}`
          : null,
      });
    });

    // 2. Scheduled Follow-ups (Separate events in the unified stream!)
    (lead.followUps || []).forEach((f) => {
      const isCompleted = f.status === "COMPLETED";
      timelineItems.push({
        id: `fu-${f.id}`,
        kind: isCompleted ? "followup_done" : "followup_scheduled",
        timestamp: f.dueAt || lead.createdAt,
        categoryPill: isCompleted ? "Follow-up Completed" : "Follow-up Scheduled",
        pillClass: isCompleted
          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
          : "bg-amber-50 text-amber-800 border-amber-200",
        icon: isCompleted ? (
          <CheckCircle2 size={14} className="text-emerald-600" />
        ) : (
          <Clock size={14} className="text-amber-600" />
        ),
        title: f.note || (isCompleted ? "Completed Follow-up" : "Scheduled Follow-up Task"),
        summary: isCompleted
          ? `Task: ${f.note || "Follow-up"}${f.outcome ? ` · Outcome: ${f.outcome}` : ""}`
          : `Task: ${f.note || "Follow-up required"}`,
        actorName: f.assignedTo
          ? `${f.assignedTo.loginCode} · ${f.assignedTo.displayName || "User"}`
          : null,
        rawFollowUp: f,
        scheduledDue: f.dueAt,
        statusBadge: f.status,
      });
    });

    // 3. Meetings (Shows up in the unified stream)
    (lead.meetings || []).forEach((m) => {
      timelineItems.push({
        id: `meet-${m.id}`,
        kind: "meeting",
        timestamp: m.startsAt,
        categoryPill: "Meeting Scheduled",
        pillClass: "bg-purple-50 text-purple-800 border-purple-200",
        icon: <Calendar size={14} className="text-purple-600" />,
        title: m.title || "Meeting / Site Visit",
        summary: m.description || `Starts at ${displayDateTime(m.startsAt)}`,
        actorName: m.organizer
          ? `${m.organizer.loginCode} · ${m.organizer.displayName || "User"}`
          : null,
        rawMeeting: m,
        statusBadge: m.status,
      });
    });

    // Sort unified stream: newest events first
    timelineItems.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  // Simplified Tabs: ONLY Overview & Details, Activity (unified stream), Files, Contacts, Submission
  type DrawerTabItem = { id: LeadTab; label: string };

  const leadTabs: DrawerTabItem[] = [
    { id: "data", label: "Overview & Details" },
    { id: "activities", label: `Activity (${timelineItems.length})` },
    { id: "files", label: `Files & Documents (${lead?.files?.length || 0})` },
    { id: "contacts", label: `Contacts (${lead?.contacts?.length || 0})` },
    ...(lead?.submissions && lead.submissions.length > 0
      ? [{ id: "submission" as const, label: "Submission" }]
      : []),
  ];

  const genericTabs: DrawerTabItem[] = [
    { id: "data", label: "Overview" },
    { id: "files", label: "Files" },
    { id: "audit", label: "Activity" },
  ];

  const auditTabs: DrawerTabItem[] = [
    { id: "data", label: "Event Overview" },
    ...(effectiveAuditTargetType && effectiveAuditTargetId
      ? [{ id: "audit" as const, label: `Related ${effectiveAuditTargetType} History` }]
      : []),
  ];

  let currentTabs: DrawerTabItem[] = genericTabs;
  if (recordType === "Lead") {
    currentTabs = leadTabs;
  } else if (recordType === "AuditLog") {
    currentTabs = auditTabs;
  } else if (recordType === "Role") {
    currentTabs = [
      { id: "data", label: "Overview" },
      { id: "audit", label: "Activity" },
    ];
  } else if (recordType === "UserAccount") {
    currentTabs = [
      { id: "data", label: "Overview" },
      ...(employeeId ? [{ id: "files" as const, label: "Files" }] : []),
      { id: "audit", label: "Activity" },
    ];
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-gray-950/60 p-2 sm:p-5 backdrop-blur-sm flex justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="mx-auto my-2 sm:my-0 flex min-h-[calc(100dvh-1rem)] sm:min-h-[calc(100dvh-2.5rem)] w-full max-w-[1560px] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 shadow-2xl">
        {/* Header: NO action buttons on header as requested, only title, badges, and close button */}
        <header className="border-b border-gray-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-blue-50 text-blue-700 text-2xl font-bold">
                {recordType === "Lead" ? (
                  lead?.name ? (
                    lead.name.slice(0, 1).toUpperCase()
                  ) : (
                    <Building2 size={28} />
                  )
                ) : recordType === "UserAccount" ? (
                  employeeId ? (
                    <div className="relative h-full w-full">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/employees/${employeeId}/files/current-photo`}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover z-10"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                      <div className="flex h-full w-full items-center justify-center bg-blue-50 text-blue-700">
                        <UserCheck size={28} />
                      </div>
                    </div>
                  ) : (
                    <UserCheck size={28} />
                  )
                ) : recordType === "Role" ? (
                  <Shield size={28} />
                ) : recordType === "AuditLog" ? (
                  <Activity size={28} />
                ) : (
                  <History size={28} />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                    {recordType === "AuditLog" ? "Monitor Event" : recordType}
                  </span>
                  {lead?.status && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(
                        lead.status
                      )}`}
                    >
                      {lead.status.replace(/_/g, " ")}
                    </span>
                  )}
                  {lead?.source && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                      {lead.source.name}
                    </span>
                  )}
                </div>

                <h2
                  id="record-modal-title"
                  className="mt-1 truncate text-xl font-semibold tracking-tight text-gray-950 sm:text-2xl"
                >
                  {title}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {subtitle ||
                    (lead?.phone
                      ? `${lead.phone}${lead.city ? ` · ${lead.city}` : ""}`
                      : "Record details and actions")}
                </p>
              </div>
            </div>

            {/* Right side of header: Clean, NO action buttons, only close button and optional external actions */}
            <div className="flex items-center gap-2">
              {actions}
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="rounded-xl border border-gray-200 bg-white p-2.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition shadow-2xs"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Navigation tabs */}
          <nav
            aria-label="Record detail sections"
            className="flex gap-1 overflow-x-auto px-5 sm:px-8 border-t border-gray-100"
          >
            {currentTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as LeadTab);
                  if (item.id !== "data") setEditLeadMode(false);
                }}
                className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition ${
                  tab === item.id
                    ? "border-blue-600 text-blue-700 font-semibold"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </header>

        {/* Content Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8">
          {loadingLead && recordType === "Lead" && (
            <div className="flex items-center gap-2 text-sm text-gray-500 py-6">
              <RefreshCw size={16} className="animate-spin text-blue-600" />
              Loading lead details…
            </div>
          )}

          {leadError && (
            <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
              {leadError}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════════
              TAB 1: OVERVIEW & DETAILS (Contains all 6 actions + clean Lead Info)
          ══════════════════════════════════════════════════════════════════════════ */}
          {tab === "data" && (
            <div className="space-y-6">
              {recordType === "Lead" && (
                /* The 6 Lead Actions Grid - placed prominently at the top of first tab */
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Lead Actions
                        </span>
                        <span className="h-1 w-1 rounded-full bg-slate-300" />
                        <span className="text-xs text-slate-400">Streamlined CRM Operations</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-500 font-medium">Status:</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusBadgeClass(
                            lead?.status || "NEW"
                          )}`}
                        >
                          {LEAD_STATUS_OPTIONS.find((s) => s.value === lead?.status)?.label ||
                            lead?.status?.replace(/_/g, " ") ||
                            "New Lead"}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs text-slate-500 font-medium">Assignee:</span>
                        <span className="text-xs font-semibold text-slate-800">
                          {lead?.management?.assignedTo
                            ? `${lead.management.assignedTo.loginCode} · ${lead.management.assignedTo.displayName || "User"}`
                            : "Unassigned"}
                        </span>
                        {lead?.profileSentAt && (
                          <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-medium border border-emerald-200">
                            ✓ Profile Sent
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 8 Actions: 1. Log follow up, 2. Schedule follow up, 3. Assign lead, 4. Schedule meeting, 5. Manage files, 6. Send profile, 7. Build Budgetary, 8. Convert to Project */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                    {/* Action 1: Log Follow-up (replaces update status) */}
                    <button
                      type="button"
                      onClick={handleOpenLogFollowUp}
                      className="flex flex-col items-start justify-between rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 text-left hover:bg-blue-100/70 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <MessageSquare size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-blue-950 truncate">Log Follow-up</p>
                        <p className="text-[10px] text-blue-700/80 leading-tight mt-0.5 truncate">
                          What happened
                        </p>
                      </div>
                    </button>

                    {/* Action 2: Schedule Next Follow-up */}
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleFollowUpWhy("");
                        setScheduleFollowUpDue("");
                        setScheduleFollowUpWho(lead?.management?.assignedToAccountId || "");
                        setShowScheduleFollowUpModal(true);
                      }}
                      className="flex flex-col items-start justify-between rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-left hover:bg-amber-100/70 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <Clock size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-amber-950 truncate">Schedule</p>
                        <p className="text-[10px] text-amber-800/80 leading-tight mt-0.5 truncate">
                          When, why & who
                        </p>
                      </div>
                    </button>

                    {/* Action 3: Assign Lead */}
                    <button
                      type="button"
                      onClick={handleOpenAssignModal}
                      className="flex flex-col items-start justify-between rounded-xl border border-violet-200 bg-violet-50/70 p-2.5 text-left hover:bg-violet-100/70 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <UserCheck size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-violet-950 truncate">Assign Lead</p>
                        <p className="text-[10px] text-violet-700/80 leading-tight mt-0.5 truncate">
                          Team & tasks
                        </p>
                      </div>
                    </button>

                    {/* Action 4: Schedule Meeting */}
                    <button
                      type="button"
                      onClick={() => {
                        setMeetingTitle("");
                        setMeetingStartsAt("");
                        setMeetingEndsAt("");
                        setMeetingLocation("");
                        setMeetingUrl("");
                        setMeetingDescription("");
                        setMeetingAttendees([]);
                        setShowMeetingModal(true);
                      }}
                      className="flex flex-col items-start justify-between rounded-xl border border-purple-200 bg-purple-50/70 p-2.5 text-left hover:bg-purple-100/70 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <Calendar size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-purple-950 truncate">Meeting</p>
                        <p className="text-[10px] text-purple-700/80 leading-tight mt-0.5 truncate">
                          Demo or visit
                        </p>
                      </div>
                    </button>

                    {/* Action 5: Manage Files */}
                    <button
                      type="button"
                      onClick={() => {
                        setTab("files");
                        setEditLeadMode(false);
                      }}
                      className="flex flex-col items-start justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-left hover:bg-slate-100/80 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-700 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <Upload size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-slate-900 truncate">Manage Files</p>
                        <p className="text-[10px] text-slate-500 leading-tight mt-0.5 truncate">
                          Docs & quotes ({lead?.files?.length || 0})
                        </p>
                      </div>
                    </button>

                    {/* Action 6: Send Profile */}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileRemarks("");
                        setShowProfileModal(true);
                      }}
                      className="flex flex-col items-start justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-left hover:bg-emerald-100/70 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <Send size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-emerald-950 truncate">Send Profile</p>
                        <p className="text-[10px] text-emerald-700/80 leading-tight mt-0.5 truncate">
                          WhatsApp catalog
                        </p>
                      </div>
                    </button>

                    {/* Action 7: Build Budgetary */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBudgetaryForEdit(null);
                        setTargetFileIdForBudgetary(null);
                        setShowBudgetaryModal(true);
                      }}
                      className="flex flex-col items-start justify-between rounded-xl border border-amber-300 bg-amber-50/80 p-2.5 text-left hover:bg-amber-100/80 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <Calculator size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-amber-950 truncate">Budgetary</p>
                        <p className="text-[10px] text-amber-800/80 leading-tight mt-0.5 truncate">
                          Estimate & PDF
                        </p>
                      </div>
                    </button>

                    {/* Action 8: Convert to Project */}
                    <button
                      type="button"
                      disabled={convertingToProject}
                      onClick={handleConvertToProject}
                      className="flex flex-col items-start justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 text-left hover:bg-indigo-100/70 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <Briefcase size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-indigo-950 truncate">To Project</p>
                        <p className="text-[10px] text-indigo-700/80 leading-tight mt-0.5 truncate">
                          {convertingToProject ? "Converting..." : "Convert"}
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Lead Information (Pure Info only - editing contains name, phone, email, event, building, budget, notes) */}
              {recordType === "Lead" && editLeadMode ? (
                <form
                  onSubmit={handleSaveLeadInfo}
                  className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-6"
                >
                  <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                    <div>
                      <h3 className="text-base font-bold text-gray-900">
                        Edit Lead Information
                      </h3>
                      <p className="text-xs text-gray-500">
                        Update client contact details, event specifications, building info, budget, and notes.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditLeadMode(false)}
                      className={buttonGhost}
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Client / Lead Name *
                      </label>
                      <input
                        type="text"
                        className={inputClass}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        className={inputClass}
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        className={inputClass}
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        className={inputClass}
                        value={editCity}
                        onChange={(e) => setEditCity(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        State
                      </label>
                      <input
                        type="text"
                        className={inputClass}
                        value={editState}
                        onChange={(e) => setEditState(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Street Address
                      </label>
                      <input
                        type="text"
                        className={inputClass}
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Event Type
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Wedding, Concert, Corporate"
                        className={inputClass}
                        value={editEventType}
                        onChange={(e) => setEditEventType(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Event Timing / Season
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Evening, 3 Days, Diwali"
                        className={inputClass}
                        value={editEventTiming}
                        onChange={(e) => setEditEventTiming(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Installation Type
                      </label>
                      <select
                        className={inputClass}
                        value={editInstallationType}
                        onChange={(e) => setEditInstallationType(e.target.value)}
                      >
                        <option value="">— Select Installation Type —</option>
                        {installationOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Event Date
                      </label>
                      <input
                        type="date"
                        className={inputClass}
                        value={editEventDate}
                        onChange={(e) => setEditEventDate(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Budget Min (₹)
                      </label>
                      <input
                        type="number"
                        className={inputClass}
                        value={editBudgetMin}
                        onChange={(e) => setEditBudgetMin(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Budget Max (₹)
                      </label>
                      <input
                        type="number"
                        className={inputClass}
                        value={editBudgetMax}
                        onChange={(e) => setEditBudgetMax(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Building Size
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 30x40 ft, 3 Floors"
                        className={inputClass}
                        value={editBuildingSize}
                        onChange={(e) => setEditBuildingSize(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Building Location
                      </label>
                      <input
                        type="text"
                        className={inputClass}
                        value={editBuildingLocation}
                        onChange={(e) => setEditBuildingLocation(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Area
                      </label>
                      <input
                        type="number"
                        className={inputClass}
                        value={editArea}
                        onChange={(e) => setEditArea(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Area Unit
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. sq ft, sq m"
                        className={inputClass}
                        value={editAreaUnit}
                        onChange={(e) => setEditAreaUnit(e.target.value)}
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1.5">
                        Lighting & Fixture Types (Multiple Selectable)
                      </label>
                      <div className="flex flex-wrap gap-2 p-3 bg-gray-50/80 rounded-xl border border-gray-200">
                        {lightingOptions.map((opt) => {
                          const checked = editLightingTypes.includes(opt);
                          return (
                            <label
                              key={opt}
                              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition select-none ${
                                checked
                                  ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                                  : "bg-white border-gray-300 text-gray-700 hover:bg-gray-100"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="hidden"
                                checked={checked}
                                onChange={() => toggleEditLightingType(opt)}
                              />
                              <span>{checked ? "✓ " : ""}{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                        Summary Notes / Client Needs
                      </label>
                      <textarea
                        rows={3}
                        className={inputClass}
                        value={editSummaryNote}
                        onChange={(e) => setEditSummaryNote(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setEditLeadMode(false)}
                      className={buttonSecondary}
                      disabled={savingLead}
                    >
                      Cancel
                    </button>
                    <button type="submit" className={buttonPrimary} disabled={savingLead}>
                      {savingLead ? "Saving…" : "Save Changes"}
                    </button>
                  </div>
                </form>
              ) : recordType === "Lead" ? (
                <div className="space-y-6">
                  {/* Lead Information Section Header with Edit Button */}
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Lead Information</h3>
                      <p className="text-xs text-gray-500">Contact details and project specifications</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditLeadMode(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition shadow-2xs"
                    >
                      <Edit3 size={13} />
                      Edit Lead Info
                    </button>
                  </div>

                  {/* CARDS VIEW - 3 structured cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Card 1: Contact Information */}
                    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                          <Phone size={14} className="text-blue-600" />
                          Contact Details
                        </h4>
                      </div>
                      <dl className="space-y-3 text-sm">
                        <div>
                          <dt className="text-xs text-gray-400">Client Name</dt>
                          <dd className="font-semibold text-gray-900 mt-0.5">
                            {lead?.name || title}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Phone</dt>
                          <dd className="font-medium text-gray-900 mt-0.5 flex items-center gap-2">
                            {lead?.phone ? (
                              <>
                                <a
                                  href={`tel:${lead.phone}`}
                                  className="text-blue-700 hover:underline"
                                >
                                  {lead.phone}
                                </a>
                                <a
                                  href={`https://wa.me/${lead.phone.replace(/[^0-9]/g, "")}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                                >
                                  WhatsApp
                                </a>
                              </>
                            ) : (
                              "—"
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Email</dt>
                          <dd className="font-medium text-gray-900 mt-0.5">
                            {lead?.email ? (
                              <a
                                href={`mailto:${lead.email}`}
                                className="text-blue-700 hover:underline"
                              >
                                {lead.email}
                              </a>
                            ) : (
                              "—"
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Location</dt>
                          <dd className="font-medium text-gray-900 mt-0.5">
                            {[lead?.city, lead?.state].filter(Boolean).join(", ") || "—"}
                          </dd>
                        </div>
                        {lead?.address && (
                          <div>
                            <dt className="text-xs text-gray-400">Street Address</dt>
                            <dd className="font-medium text-gray-800 mt-0.5">
                              {lead.address}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    {/* Card 2: Event & Specifications */}
                    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                          <Building2 size={14} className="text-blue-600" />
                          Project Specifications
                        </h4>
                      </div>
                      <dl className="space-y-3 text-sm">
                        <div>
                          <dt className="text-xs text-gray-400">Installation Type</dt>
                          <dd className="mt-0.5">
                            {lead?.installationType ? (
                              <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-700/10">
                                {lead.installationType}
                              </span>
                            ) : (
                              <span className="text-gray-400 text-sm">—</span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Lighting & Fixture Hardware</dt>
                          <dd className="mt-1 flex flex-wrap gap-1.5">
                            {lead?.lightingTypes && lead.lightingTypes.length > 0 ? (
                              lead.lightingTypes.map((lt) => (
                                <span
                                  key={lt}
                                  className="inline-flex items-center rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-bold text-cyan-800 border border-cyan-200"
                                >
                                  {lt}
                                </span>
                              ))
                            ) : (
                              <span className="text-gray-400 text-sm">—</span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Event / Requirement Type</dt>
                          <dd className="font-semibold text-gray-900 mt-0.5">
                            {lead?.eventType || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Event Date</dt>
                          <dd className="font-medium text-gray-900 mt-0.5">
                            {lead?.eventDate ? displayDate(lead.eventDate) : "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Event Timing / Duration</dt>
                          <dd className="font-medium text-gray-900 mt-0.5">
                            {[
                              lead?.eventTiming,
                              lead?.eventDurationDays
                                ? `${lead.eventDurationDays} Days`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Building / Venue Info</dt>
                          <dd className="font-medium text-gray-900 mt-0.5">
                            {[
                              lead?.buildingSize,
                              lead?.area ? `${lead.area} ${lead.areaUnit || ""}` : null,
                              lead?.buildingLocation,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Budget Range</dt>
                          <dd className="font-bold text-gray-900 mt-0.5">
                            {lead?.budgetMin || lead?.budgetMax
                              ? `₹${lead?.budgetMin?.toLocaleString() || "0"} – ₹${
                                  lead?.budgetMax?.toLocaleString() || "Open"
                                }`
                              : "—"}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    {/* Card 3: Assignment & System Metadata */}
                    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                          <User size={14} className="text-blue-600" />
                          Sales Management
                        </h4>
                      </div>
                      <dl className="space-y-3 text-sm">
                        <div>
                          <dt className="text-xs text-gray-400">Assigned Representative</dt>
                          <dd className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                            <UserCheck size={14} className="text-blue-600" />
                            {lead?.management?.assignedTo
                              ? `${lead.management.assignedTo.loginCode} · ${lead.management.assignedTo.displayName || "User"}`
                              : "Unassigned"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Internal Management Note</dt>
                          <dd className="text-xs text-gray-700 mt-0.5 italic bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                            {lead?.management?.managementNote || "No internal instructions added."}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-gray-400">Client Summary / Notes</dt>
                          <dd className="text-xs text-gray-700 mt-0.5 whitespace-pre-wrap">
                            {lead?.summaryNote || "—"}
                          </dd>
                        </div>
                        <div className="border-t border-gray-100 pt-2 flex justify-between text-xs text-gray-400">
                          <span>Added: {lead?.createdAt ? displayDate(lead.createdAt) : "—"}</span>
                          <span>Updated: {lead?.updatedAt ? displayDate(lead.updatedAt) : "—"}</span>
                        </div>
                      </dl>
                    </div>
                  </div>
                </div>
              ) : (
                /* Non-Lead Records: Dedicated clean view without any Lead info */
                <div className="space-y-6">
                  {recordType === "AuditLog" ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Activity size={16} className="text-blue-600" />
                            Event Details &amp; Diagnostics
                          </h4>
                          <p className="text-xs text-slate-400 mt-0.5">Immutable system monitor record</p>
                        </div>
                        <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                          Monitor Record
                        </span>
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {fields.map((f) => {
                          const isWide =
                            f.label === "Summary" ||
                            f.label === "Metadata & Diagnostics" ||
                            f.label === "Metadata" ||
                            f.label === "User Agent";
                          return (
                            <div
                              key={f.label}
                              className={`rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 ${
                                isWide ? "sm:col-span-2 lg:col-span-3" : ""
                              }`}
                            >
                              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                                {f.label}
                              </dt>
                              <dd className="text-xs sm:text-sm font-medium text-slate-900 break-words">
                                {f.value ?? "—"}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  ) : (
                    fields.length > 0 && (
                      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-4">
                          Record Fields
                        </h4>
                        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {fields.map((f) => (
                            <div
                              key={f.label}
                              className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5"
                            >
                              <dt className="text-xs font-semibold uppercase text-gray-400">
                                {f.label}
                              </dt>
                              <dd className="mt-1 text-sm font-medium text-gray-900 break-words">
                                {f.value ?? "—"}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════════
              TAB 2: UNIFIED ACTIVITY STREAM (Single stream for all logs & schedules)
          ══════════════════════════════════════════════════════════════════════════ */}
          {tab === "activities" && recordType === "Lead" && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pb-4 border-b border-gray-100">
                  <div>
                    <h3 className="text-base font-bold text-gray-900">
                      Unified Activity & Follow-up Stream
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Chronological stream of follow-up logs, scheduled tasks, meetings, calls, and status changes.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenLogFollowUp}
                      className={buttonPrimary}
                    >
                      <MessageSquare size={14} />
                      Log Follow-up
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleFollowUpWhy("");
                        setScheduleFollowUpDue("");
                        setScheduleFollowUpWho(lead?.management?.assignedToAccountId || "");
                        setShowScheduleFollowUpModal(true);
                      }}
                      className={buttonSecondary}
                    >
                      <Clock size={14} />
                      Schedule Follow-up
                    </button>
                  </div>
                </div>

                {timelineItems.length > 0 ? (
                  <div className="space-y-3">
                    {timelineItems.map((item) => {
                      const isExpanded = !!expandedTimelineIds[item.id];
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-gray-200 bg-white overflow-hidden transition shadow-2xs hover:border-gray-300"
                        >
                          {/* Overview Card Line (Click to expand/collapse) */}
                          <div
                            onClick={() => toggleExpand(item.id)}
                            className="p-4 cursor-pointer flex flex-wrap items-center justify-between gap-3 bg-gray-50/50 hover:bg-gray-50 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-gray-200 shadow-2xs">
                                {item.icon}
                              </div>

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold border ${item.pillClass}`}
                                  >
                                    {item.categoryPill}
                                  </span>
                                  <span className="font-semibold text-gray-900 text-sm truncate">
                                    {item.title}
                                  </span>
                                  {item.statusBadge && (
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        item.statusBadge === "COMPLETED"
                                          ? "bg-emerald-100 text-emerald-800"
                                          : item.statusBadge === "CANCELLED"
                                          ? "bg-gray-100 text-gray-600"
                                          : "bg-amber-100 text-amber-800"
                                      }`}
                                    >
                                      {item.statusBadge}
                                    </span>
                                  )}
                                </div>
                                {!isExpanded && (
                                  <p className="mt-1 text-xs text-gray-500 truncate max-w-xl">
                                    {item.summary}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0 text-xs text-gray-400">
                              <span className="font-medium text-gray-500">
                                {displayDateTime(item.timestamp)}
                              </span>
                              {isExpanded ? (
                                <ChevronUp size={16} className="text-gray-400" />
                              ) : (
                                <ChevronDown size={16} className="text-gray-400" />
                              )}
                            </div>
                          </div>

                          {/* Detailed Card Section (Visible upon clicking/expanding) */}
                          {isExpanded && (
                            <div className="p-4 border-t border-gray-100 bg-white space-y-3 text-xs">
                              <div>
                                <span className="font-bold text-gray-400 uppercase tracking-wider block mb-1">
                                  Details / Remarks
                                </span>
                                <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                                  {item.summary || "No remarks entered."}
                                </p>
                              </div>

                              {item.scheduledDue && (
                                <div className="flex items-center gap-2 text-gray-600">
                                  <Clock size={13} className="text-amber-600" />
                                  <span>
                                    Scheduled Due Date:{" "}
                                    <strong>{displayDateTime(item.scheduledDue)}</strong>
                                  </span>
                                </div>
                              )}

                              {item.actorName && (
                                <div className="flex items-center gap-1.5 text-gray-500 pt-1 border-t border-gray-50">
                                  <User size={12} />
                                  <span>
                                    Logged / Assigned by <strong>{item.actorName}</strong> at{" "}
                                    {displayDateTime(item.timestamp)}
                                  </span>
                                </div>
                              )}

                              {/* If scheduled meeting: attendees & location */}
                              {item.rawMeeting && (
                                <div className="space-y-2 pt-2 border-t border-gray-100">
                                  {item.rawMeeting.location && (
                                    <p className="flex items-center gap-1.5 text-gray-700">
                                      <MapPin size={13} className="text-blue-600" />
                                      Location: {item.rawMeeting.location}
                                    </p>
                                  )}
                                  {item.rawMeeting.meetingUrl && (
                                    <p className="flex items-center gap-1.5 text-blue-700">
                                      <Video size={13} />
                                      <a
                                        href={item.rawMeeting.meetingUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="hover:underline"
                                      >
                                        {item.rawMeeting.meetingUrl}
                                      </a>
                                    </p>
                                  )}
                                  {item.rawMeeting.attendees &&
                                    item.rawMeeting.attendees.length > 0 && (
                                      <div>
                                        <span className="font-semibold text-gray-500 block mb-1">
                                          Attendees:
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                          {item.rawMeeting.attendees.map((att) => (
                                            <span
                                              key={att.id}
                                              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700 font-medium"
                                            >
                                              <User size={10} className="text-blue-600" />
                                              <span className="font-mono text-blue-600">{att.account.loginCode}</span> · {att.account.displayName || "User"}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                </div>
                              )}

                              {/* If scheduled follow-up is PENDING: quick button to Complete & Log Follow-up (assignee or manager only)! */}
                              {item.rawFollowUp && item.rawFollowUp.status === "PENDING" && (() => {
                                const isAssignee = item.rawFollowUp.assignedTo?.id === user?.accountId;
                                const isUnassigned = !item.rawFollowUp.assignedTo;
                                const isCrmManager = Boolean(
                                  user?.isSystemAccount ||
                                  user?.roles?.includes("admin") ||
                                  user?.loginCode === "RCX00000" ||
                                  user?.permissions?.includes("leads.manage") ||
                                  user?.permissions?.includes("leads.assign")
                                );
                                const canComplete = isAssignee || isUnassigned || isCrmManager;
                                if (!canComplete) return null;

                                return (
                                  <div className="pt-2 border-t border-gray-100 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenLogFollowUpForScheduled(item.rawFollowUp!)}
                                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 transition"
                                    >
                                      <CheckCircle2 size={14} />
                                      Complete & Log Follow-up
                                    </button>
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                    No activities recorded yet. Click "Log Follow-up" or "Schedule Follow-up" to add the first event.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════════
              TAB 3: FILES & DOCUMENTS
          ══════════════════════════════════════════════════════════════════════════ */}
          {tab === "files" && (
            <div className="space-y-6">
              {recordType === "Lead" ? (
                <>
                  {/* File Upload Box */}
                  <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h4 className="text-base font-bold text-gray-900">
                        Upload Files & Quotations
                      </h4>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Upload floor plans, proposals, photos, or contractual documents.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <select
                        className={inputClass}
                        value={fileCategory}
                        onChange={(e) => setFileCategory(e.target.value)}
                      >
                        <option value="DOCUMENT">Document</option>
                        <option value="QUOTATION">Quotation / Proposal</option>
                        <option value="PHOTO">Photo</option>
                        <option value="SITE_PHOTO">Site Photo</option>
                        <option value="CONTRACT">Contract</option>
                        <option value="OTHER">Other</option>
                      </select>

                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 transition shadow-2xs whitespace-nowrap shrink-0">
                        <Upload size={14} className="shrink-0" />
                        <span>{uploadingFile ? "Uploading…" : "Choose & Upload"}</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={handleUploadLeadFile}
                          disabled={uploadingFile}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBudgetaryForEdit(null);
                          setTargetFileIdForBudgetary(null);
                          setShowBudgetaryModal(true);
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-amber-700 hover:to-orange-700 transition shadow-2xs whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Calculator size={14} className="shrink-0" />
                        <span>Build Budgetary</span>
                      </button>
                    </div>
                  </div>

                  {/* Files List */}
                  <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
                    <h4 className="text-base font-bold text-gray-900">
                      Uploaded Files ({lead?.files.length || 0})
                    </h4>

                    {lead?.files && lead.files.length > 0 ? (
                      <ul className="divide-y divide-gray-100">
                        {lead.files.map((file) => {
                          const isImage = file.mimeType.startsWith("image/") || /\.(jpe?g|png|webp|gif|svg)$/i.test(file.originalName);
                          const isPdf = file.mimeType === "application/pdf" || /\.pdf$/i.test(file.originalName);
                          const fileUrl = `/api/crm/leads/${recordId}/files/${file.id}/download`;
                          const inlineUrl = `${fileUrl}?inline=true`;
                          const isBudgetary =
                            file.category === "QUOTATION" ||
                            /^RCXBG\d+/i.test(file.originalName) ||
                            leadBudgetaries.some(
                              (b) => b.fileId === file.id || file.originalName.startsWith(b.budgetaryId)
                            );
                          const match = leadBudgetaries.find(
                            (b) => b.fileId === file.id || file.originalName.startsWith(b.budgetaryId)
                          );

                          return (
                            <li
                              key={file.id}
                              className="py-4 flex flex-wrap items-center justify-between gap-4 first:pt-0 last:pb-0"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                {isImage ? (
                                  <div
                                    className="relative h-13 w-13 rounded-xl border border-slate-200 overflow-hidden shrink-0 bg-slate-100 flex items-center justify-center cursor-pointer hover:opacity-90 transition group shadow-2xs"
                                    onClick={() => setPreviewFile({ url: fileUrl, previewUrl: inlineUrl, downloadUrl: fileUrl, name: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes })}
                                    title="Click to preview image"
                                  >
                                    <img src={inlineUrl} alt={file.originalName} className="h-full w-full object-cover" />
                                    <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                      <Eye size={16} className="text-white drop-shadow" />
                                    </div>
                                  </div>
                                ) : isPdf ? (
                                  <div
                                    className="h-13 w-13 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 flex flex-col items-center justify-center shrink-0 cursor-pointer hover:bg-rose-100 transition shadow-2xs"
                                    onClick={() => setPreviewFile({ url: fileUrl, previewUrl: inlineUrl, downloadUrl: fileUrl, name: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes })}
                                    title="Click to preview PDF"
                                  >
                                    <FileText size={18} />
                                    <span className="text-[9px] font-bold mt-0.5">PDF</span>
                                  </div>
                                ) : (
                                  <div className="h-13 w-13 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 flex items-center justify-center shrink-0 shadow-2xs">
                                    <FileText size={20} />
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="text-sm font-semibold text-gray-900 truncate">
                                      {file.originalName}
                                    </p>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                      {file.category}
                                    </span>
                                    {match && (
                                      <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                        v{match.version || 1}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-gray-500 mt-1">
                                    {formatFileSize(file.sizeBytes)} · {displayDate(file.createdAt)}
                                    {file.uploadedBy && (
                                      <>
                                        {" "}
                                        · Uploaded by{" "}
                                        <span className="font-medium text-slate-700">
                                          {file.uploadedBy.loginCode} · {file.uploadedBy.displayName || "User"}
                                        </span>
                                      </>
                                    )}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                {isBudgetary && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedBudgetaryForEdit(match || null);
                                      setTargetFileIdForBudgetary(file.id);
                                      setShowBudgetaryModal(true);
                                    }}
                                    className="text-xs font-semibold text-amber-800 hover:text-amber-950 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 hover:bg-amber-100 transition shadow-2xs cursor-pointer"
                                    title="Edit this budgetary, adjust items & replace PDF or save new"
                                  >
                                    <Pencil size={13} className="text-amber-600" />
                                    <span>Edit Budgetary{match ? ` (v${match.version || 1})` : ""}</span>
                                  </button>
                                )}
                                {(isImage || isPdf) && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewFile({ url: fileUrl, previewUrl: inlineUrl, downloadUrl: fileUrl, name: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes })}
                                    className="text-xs font-semibold text-slate-700 hover:text-blue-700 inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 hover:bg-gray-50 transition"
                                  >
                                    <Eye size={13} /> Preview
                                  </button>
                                )}
                                <a
                                  href={fileUrl}
                                  className="text-xs font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 hover:bg-gray-50 transition"
                                >
                                  <Download size={13} /> Download
                                </a>
                                <button
                                  type="button"
                                  onClick={() => void handleArchiveLeadFile(file.id, file.originalName)}
                                  className="text-xs font-semibold text-rose-600 hover:text-rose-800 px-2 py-1.5 hover:bg-rose-50 rounded-lg transition"
                                >
                                  Archive
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-gray-500">No documents or files uploaded yet.</p>
                    )}
                  </div>
                </>
              ) : (
                /* Generic files list */
                <div className="space-y-6">
                  {loadingFiles ? (
                    <p className="text-sm text-gray-500">Loading files…</p>
                  ) : filesError ? (
                    <p className="text-sm text-red-700">{filesError}</p>
                  ) : (
                    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                      <h4 className="text-base font-bold text-gray-900 mb-4">
                        Active Files ({activeFiles.length})
                      </h4>
                      {activeFiles.length > 0 ? (
                        <ul className="divide-y divide-gray-100">
                          {activeFiles.map((file) => {
                            const isImage = file.mimeType.startsWith("image/") || /\.(jpe?g|png|webp|gif|svg)$/i.test(file.originalName);
                            const isPdf = file.mimeType === "application/pdf" || /\.pdf$/i.test(file.originalName);
                            const fileUrl = `/api/employees/${employeeId}/files/${file.id}`;
                            const inlineUrl = `${fileUrl}?inline=true`;

                            return (
                              <li
                                key={file.id}
                                className="py-3 flex items-center justify-between gap-3 first:pt-0 last:pb-0"
                              >
                                <div className="flex items-center gap-3">
                                  {isImage ? (
                                    <div
                                      className="h-10 w-10 rounded-lg border border-slate-200 overflow-hidden shrink-0 bg-slate-100 cursor-pointer"
                                      onClick={() => setPreviewFile({ url: fileUrl, previewUrl: inlineUrl, downloadUrl: fileUrl, name: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes })}
                                    >
                                      <img src={inlineUrl} alt={file.originalName} className="h-full w-full object-cover" />
                                    </div>
                                  ) : isPdf ? (
                                    <div
                                      className="h-10 w-10 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 flex flex-col items-center justify-center shrink-0 cursor-pointer"
                                      onClick={() => setPreviewFile({ url: fileUrl, previewUrl: inlineUrl, downloadUrl: fileUrl, name: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes })}
                                    >
                                      <FileText size={16} />
                                    </div>
                                  ) : (
                                    <div className="h-10 w-10 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 flex items-center justify-center shrink-0">
                                      <FileText size={16} />
                                    </div>
                                  )}
                                  <div>
                                    <p className="text-sm font-medium text-gray-800">
                                      {file.originalName}
                                    </p>
                                    <p className="text-xs text-gray-400 mt-0.5">
                                      {file.category} · {formatFileSize(file.sizeBytes)} ·{" "}
                                      {displayDate(file.createdAt)}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  {(isImage || isPdf) && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewFile({ url: fileUrl, previewUrl: inlineUrl, downloadUrl: fileUrl, name: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes })}
                                      className="text-xs font-semibold text-slate-700 hover:text-blue-700 rounded px-2 py-1 border border-slate-200 hover:bg-slate-50"
                                    >
                                      Preview
                                    </button>
                                  )}
                                  <a
                                    className="text-xs font-semibold text-blue-700 hover:underline"
                                    href={fileUrl}
                                  >
                                    Download
                                  </a>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-sm text-gray-500">No files uploaded.</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════════
              TAB 4: CONTACTS
          ══════════════════════════════════════════════════════════════════════════ */}
          {tab === "contacts" && recordType === "Lead" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
                <div>
                  <h4 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <Users className="h-5 w-5 text-blue-600" />
                    Lead Contacts & Stakeholders
                  </h4>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Link contacts from directory or add new stakeholders for this lead.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLeadContactActionError("");
                    setShowAddLeadContactModal(true);
                  }}
                  className={buttonPrimary + " text-xs"}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Contact
                </button>
              </div>

              {lead?.contacts && lead.contacts.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {lead.contacts.map((lc) => {
                    const cleanPhone = lc.contact.phone ? lc.contact.phone.replace(/\D/g, "") : "";
                    const waDigits = cleanPhone ? (cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone) : "";
                    const waUrl = waDigits ? `https://wa.me/${waDigits}` : null;
                    return (
                      <div
                        key={lc.id}
                        className={`rounded-2xl border bg-white p-4.5 shadow-xs transition-all ${
                          lc.isPrimary
                            ? "border-blue-300 ring-1 ring-blue-200 bg-blue-50/20"
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold text-sm ${
                                lc.isPrimary
                                  ? "bg-blue-600 text-white"
                                  : "bg-gray-100 text-gray-700"
                              }`}
                            >
                              {lc.contact.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-sm text-gray-900">
                                  {lc.contact.name}
                                </span>
                                {lc.isPrimary && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                                    <Star className="h-2.5 w-2.5 fill-blue-800" /> Primary
                                  </span>
                                )}
                              </div>
                              <span className="inline-block mt-0.5 rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 uppercase tracking-wide">
                                {lc.role.replace(/_/g, " ")}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            {!lc.isPrimary && (
                              <button
                                type="button"
                                onClick={() => handleSetPrimaryLeadContact(lc.contactId)}
                                title="Set as primary contact"
                                className="rounded-lg p-1.5 text-xs text-gray-500 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                              >
                                <Star className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveLeadContact(lc.contactId, lc.contact.name)}
                              title="Remove contact from lead"
                              className="rounded-lg p-1.5 text-xs text-gray-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3.5 space-y-2 border-t border-gray-100 pt-3 text-xs text-gray-600">
                          {lc.contact.phone ? (
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-gray-700 font-medium">
                                <Phone className="h-3.5 w-3.5 text-gray-400" />
                                {lc.contact.phone}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={`tel:${lc.contact.phone}`}
                                  className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                                >
                                  Call
                                </a>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                                  >
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            </div>
                          ) : (
                            <p className="text-gray-400 italic">No phone number</p>
                          )}

                          {lc.contact.email && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 truncate text-gray-700 font-medium">
                                <Mail className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                <span className="truncate">{lc.contact.email}</span>
                              </span>
                              <a
                                href={`mailto:${lc.contact.email}`}
                                className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-200 transition-colors"
                              >
                                Email
                              </a>
                            </div>
                          )}

                          {lc.contact.city && (
                            <p className="flex items-center gap-1.5 text-gray-500">
                              <MapPin className="h-3.5 w-3.5 text-gray-400" />
                              {lc.contact.city}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 mb-3">
                    <UserPlus className="h-6 w-6" />
                  </div>
                  <h5 className="font-bold text-gray-900">No contacts linked to this lead</h5>
                  <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
                    Add or link contacts to maintain communication history, phone numbers, and WhatsApp links.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLeadContactActionError("");
                      setShowAddLeadContactModal(true);
                    }}
                    className={buttonPrimary + " text-xs"}
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Contact
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════════
              TAB 5: FORM SUBMISSION (If available)
          ══════════════════════════════════════════════════════════════════════════ */}
          {tab === "submission" && recordType === "Lead" && (
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
              <h4 className="text-base font-bold text-gray-900">Inbound Form Submissions</h4>
              {lead?.submissions && lead.submissions.length > 0 ? (
                <div className="space-y-4">
                  {lead.submissions.map((sub) => (
                    <div key={sub.id} className="rounded-xl border border-gray-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-gray-800">
                          Provider: {sub.provider}
                        </span>
                        <span className="text-xs text-gray-400">
                          Received: {displayDateTime(sub.receivedAt)}
                        </span>
                      </div>
                      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div>
                          <dt className="text-gray-400">Submitted Name</dt>
                          <dd className="font-medium text-gray-900">{sub.submittedName || "—"}</dd>
                        </div>
                        <div>
                          <dt className="text-gray-400">Submitted Phone</dt>
                          <dd className="font-medium text-gray-900">{sub.submittedPhone || "—"}</dd>
                        </div>
                        <div>
                          <dt className="text-gray-400">Submitted Email</dt>
                          <dd className="font-medium text-gray-900">{sub.submittedEmail || "—"}</dd>
                        </div>
                      </dl>
                      {sub.rawPayload != null && (
                        <div>
                          <span className="text-xs font-bold uppercase text-gray-400 block mb-1">
                            Raw Payload
                          </span>
                          <pre className="rounded-xl bg-gray-900 p-3 text-xs text-emerald-400 overflow-x-auto">
                            {JSON.stringify(sub.rawPayload, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">No inbound form submissions attached.</p>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════════
              TAB 6: AUDIT HISTORY
          ══════════════════════════════════════════════════════════════════════════ */}
          {tab === "audit" && (
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
              <h4 className="text-base font-bold text-gray-900">
                {recordType === "AuditLog"
                  ? `Related ${effectiveAuditTargetType || "Target"} Activity History`
                  : "Security Audit Trail"}
              </h4>
              {loadingAudit ? (
                <p className="text-sm text-gray-500">Loading audit history…</p>
              ) : auditError ? (
                <p className="text-sm text-red-700">{auditError}</p>
              ) : audit.length > 0 ? (
                <div className="space-y-3">
                  {audit.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-gray-100 bg-gray-50 p-4 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-gray-900">{item.action}</span>
                        <span className="text-gray-400">{displayDateTime(item.createdAt)}</span>
                      </div>
                      <p className="text-gray-700">{item.summary}</p>
                      {item.actor && (
                        <p className="text-gray-500 flex items-center gap-1">
                          <User size={12} />
                          Actor: <span className="font-mono text-blue-600 font-semibold">{item.actor.loginCode}</span> · {item.actor.displayName || "User"}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">
                  {recordType === "AuditLog"
                    ? `No additional history recorded for this ${effectiveAuditTargetType || "target"}.`
                    : "No audit records found."}
                </p>
              )}
            </div>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            MODAL 1: LOG FOLLOW-UP (Replaces update status)
        ══════════════════════════════════════════════════════════════════════════ */}
        {showLogFollowUpModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleLogFollowUpSubmit}
              className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <MessageSquare size={16} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {logFollowUpCompletedId ? "Complete & Log Follow-up" : "Log Follow-up Activity"}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Record what happened, time of follow-up, and update status
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLogFollowUpModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              {logFollowUpCompletedTaskNote && (
                <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-800">
                  <span className="font-semibold">Fulfilling scheduled task:</span>{" "}
                  {logFollowUpCompletedTaskNote}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Time of Follow-up *
                  </label>
                  <input
                    type="datetime-local"
                    className={inputClass}
                    value={logFollowUpTime}
                    onChange={(e) => setLogFollowUpTime(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Follow-up Type *
                  </label>
                  <select
                    className={inputClass}
                    value={logFollowUpType}
                    onChange={(e) => setLogFollowUpType(e.target.value)}
                    required
                  >
                    {FOLLOW_UP_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  What Happened & Remarks *
                </label>
                <textarea
                  rows={4}
                  className={inputClass}
                  placeholder="Describe the conversation, client requirements, outcomes, and agreements…"
                  value={logFollowUpWhatHappened}
                  onChange={(e) => setLogFollowUpWhatHappened(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Lead Status (Optional Update)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Current: {LEAD_STATUS_OPTIONS.find((s) => s.value === lead?.status)?.label || lead?.status?.replace(/_/g, " ") || "New Lead"}
                  </span>
                </div>
                <select
                  className={inputClass}
                  value={logFollowUpStatus}
                  onChange={(e) => setLogFollowUpStatus(e.target.value)}
                >
                  {LEAD_STATUS_OPTIONS.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowLogFollowUpModal(false)}
                  className={buttonSecondary}
                  disabled={submittingLogFollowUp}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={buttonPrimary}
                  disabled={submittingLogFollowUp}
                >
                  {submittingLogFollowUp ? "Saving…" : "Save Follow-up"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            MODAL 2: SCHEDULE NEXT FOLLOW-UP
        ══════════════════════════════════════════════════════════════════════════ */}
        {showScheduleFollowUpModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleScheduleFollowUpSubmit}
              className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                    <Clock size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Schedule Next Follow-up</h3>
                    <p className="text-xs text-slate-500">
                      Specify when, why, and who is responsible for the follow-up
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowScheduleFollowUpModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Why (Follow-up Task & Purpose) *
                </label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="e.g. Call client to verify facade lighting sample and venue date"
                  value={scheduleFollowUpWhy}
                  onChange={(e) => setScheduleFollowUpWhy(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    When (Due Date & Time)
                  </label>
                  <div className="flex gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 1);
                        d.setHours(11, 0, 0, 0);
                        setScheduleFollowUpDue(toLocalDatetimeString(d));
                      }}
                      className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 hover:bg-slate-200"
                    >
                      Tomorrow 11 AM
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 3);
                        d.setHours(15, 0, 0, 0);
                        setScheduleFollowUpDue(toLocalDatetimeString(d));
                      }}
                      className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 hover:bg-slate-200"
                    >
                      In 3 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 7);
                        d.setHours(11, 0, 0, 0);
                        setScheduleFollowUpDue(toLocalDatetimeString(d));
                      }}
                      className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 hover:bg-slate-200"
                    >
                      Next Week
                    </button>
                  </div>
                </div>
                <input
                  type="datetime-local"
                  className={inputClass}
                  value={scheduleFollowUpDue}
                  onChange={(e) => setScheduleFollowUpDue(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Who (Assign Task To)
                </label>
                <select
                  className={inputClass}
                  value={scheduleFollowUpWho}
                  onChange={(e) => setScheduleFollowUpWho(e.target.value)}
                >
                  <option value="">— Unassigned (or Lead Assignee) —</option>
                  {teamAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.loginCode} · {acc.displayName || "User"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowScheduleFollowUpModal(false)}
                  className={buttonSecondary}
                  disabled={submittingScheduleFollowUp}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={buttonPrimary}
                  disabled={submittingScheduleFollowUp}
                >
                  {submittingScheduleFollowUp ? "Scheduling…" : "Schedule Follow-up"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            MODAL 3: ASSIGN LEAD
        ══════════════════════════════════════════════════════════════════════════ */}
        {showAssignModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleAssignModalSubmit}
              className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
                    <UserCheck size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Assign Lead</h3>
                    <p className="text-xs text-slate-500">
                      Assign sales representative & internal instructions
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Assign To Team Member
                </label>
                <select
                  className={inputClass}
                  value={assignModalWho}
                  onChange={(e) => setAssignModalWho(e.target.value)}
                >
                  <option value="">— Unassigned —</option>
                  {teamAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.loginCode} · {acc.displayName || "User"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Internal Instructions / Management Notes
                </label>
                <textarea
                  rows={4}
                  className={inputClass}
                  placeholder="Add instructions, client priority, or handover notes…"
                  value={assignModalNote}
                  onChange={(e) => setAssignModalNote(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className={buttonSecondary}
                  disabled={submittingAssign}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={buttonPrimary}
                  disabled={submittingAssign}
                >
                  {submittingAssign ? "Saving…" : "Save Assignment"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            MODAL 4: SCHEDULE MEETING / SITE VISIT
        ══════════════════════════════════════════════════════════════════════════ */}
        {showMeetingModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleScheduleMeetingSubmit}
              className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-100 text-purple-800">
                    <Calendar size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Schedule Meeting / Site Visit</h3>
                    <p className="text-xs text-slate-500">Plan consultation, client demo, or site inspection</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMeetingModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Meeting Title *
                  </label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. Facade Inspection / Budget Finalization"
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Starts At *
                  </label>
                  <input
                    type="datetime-local"
                    className={inputClass}
                    value={meetingStartsAt}
                    onChange={(e) => setMeetingStartsAt(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Ends At
                  </label>
                  <input
                    type="datetime-local"
                    className={inputClass}
                    value={meetingEndsAt}
                    onChange={(e) => setMeetingEndsAt(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Location / Venue
                  </label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. Client Site / Office"
                    value={meetingLocation}
                    onChange={(e) => setMeetingLocation(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Online Meeting Link
                  </label>
                  <input
                    type="url"
                    className={inputClass}
                    placeholder="e.g. https://meet.google.com/..."
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Agenda / Discussion Points
                  </label>
                  <textarea
                    rows={2}
                    className={inputClass}
                    placeholder="Key requirements, quotation review, technical inspection…"
                    value={meetingDescription}
                    onChange={(e) => setMeetingDescription(e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Invite Team Members
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {teamAccounts.map((acc) => {
                      const selected = meetingAttendees.includes(acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => {
                            setMeetingAttendees((prev) =>
                              selected ? prev.filter((id) => id !== acc.id) : [...prev, acc.id]
                            );
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            selected
                              ? "border-purple-600 bg-purple-50 text-purple-900 font-semibold"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {selected ? "✓ " : "+ "}
                          {acc.loginCode} · {acc.displayName || "User"}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowMeetingModal(false)}
                  className={buttonSecondary}
                  disabled={schedulingMeeting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={buttonPrimary}
                  disabled={schedulingMeeting}
                >
                  {schedulingMeeting ? "Scheduling…" : "Schedule Meeting"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            MODAL 6: SEND PROFILE (WhatsApp Flow)
        ══════════════════════════════════════════════════════════════════════════ */}
        {showProfileModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Send size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Send Company Profile</h3>
                    <p className="text-xs text-slate-500">
                      Redirects to WhatsApp, then confirms profile delivery
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Client Info */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Client / Lead Name:</span>
                  <span className="font-semibold text-slate-900">{lead?.name || title}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Target Phone:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {lead?.phone || "No phone registered"}
                  </span>
                </div>
                {lead?.eventType && (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Event Requirement:</span>
                    <span className="font-medium text-slate-700">{lead.eventType}</span>
                  </div>
                )}
              </div>

              {/* Step 1: Open WhatsApp Button */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Step 1: Open WhatsApp
                </label>
                {lead?.phone ? (
                  <a
                    href={getWhatsAppLink(lead.phone, lead.name, lead.eventType)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 transition"
                  >
                    <Phone size={16} />
                    <span>Open WhatsApp with {lead.phone}</span>
                    <ExternalLink size={14} className="opacity-80" />
                  </a>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    ⚠️ No phone number saved on this lead. Please add a phone number in Lead Info first.
                  </div>
                )}
                <p className="text-[11px] text-slate-400">
                  Opens a chat window with a pre-filled greeting. You can attach your catalog / profile document there.
                </p>
              </div>

              {/* Step 2: Confirmation & Remarks */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Step 2: Confirmation & Remarks
                </label>
                <textarea
                  rows={2}
                  className={inputClass}
                  placeholder="Optional remarks (e.g. Sent PDF catalog and portfolio link)…"
                  value={profileRemarks}
                  onChange={(e) => setProfileRemarks(e.target.value)}
                />

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowProfileModal(false)}
                    className={buttonSecondary}
                    disabled={submittingProfile}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendProfileConfirm()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-emerald-800 transition"
                    disabled={submittingProfile}
                  >
                    <CheckCircle2 size={14} />
                    {submittingProfile ? "Recording…" : "Confirm Profile Sent"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Budgetary Builder Modal */}
        <BudgetaryBuilderModal
          open={showBudgetaryModal}
          lead={lead}
          initialBudgetary={selectedBudgetaryForEdit}
          targetFileId={targetFileIdForBudgetary}
          onClose={() => {
            setShowBudgetaryModal(false);
            setSelectedBudgetaryForEdit(null);
            setTargetFileIdForBudgetary(null);
          }}
          onSuccess={() => {
            setShowBudgetaryModal(false);
            setSelectedBudgetaryForEdit(null);
            setTargetFileIdForBudgetary(null);
            setTab("files");
            void loadLead();
            if (onRecordUpdated) onRecordUpdated();
          }}
        />
        {/* ══════════════════════════════════════════════════════════════════════════
            FILE PREVIEW MODAL (Image Lightbox & PDF Viewer)
        ══════════════════════════════════════════════════════════════════════════ */}
        {previewFile && (
          <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText size={18} className="text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {previewFile.name}
                    </h3>
                    {previewFile.sizeBytes && (
                      <p className="text-xs text-slate-400">
                        {formatFileSize(previewFile.sizeBytes)} · {previewFile.mimeType}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={previewFile.downloadUrl || previewFile.url}
                    download={previewFile.name}
                    className={buttonSecondary}
                  >
                    <Download size={14} /> Download
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewFile(null)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-900/5 min-h-[400px]">
                {previewFile.mimeType.startsWith("image/") || /\.(jpe?g|png|webp|gif|svg)$/i.test(previewFile.name) ? (
                  <img
                    src={previewFile.previewUrl || previewFile.url}
                    alt={previewFile.name}
                    className="max-h-[75vh] max-w-full rounded-xl object-contain shadow-md"
                  />
                ) : previewFile.mimeType === "application/pdf" || /\.pdf$/i.test(previewFile.name) ? (
                  <iframe
                    src={previewFile.previewUrl || previewFile.url}
                    title={previewFile.name}
                    className="w-full h-[75vh] rounded-xl border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="text-center p-8">
                    <FileText size={48} className="mx-auto text-slate-400 mb-3" />
                    <p className="text-sm font-semibold text-slate-700">Preview not supported for this file format</p>
                    <p className="text-xs text-slate-500 mt-1">Please download the file to view it locally.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            ADD CONTACT TO LEAD MODAL
        ══════════════════════════════════════════════════════════════════════════ */}
        {showAddLeadContactModal && (
          <div
            className="fixed inset-0 z-70 overflow-y-auto bg-gray-950/60 p-3 sm:p-5 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-gray-900">Add Contact to Lead</h3>
                  <p className="text-xs text-gray-500">
                    Link an existing contact from directory or create a new contact
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddLeadContactModal(false)}
                  className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {leadContactActionError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {leadContactActionError}
                </div>
              )}

              {/* Mode switcher */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-gray-100 p-1">
                <button
                  type="button"
                  onClick={() => setLeadContactMode("directory")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                    leadContactMode === "directory"
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <Search className="h-3.5 w-3.5" /> Search Existing Contact
                </button>
                <button
                  type="button"
                  onClick={() => setLeadContactMode("new")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                    leadContactMode === "new"
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" /> Add New Contact
                </button>
              </div>

              <form onSubmit={handleAddLeadContact} className="space-y-4">
                {leadContactMode === "directory" ? (
                  <div className="space-y-3">
                    {selectedDirectoryContact ? (
                      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                            {selectedDirectoryContact.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-bold text-blue-950">{selectedDirectoryContact.name}</p>
                              <span className="rounded bg-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                Selected
                              </span>
                            </div>
                            <p className="text-[11px] text-blue-700">
                              {[selectedDirectoryContact.phone, selectedDirectoryContact.email, selectedDirectoryContact.city]
                                .filter(Boolean)
                                .join(" · ") || "No additional contact details"}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedDirectoryContact(null)}
                          className="rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className={labelClass}>Search Contact Directory</label>
                          <div className="relative">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                            <input
                              type="text"
                              value={contactSearchQuery}
                              onChange={(e) => setContactSearchQuery(e.target.value)}
                              placeholder="Search by name, phone, or email..."
                              className={inputClass + " pl-9 text-xs"}
                              autoFocus
                            />
                          </div>
                        </div>

                        <div className="max-h-52 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-gray-50/50">
                          {isSearchingContacts ? (
                            <p className="p-4 text-center text-xs text-gray-500">Searching contacts...</p>
                          ) : contactSearchResults.length > 0 ? (
                            contactSearchResults.map((c) => (
                              <div
                                key={c.id}
                                onClick={() => setSelectedDirectoryContact(c)}
                                className="p-3 cursor-pointer flex items-center justify-between text-xs transition-colors hover:bg-blue-50/60"
                              >
                                <div>
                                  <p className="font-bold text-gray-900">{c.name}</p>
                                  <p className="text-[11px] text-gray-500">
                                    {[c.phone, c.email, c.city].filter(Boolean).join(" · ") || "No details"}
                                  </p>
                                </div>
                                <span className="text-[11px] font-semibold text-blue-600 hover:underline">
                                  Select →
                                </span>
                              </div>
                            ))
                          ) : (
                            <p className="p-4 text-center text-xs text-gray-500">
                              {contactSearchQuery ? "No matching contacts found." : "No contacts in directory."}
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className={labelClass}>Full Name *</label>
                      <input
                        type="text"
                        required
                        value={newContactName}
                        onChange={(e) => setNewContactName(e.target.value)}
                        placeholder="e.g. Ramesh Patel"
                        className={inputClass + " text-xs"}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelClass}>Phone</label>
                        <input
                          type="text"
                          value={newContactPhone}
                          onChange={(e) => setNewContactPhone(e.target.value)}
                          placeholder="10-digit number"
                          className={inputClass + " text-xs"}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Email</label>
                        <input
                          type="email"
                          value={newContactEmail}
                          onChange={(e) => setNewContactEmail(e.target.value)}
                          placeholder="name@example.com"
                          className={inputClass + " text-xs"}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Role & Primary config */}
                <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-3">
                  <div>
                    <label className={labelClass}>Role on Lead</label>
                    <select
                      value={newContactRole}
                      onChange={(e) => setNewContactRole(e.target.value)}
                      className={inputClass + " text-xs"}
                    >
                      <option value="PRIMARY">Primary Contact</option>
                      <option value="CLIENT">Client</option>
                      <option value="BUILDING_OWNER">Building Owner</option>
                      <option value="EVENT_PLANNER">Event Planner</option>
                      <option value="CONTRACTOR">Contractor</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newContactIsPrimary}
                        onChange={(e) => setNewContactIsPrimary(e.target.checked)}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      Mark as Primary Contact
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddLeadContactModal(false);
                      setSelectedDirectoryContact(null);
                      setContactSearchQuery("");
                    }}
                    className={buttonGhost + " text-xs"}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingLeadContact || (leadContactMode === "directory" && !selectedDirectoryContact)}
                    className={buttonPrimary + " text-xs"}
                  >
                    {savingLeadContact
                      ? "Saving..."
                      : leadContactMode === "directory"
                      ? "Add Existing Contact"
                      : "Create & Add Contact"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
