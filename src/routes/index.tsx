import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileText,
  HeartPulse,
  History,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { canAccessSection, canViewPatientHistory, getSectionsForRole, type PortalSection } from "@/lib/clinic-access";
import { ApiError, isMockMode } from "@/services/api";
import { getCurrentSession, loginWithCredentials, loginWithDemoRole, logout } from "@/services/auth";
import {
  cancelAppointment,
  createAppointment,
  getAppointmentsForUser,
  updateAppointment,
  type AppointmentDraft,
} from "@/services/appointments";
import { getAuditLogs, recordAuditEvent } from "@/services/audit";
import { createVisitNote, getMyVisitNotes, getPatientVisitNotes, updateVisitNote } from "@/services/notes";
import { createUser, deleteUser, getDoctors, getPatients, getUsers, updateUser, type UserDraft } from "@/services/users";
import type { Appointment, AppointmentStatus, AuditAction, AuditLog, ClinicRole, User, VisitNote } from "@/types/clinic";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Clinic Portal | Appointments and healthcare records" },
      {
        name: "description",
        content: "Manage clinic appointments, patient care, and compliance records in one secure workspace.",
      },
      { property: "og:title", content: "Clinic Portal | Appointments and healthcare records" },
      {
        property: "og:description",
        content: "Manage clinic appointments, patient care, and compliance records in one secure workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClinicPortal,
});

const roleLabels: Record<ClinicRole, string> = {
  PATIENT: "Patient",
  DOCTOR: "Doctor",
  RECEPTIONIST: "Receptionist",
  ADMIN: "Admin",
};

const roleIcons: Record<ClinicRole, LucideIcon> = {
  PATIENT: HeartPulse,
  DOCTOR: Stethoscope,
  RECEPTIONIST: ClipboardList,
  ADMIN: ShieldCheck,
};

const sectionLabels: Record<PortalSection, string> = {
  overview: "Overview",
  appointments: "My appointments",
  history: "Clinical history",
  schedule: "My schedule",
  patients: "Patient history",
  queue: "Clinic queue",
  users: "User management",
  audit: "Audit log",
};

const sectionIcons: Record<PortalSection, LucideIcon> = {
  overview: LayoutDashboard,
  appointments: CalendarDays,
  history: History,
  schedule: CalendarDays,
  patients: Users,
  queue: ClipboardList,
  users: Users,
  audit: ShieldCheck,
};

const appointmentStatusLabels: Record<AppointmentStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const statusClassNames: Record<AppointmentStatus, string> = {
  PENDING: "status-pending",
  CONFIRMED: "status-confirmed",
  COMPLETED: "status-completed",
  CANCELLED: "status-cancelled",
};

const auditActions: AuditAction[] = [
  "VIEWED_NOTE",
  "CREATED_NOTE",
  "UPDATED_NOTE",
  "CONFIRMED_APPOINTMENT",
  "COMPLETED_APPOINTMENT",
  "RESCHEDULED_APPOINTMENT",
  "CANCELLED_APPOINTMENT",
  "CREATED_APPOINTMENT",
  "UPDATED_USER",
  "DELETED_USER",
];

function displayError(error: unknown): void {
  const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
  if (error instanceof ApiError && error.status === 403) {
    toast.error("Restricted information", { description: message });
    return;
  }
  toast.error("Action could not be completed", { description: message });
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatExactTimestamp(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function toLocalDateTime(value: string): string {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function BrandMark({ size = "regular" }: { size?: "regular" | "small" }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground ${size === "small" ? "size-9" : "size-11"}`}
      aria-hidden="true"
    >
      <Activity className={size === "small" ? "size-5" : "size-6"} strokeWidth={2.2} />
    </div>
  );
}

function RoleAvatar({ user, compact = false }: { user: User; compact?: boolean }) {
  const Icon = roleIcons[user.role];
  return (
    <div className={`flex shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground ${compact ? "size-9" : "size-11"}`}>
      <span className="text-xs font-semibold" aria-hidden="true">{initials(user.name)}</span>
      <Icon className="sr-only" aria-hidden="true" />
    </div>
  );
}

function StatusPill({ status }: { status: AppointmentStatus }) {
  return (
    <Badge className={`border-transparent font-medium ${statusClassNames[status]}`}>
      <span className="mr-1.5 size-1.5 rounded-full bg-current" aria-hidden="true" />
      {appointmentStatusLabels[status]}
    </Badge>
  );
}

function ClinicPortal() {
  const [session, setSession] = useState<ReturnType<typeof getCurrentSession>>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [currentSection, setCurrentSection] = useState<PortalSection>("overview");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clinicalNotes, setClinicalNotes] = useState<VisitNote[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [patients, setPatients] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [appointmentQuery, setAppointmentQuery] = useState("");
  const [appointmentStatusFilter, setAppointmentStatusFilter] = useState("ALL");
  const [auditQuery, setAuditQuery] = useState("");
  const [auditRoleFilter, setAuditRoleFilter] = useState("ALL");
  const [auditActionFilter, setAuditActionFilter] = useState("ALL");
  const [patientQuery, setPatientQuery] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [selectedPatientNotes, setSelectedPatientNotes] = useState<VisitNote[]>([]);
  const [appointmentDialogOpen, setAppointmentDialogOpen] = useState(false);
  const [appointmentEditId, setAppointmentEditId] = useState<string | null>(null);
  const [appointmentForm, setAppointmentForm] = useState<AppointmentDraft>({
    patientId: "",
    doctorId: "",
    dateTime: "",
    reason: "",
  });
  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
  const [noteAppointment, setNoteAppointment] = useState<Appointment | null>(null);
  const [noteForm, setNoteForm] = useState({ diagnosis: "", clinicalNotes: "", prescription: "" });
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState<UserDraft>({ name: "", email: "", role: "PATIENT" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSession(getCurrentSession());
    setSessionReady(true);
  }, []);

  const activeUser = session?.user;

  useEffect(() => {
    if (!activeUser) {
      setAppointments([]);
      setClinicalNotes([]);
      setUsers([]);
      setDoctors([]);
      setPatients([]);
      setAuditLogs([]);
      setDataLoading(false);
      return;
    }

    let active = true;
    setDataLoading(true);
    setAppointments([]);
    setClinicalNotes([]);
    setUsers([]);
    setDoctors([]);
    setPatients([]);
    setAuditLogs([]);

    const loadRoleData = async () => {
      try {
        const nextAppointments = await getAppointmentsForUser(activeUser);
        if (!active) return;
        setAppointments(nextAppointments);

        if (activeUser.role === "PATIENT") {
          const [nextDoctors, nextNotes] = await Promise.all([getDoctors(), getMyVisitNotes()]);
          if (!active) return;
          setDoctors(nextDoctors);
          setClinicalNotes(nextNotes.filter((note) => note.patientId === activeUser.id));
        } else if (activeUser.role === "RECEPTIONIST") {
          const [nextDoctors, nextPatients] = await Promise.all([getDoctors(), getPatients()]);
          if (!active) return;
          setDoctors(nextDoctors);
          setPatients(nextPatients);
        } else if (activeUser.role === "ADMIN") {
          const [nextUsers, nextAuditLogs] = await Promise.all([getUsers(), getAuditLogs()]);
          if (!active) return;
          setUsers(nextUsers);
          setAuditLogs(nextAuditLogs);
        }
      } catch (error) {
        if (active) displayError(error);
      } finally {
        if (active) setDataLoading(false);
      }
    };

    void loadRoleData();
    return () => {
      active = false;
    };
  }, [activeUser?.id, activeUser?.role]);

  useEffect(() => {
    if (activeUser?.role !== "ADMIN" || currentSection !== "audit") return;
    let active = true;
    void getAuditLogs()
      .then((nextLogs) => {
        if (active) setAuditLogs(nextLogs);
      })
      .catch(displayError);
    return () => {
      active = false;
    };
  }, [activeUser?.role, currentSection]);

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter(
          (appointment) =>
            appointment.status === "PENDING" || appointment.status === "CONFIRMED",
        )
        .filter((appointment) => new Date(appointment.dateTime).getTime() >= Date.now())
        .sort((first, second) => first.dateTime.localeCompare(second.dateTime)),
    [appointments],
  );

  const assignedPatients = useMemo(() => {
    if (activeUser?.role !== "DOCTOR") return [];
    const byId = new Map<string, { id: string; name: string; appointments: Appointment[] }>();
    for (const appointment of appointments) {
      const current = byId.get(appointment.patientId);
      if (current) current.appointments.push(appointment);
      else {
        byId.set(appointment.patientId, {
          id: appointment.patientId,
          name: appointment.patientName,
          appointments: [appointment],
        });
      }
    }
    return [...byId.values()];
  }, [activeUser?.role, appointments]);

  const signIn = async (email: string, password: string) => {
    setSaving(true);
    try {
      const nextSession = await loginWithCredentials(email, password);
      setCurrentSection("overview");
      setSession(nextSession);
      toast.success(`Welcome, ${nextSession.user.name.split(" ")[0]}.`);
    } catch (error) {
      displayError(error);
    } finally {
      setSaving(false);
    }
  };

  const enterDemo = (role: ClinicRole) => {
    try {
      const nextSession = loginWithDemoRole(role);
      setCurrentSection("overview");
      setSession(nextSession);
      toast.success(`${roleLabels[role]} demo opened.`);
    } catch (error) {
      displayError(error);
    }
  };

  const signOut = () => {
    logout();
    setSession(null);
    setCurrentSection("overview");
    setSelectedPatientId(null);
    setSelectedPatientNotes([]);
    toast.success("You are signed out.");
  };

  const startNewAppointment = () => {
    if (!activeUser) return;
    setAppointmentEditId(null);
    setAppointmentForm({
      patientId: activeUser.role === "PATIENT" ? activeUser.id : "",
      doctorId: "",
      dateTime: "",
      reason: "",
    });
    setAppointmentDialogOpen(true);
  };

  const startReschedule = (appointment: Appointment) => {
    setAppointmentEditId(appointment.id);
    setAppointmentForm({
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      dateTime: toLocalDateTime(appointment.dateTime),
      reason: appointment.reason,
    });
    setAppointmentDialogOpen(true);
  };

  const submitAppointment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeUser) return;
    setSaving(true);
    try {
      if (appointmentEditId) {
        const updated = await updateAppointment(
          appointmentEditId,
          { dateTime: appointmentForm.dateTime, reason: appointmentForm.reason },
          activeUser,
        );
        setAppointments((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        toast.success("Appointment updated.");
      } else {
        const draft = {
          ...appointmentForm,
          patientId: activeUser.role === "PATIENT" ? activeUser.id : appointmentForm.patientId,
        };
        const created = await createAppointment(draft, activeUser);
        setAppointments((current) => [created, ...current]);
        toast.success(activeUser.role === "PATIENT" ? "Appointment request sent." : "Appointment booked.");
      }
      setAppointmentDialogOpen(false);
    } catch (error) {
      displayError(error);
    } finally {
      setSaving(false);
    }
  };

  const changeAppointmentStatus = async (appointment: Appointment, status: AppointmentStatus) => {
    if (!activeUser) return;
    try {
      const updated = await updateAppointment(appointment.id, { status }, activeUser);
      setAppointments((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(status === "CONFIRMED" ? "Appointment confirmed." : "Appointment completed.");
    } catch (error) {
      displayError(error);
    }
  };

  const cancelPatientAppointment = async (appointment: Appointment) => {
    if (!activeUser || activeUser.role !== "PATIENT" || appointment.status !== "PENDING") return;
    try {
      const updated = await cancelAppointment(appointment.id, activeUser);
      setAppointments((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success("Appointment request cancelled.");
    } catch (error) {
      displayError(error);
    }
  };

  const openClinicalNote = async (appointment: Appointment) => {
    if (!activeUser || activeUser.role !== "DOCTOR") return;
    try {
      const notes = await getPatientVisitNotes(appointment.patientId, activeUser, appointments);
      setClinicalNotes((current) => [
        ...current.filter((note) => note.patientId !== appointment.patientId),
        ...notes,
      ]);
      const existing = notes.find((note) => note.appointmentId === appointment.id);
      setNoteAppointment(appointment);
      setNoteForm({
        diagnosis: existing?.diagnosis ?? "",
        clinicalNotes: existing?.clinicalNotes ?? "",
        prescription: existing?.prescription ?? "",
      });
      setSelectedPatientId(appointment.patientId);
      setNoteDialogOpen(true);
    } catch (error) {
      displayError(error);
    }
  };

  const saveClinicalNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeUser || activeUser.role !== "DOCTOR" || !noteAppointment) return;
    setSaving(true);
    try {
      const existing = clinicalNotes.find((note) => note.appointmentId === noteAppointment.id);
      const draft = {
        appointmentId: noteAppointment.id,
        patientId: noteAppointment.patientId,
        doctorId: activeUser.id,
        diagnosis: noteForm.diagnosis,
        clinicalNotes: noteForm.clinicalNotes,
        prescription: noteForm.prescription,
      };
      const savedNote = existing
        ? await updateVisitNote(existing.id, draft, activeUser)
        : await createVisitNote(draft, activeUser);
      const completedAppointment =
        noteAppointment.status === "COMPLETED"
          ? noteAppointment
          : await updateAppointment(noteAppointment.id, { status: "COMPLETED" }, activeUser);
      setClinicalNotes((current) => [
        savedNote,
        ...current.filter((note) => note.id !== savedNote.id),
      ]);
      setAppointments((current) =>
        current.map((item) => (item.id === completedAppointment.id ? completedAppointment : item)),
      );
      setNoteDialogOpen(false);
      toast.success(existing ? "Clinical note updated." : "Clinical note saved; visit completed.");
    } catch (error) {
      displayError(error);
    } finally {
      setSaving(false);
    }
  };

  const openPatientHistory = async (patientId: string) => {
    if (!activeUser || activeUser.role !== "DOCTOR") return;
    if (!canViewPatientHistory(activeUser.role, activeUser.id, patientId, appointments)) {
      toast.error("Patient history is restricted to your assigned patients.");
      return;
    }
    try {
      const notes = await getPatientVisitNotes(patientId, activeUser, appointments);
      setSelectedPatientId(patientId);
      setSelectedPatientNotes(notes);
    } catch (error) {
      displayError(error);
    }
  };

  const beginUserEdit = (user?: User) => {
    setEditingUser(user ?? null);
    setUserForm(user ? { name: user.name, email: user.email, role: user.role } : { name: "", email: "", role: "PATIENT" });
    setUserDialogOpen(true);
  };

  const submitUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeUser || activeUser.role !== "ADMIN") return;
    setSaving(true);
    try {
      const updated = editingUser
        ? await updateUser(editingUser.id, userForm, activeUser)
        : await createUser(userForm, activeUser);
      setUsers((current) =>
        editingUser
          ? current.map((user) => (user.id === updated.id ? updated : user))
          : [updated, ...current],
      );
      setUserDialogOpen(false);
      toast.success(editingUser ? "User updated." : "User created.");
    } catch (error) {
      displayError(error);
    } finally {
      setSaving(false);
    }
  };

  const removeUser = async (user: User) => {
    if (!activeUser || activeUser.role !== "ADMIN") return;
    if (user.id === activeUser.id) {
      toast.error("You cannot remove your own admin account.");
      return;
    }
    if (!window.confirm(`Remove ${user.name} from the clinic?`)) return;
    try {
      await deleteUser(user.id, activeUser);
      setUsers((current) => current.filter((entry) => entry.id !== user.id));
      toast.success("User removed.");
    } catch (error) {
      displayError(error);
    }
  };

  if (!sessionReady) {
    return <LoadingScreen label="Preparing your clinic workspace" />;
  }

  if (!session || !activeUser) {
    return <LoginScreen onSignIn={signIn} onDemo={enterDemo} saving={saving} />;
  }

  const visibleSections = getSectionsForRole(activeUser.role);
  const selectedPatientName =
    assignedPatients.find((patient) => patient.id === selectedPatientId)?.name ?? "Patient";
  const matchingAppointments = appointments.filter((appointment) => {
    const search = appointmentQuery.trim().toLowerCase();
    const searchMatch =
      !search ||
      appointment.patientName.toLowerCase().includes(search) ||
      appointment.doctorName.toLowerCase().includes(search) ||
      appointment.reason.toLowerCase().includes(search);
    const statusMatch = appointmentStatusFilter === "ALL" || appointment.status === appointmentStatusFilter;
    return searchMatch && statusMatch;
  });

  const sectionContent: Record<PortalSection, ReactNode> = {
    overview: (
      <OverviewPanel
        user={activeUser}
        appointments={appointments}
        upcomingAppointments={upcomingAppointments}
        usersCount={users.length}
        onOpenSection={setCurrentSection}
        onBook={startNewAppointment}
        isLoading={dataLoading}
      />
    ),
    appointments: (
      <AppointmentPanel
        role={activeUser.role}
        title="My appointments"
        description="Your upcoming and past visits, in one place."
        appointments={matchingAppointments}
        search={appointmentQuery}
        statusFilter={appointmentStatusFilter}
        onSearch={setAppointmentQuery}
        onStatusFilter={setAppointmentStatusFilter}
        onCreate={startNewAppointment}
        onCancel={cancelPatientAppointment}
        isLoading={dataLoading}
      />
    ),
    history: <ClinicalHistoryPanel notes={clinicalNotes} appointments={appointments} isLoading={dataLoading} />,
    schedule: (
      <AppointmentPanel
        role={activeUser.role}
        title="My schedule"
        description="Appointments assigned to your care. Open a visit to review history or write a note."
        appointments={matchingAppointments}
        search={appointmentQuery}
        statusFilter={appointmentStatusFilter}
        onSearch={setAppointmentQuery}
        onStatusFilter={setAppointmentStatusFilter}
        onOpenNote={openClinicalNote}
        isLoading={dataLoading}
      />
    ),
    patients: (
      <PatientDirectoryPanel
        patients={assignedPatients}
        selectedPatientId={selectedPatientId}
        selectedPatientName={selectedPatientName}
        selectedPatientNotes={selectedPatientNotes}
        appointments={appointments}
        query={patientQuery}
        onSearch={setPatientQuery}
        onOpenHistory={openPatientHistory}
        onBack={() => {
          setSelectedPatientId(null);
          setSelectedPatientNotes([]);
        }}
        isLoading={dataLoading}
      />
    ),
    queue: (
      <AppointmentPanel
        role={activeUser.role}
        title="Clinic queue"
        description="Clinic-wide scheduling and arrival status. Clinical records are restricted."
        appointments={matchingAppointments}
        search={appointmentQuery}
        statusFilter={appointmentStatusFilter}
        onSearch={setAppointmentQuery}
        onStatusFilter={setAppointmentStatusFilter}
        onCreate={startNewAppointment}
        onConfirm={(appointment) => void changeAppointmentStatus(appointment, "CONFIRMED")}
        onReschedule={startReschedule}
        isLoading={dataLoading}
      />
    ),
    users: (
      <UsersPanel
        users={users}
        query={patientQuery}
        onSearch={setPatientQuery}
        onAdd={() => beginUserEdit()}
        onEdit={beginUserEdit}
        onDelete={(user) => void removeUser(user)}
      />
    ),
    audit: (
      <AuditPanel
        logs={auditLogs}
        query={auditQuery}
        roleFilter={auditRoleFilter}
        actionFilter={auditActionFilter}
        onSearch={setAuditQuery}
        onRoleFilter={setAuditRoleFilter}
        onActionFilter={setAuditActionFilter}
      />
    ),
  };

  return (
    <div className="min-h-screen p-3 md:p-5">
      <div className="mx-auto flex min-h-[calc(100vh-1.5rem)] max-w-[1600px] gap-4 md:min-h-[calc(100vh-2.5rem)] md:gap-5">
        <aside className="glass-surface-strong hidden w-64 shrink-0 flex-col rounded-2xl p-4 md:flex">
          <div className="flex items-center gap-3 px-2 py-2">
            <BrandMark />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-foreground">Clinic Portal</p>
              <p className="text-xs text-muted-foreground">Care team workspace</p>
            </div>
          </div>
          <div className="mt-8 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Workspace
          </div>
          <nav className="mt-3 flex flex-col gap-1" aria-label="Main navigation">
            {visibleSections.map((section) => (
              <NavigationItem
                key={section}
                section={section}
                active={currentSection === section}
                onClick={() => setCurrentSection(section)}
              />
            ))}
          </nav>
          <div className="mt-auto border-t border-border/70 pt-4">
            <div className="flex items-center gap-3 px-2 py-3">
              <RoleAvatar user={activeUser} compact />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{activeUser.name}</p>
                <p className="truncate text-xs text-muted-foreground">{roleLabels[activeUser.role]}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out" onClick={signOut}>
                <LogOut />
              </Button>
            </div>
            <ModeBadge />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <header className="glass-surface-strong flex min-h-16 items-center justify-between gap-4 rounded-2xl px-4 py-3 md:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="md:hidden"><BrandMark size="small" /></div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-foreground md:text-base">Clinic Portal</p>
                <p className="text-xs text-muted-foreground">{roleLabels[activeUser.role]} workspace</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full border border-border/70 bg-background/50 px-3 py-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">
                <ShieldCheck className="size-4 text-primary" />
                Protected workspace
              </span>
              <Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out" onClick={signOut} className="md:hidden">
                <LogOut />
              </Button>
              <RoleAvatar user={activeUser} compact />
            </div>
          </header>

          <nav className="glass-surface flex gap-1 overflow-x-auto rounded-xl p-1.5 md:hidden" aria-label="Mobile navigation">
            {visibleSections.map((section) => (
              <NavigationItem
                key={section}
                section={section}
                active={currentSection === section}
                onClick={() => setCurrentSection(section)}
                mobile
              />
            ))}
          </nav>

          <main className="clinic-enter min-w-0 flex-1 px-1 pb-5 pt-1 md:px-3 md:pt-3">
            {dataLoading && currentSection === "overview" ? (
              <LoadingScreen label="Loading your clinic workspace" compact />
            ) : (
              sectionContent[currentSection]
            )}
          </main>
          <footer className="flex items-center justify-between px-3 pb-1 text-xs text-muted-foreground">
            <span>Clinic Portal</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-primary" />{isMockMode ? "Demo records" : "Connected to clinic service"}</span>
          </footer>
        </div>
      </div>

      <Dialog open={appointmentDialogOpen} onOpenChange={setAppointmentDialogOpen}>
        <DialogContent className="glass-surface-strong max-h-[92vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{appointmentEditId ? "Reschedule appointment" : "Book an appointment"}</DialogTitle>
            <DialogDescription>
              {appointmentEditId ? "Choose a new time and update the visit reason." : "Choose a clinician and a time that works for you."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitAppointment} className="space-y-4">
            {activeUser.role === "RECEPTIONIST" && (
              <FormField label="Patient" htmlFor="appointment-patient">
                <select
                  id="appointment-patient"
                  required
                  value={appointmentForm.patientId}
                  onChange={(event) => setAppointmentForm((current) => ({ ...current, patientId: event.target.value }))}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Select a patient</option>
                  {patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.name}</option>)}
                </select>
              </FormField>
            )}
            {!appointmentEditId && (
              <FormField label="Clinician" htmlFor="appointment-doctor">
                <select
                  id="appointment-doctor"
                  required
                  value={appointmentForm.doctorId}
                  onChange={(event) => setAppointmentForm((current) => ({ ...current, doctorId: event.target.value }))}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Select a clinician</option>
                  {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
                </select>
              </FormField>
            )}
            <FormField label="Date and time" htmlFor="appointment-date">
              <Input
                id="appointment-date"
                type="datetime-local"
                required
                value={appointmentForm.dateTime}
                onChange={(event) => setAppointmentForm((current) => ({ ...current, dateTime: event.target.value }))}
              />
            </FormField>
            <FormField label="Reason for visit" htmlFor="appointment-reason">
              <Textarea
                id="appointment-reason"
                required
                maxLength={240}
                rows={3}
                value={appointmentForm.reason}
                onChange={(event) => setAppointmentForm((current) => ({ ...current, reason: event.target.value }))}
                placeholder="Briefly describe the reason for this visit"
              />
            </FormField>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAppointmentDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                <CalendarPlus className="size-4" />{saving ? "Saving…" : appointmentEditId ? "Save changes" : "Request appointment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={noteDialogOpen} onOpenChange={setNoteDialogOpen}>
        <DialogContent className="glass-surface-strong max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Clinical note</DialogTitle>
            <DialogDescription>
              {noteAppointment ? `${noteAppointment.patientName} · ${formatDateTime(noteAppointment.dateTime)}` : "Document this visit."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveClinicalNote} className="space-y-4">
            <FormField label="Diagnosis" htmlFor="note-diagnosis">
              <Input id="note-diagnosis" required value={noteForm.diagnosis} onChange={(event) => setNoteForm((current) => ({ ...current, diagnosis: event.target.value }))} placeholder="Working or confirmed diagnosis" />
            </FormField>
            <FormField label="Clinical notes" htmlFor="note-clinical-notes">
              <Textarea id="note-clinical-notes" required rows={5} value={noteForm.clinicalNotes} onChange={(event) => setNoteForm((current) => ({ ...current, clinicalNotes: event.target.value }))} placeholder="Assessment, observations, and plan" />
            </FormField>
            <FormField label="Prescription" htmlFor="note-prescription">
              <Textarea id="note-prescription" rows={3} value={noteForm.prescription} onChange={(event) => setNoteForm((current) => ({ ...current, prescription: event.target.value }))} placeholder="Medication and instructions, or note that none were prescribed" />
            </FormField>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setNoteDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}><Check className="size-4" />{saving ? "Saving…" : "Save note and complete visit"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent className="glass-surface-strong sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{editingUser ? "Edit clinic user" : "Add clinic user"}</DialogTitle>
            <DialogDescription>Set the user’s contact details and workspace role.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitUser} className="space-y-4">
            <FormField label="Full name" htmlFor="user-name"><Input id="user-name" required value={userForm.name} onChange={(event) => setUserForm((current) => ({ ...current, name: event.target.value }))} /></FormField>
            <FormField label="Email" htmlFor="user-email"><Input id="user-email" type="email" required value={userForm.email} onChange={(event) => setUserForm((current) => ({ ...current, email: event.target.value }))} /></FormField>
            <FormField label="Role" htmlFor="user-role">
              <select id="user-role" required value={userForm.role} onChange={(event) => setUserForm((current) => ({ ...current, role: event.target.value as ClinicRole }))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                {Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
              </select>
            </FormField>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setUserDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}><Check className="size-4" />{saving ? "Saving…" : editingUser ? "Save user" : "Create user"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LoginScreen({
  onSignIn,
  onDemo,
  saving,
}: {
  onSignIn: (email: string, password: string) => Promise<void>;
  onDemo: (role: ClinicRole) => void;
  saving: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onSignIn(email, password);
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-4 md:p-8">
      <div className="grid w-full max-w-6xl gap-5 lg:grid-cols-[1.02fr_0.98fr]">
        <section className="glass-surface-strong relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-3xl p-7 md:min-h-[600px] md:p-10">
          <div className="relative z-10 flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-display text-base font-bold text-foreground">Clinic Portal</p>
              <p className="text-xs text-muted-foreground">Care team workspace</p>
            </div>
          </div>
          <div className="relative z-10 max-w-md py-10 lg:py-0">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/50 px-3 py-1.5 text-xs font-medium text-primary">
              <HeartPulse className="size-4" />Care, in clear focus
            </div>
            <h1 className="font-display text-4xl font-semibold leading-tight text-foreground md:text-5xl">Your clinic, thoughtfully connected.</h1>
            <p className="mt-4 max-w-sm text-base leading-7 text-muted-foreground">Appointments and care records, gathered in one calm workspace.</p>
          </div>
          <div className="relative z-10 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-primary" />Role-aware workspace</span>
            <span className="size-1 rounded-full bg-border" aria-hidden="true" />
            <span>{isMockMode ? "Demo data enabled" : "Clinic service connected"}</span>
          </div>
          <div className="pointer-events-none absolute -bottom-20 -right-14 size-72 rounded-full border border-primary/10 bg-accent/25" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-12 right-10 size-40 rounded-full border border-primary/10 bg-secondary/30" aria-hidden="true" />
        </section>

        <section className="glass-surface-strong flex flex-col justify-center rounded-3xl p-6 md:p-10">
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Welcome back</p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-foreground">Sign in to your clinic</h2>
            <p className="mt-2 text-sm text-muted-foreground">Use your clinic account or open a demo workspace.</p>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <FormField label="Email address" htmlFor="login-email"><Input id="login-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@clinic.com" /></FormField>
            <FormField label="Password" htmlFor="login-password"><Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /></FormField>
            <Button className="mt-2 h-11 w-full" type="submit" disabled={saving}>{saving ? "Signing in…" : "Sign in"}<ArrowRight className="size-4" /></Button>
          </form>
          {isMockMode && <p className="mt-3 text-center text-xs text-muted-foreground">Demo email sign-in uses password <span className="font-semibold text-foreground">demo123</span>.</p>}
          <div className="my-7 flex items-center gap-3" aria-hidden="true"><div className="h-px flex-1 bg-border" /><span className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Quick demo login</span><div className="h-px flex-1 bg-border" /></div>
          <div className="grid grid-cols-2 gap-2.5">
            {Object.entries(roleLabels).map(([role, label]) => {
              const RoleIcon = roleIcons[role as ClinicRole];
              return (
                <Button key={role} type="button" variant="outline" className="h-12 justify-start border-border/80 bg-background/45 px-3" onClick={() => onDemo(role as ClinicRole)}>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-secondary-foreground"><RoleIcon className="size-4" /></span>
                  <span className="truncate">{label}</span>
                  <ChevronRight className="ml-auto size-4 text-muted-foreground" />
                </Button>
              );
            })}
          </div>
          <p className="mt-6 text-center text-xs text-muted-foreground">Demo records are fictional and reset when this preview restarts.</p>
        </section>
      </div>
    </main>
  );
}

function LoadingScreen({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <div className={`flex items-center justify-center ${compact ? "min-h-[320px]" : "min-h-screen"}`} role="status" aria-live="polite">
      <div className="glass-surface flex items-center gap-3 rounded-xl px-5 py-4 text-sm font-medium text-muted-foreground">
        <Activity className="size-4 animate-pulse text-primary" />{label}
      </div>
    </div>
  );
}

function ModeBadge() {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-background/45 px-3 py-2 text-xs text-muted-foreground">
      <span className={`size-2 rounded-full ${isMockMode ? "bg-status-pending-foreground" : "bg-status-completed-foreground"}`} />
      {isMockMode ? "Demo data mode" : "Live clinic service"}
    </div>
  );
}

function NavigationItem({
  section,
  active,
  onClick,
  mobile = false,
}: {
  section: PortalSection;
  active: boolean;
  onClick: () => void;
  mobile?: boolean;
}) {
  if (!canAccessSection(section === "queue" ? "RECEPTIONIST" : section === "users" || section === "audit" ? "ADMIN" : section === "schedule" || section === "patients" ? "DOCTOR" : "PATIENT", section)) {
    return null;
  }
  const Icon = sectionIcons[section];
  return (
    <Button
      variant="ghost"
      className={`${mobile ? "min-h-10 shrink-0 px-3" : "min-h-11 w-full justify-start px-3"} ${active ? "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary" : "text-muted-foreground"}`}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      <Icon className="size-4" />
      <span className="whitespace-nowrap">{sectionLabels[section]}</span>
    </Button>
  );
}

function FormField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-sm font-medium text-foreground">{label}</Label>
      {children}
    </div>
  );
}

function OverviewPanel({
  user,
  appointments,
  upcomingAppointments,
  usersCount,
  onOpenSection,
  onBook,
  isLoading,
}: {
  user: User;
  appointments: Appointment[];
  upcomingAppointments: Appointment[];
  usersCount: number;
  onOpenSection: (section: PortalSection) => void;
  onBook: () => void;
  isLoading: boolean;
}) {
  const pending = appointments.filter((appointment) => appointment.status === "PENDING").length;
  const completed = appointments.filter((appointment) => appointment.status === "COMPLETED").length;
  const patientCount = new Set(appointments.map((appointment) => appointment.patientId)).size;
  const stats = [
    { label: user.role === "RECEPTIONIST" ? "Scheduled visits" : "Upcoming visits", value: upcomingAppointments.length, icon: CalendarDays, note: "Pending or confirmed" },
    { label: "Needs attention", value: pending, icon: Clock3, note: "Awaiting confirmation" },
    {
      label: user.role === "ADMIN" ? "Clinic users" : user.role === "DOCTOR" ? "Assigned patients" : "Completed visits",
      value: user.role === "ADMIN" ? usersCount : user.role === "DOCTOR" ? patientCount : completed,
      icon: user.role === "ADMIN" ? Users : user.role === "DOCTOR" ? HeartPulse : CheckCircle2,
      note: user.role === "ADMIN" ? "Across all roles" : user.role === "DOCTOR" ? "With appointments" : "In your history",
    },
  ];
  const highlightSection: PortalSection = user.role === "PATIENT" ? "appointments" : user.role === "DOCTOR" ? "schedule" : user.role === "RECEPTIONIST" ? "queue" : "audit";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">{roleLabels[user.role]} workspace</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-foreground md:text-4xl">Welcome back, {user.name.split(" ")[0]}</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{user.role === "PATIENT" ? "Your appointments and care history are ready when you need them." : user.role === "DOCTOR" ? "Your schedule and patient follow-ups are gathered here." : user.role === "RECEPTIONIST" ? "Keep the clinic schedule moving with a clear view of today’s queue." : "Review clinic access and compliance activity from one workspace."}</p>
        </div>
        {user.role === "PATIENT" || user.role === "RECEPTIONIST" ? (
          <Button onClick={onBook}><CalendarPlus className="size-4" />{user.role === "PATIENT" ? "Request appointment" : "Book appointment"}</Button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <section key={stat.label} className={`glass-surface rounded-xl p-5 clinic-enter ${index > 0 ? "[animation-delay:80ms]" : ""}`}>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-muted-foreground">{stat.label}</span>
                <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground"><Icon className="size-4" /></span>
              </div>
              <p className="mt-5 font-display text-3xl font-semibold text-foreground">{isLoading ? "—" : stat.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.note}</p>
            </section>
          );
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(270px,0.8fr)]">
        <section className="glass-surface-strong rounded-2xl p-5 md:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Next on your list</p>
              <h2 className="mt-1 font-display text-xl font-semibold text-foreground">Upcoming appointments</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onOpenSection(highlightSection)}>View all<ArrowRight className="size-4" /></Button>
          </div>
          {upcomingAppointments.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No upcoming appointments" body="New appointments will appear here." />
          ) : (
            <div className="mt-5 divide-y divide-border/70">
              {upcomingAppointments.slice(0, 4).map((appointment) => (
                <div key={appointment.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><CalendarDays className="size-4" /></div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{user.role === "PATIENT" ? appointment.doctorName : appointment.patientName}</p>
                      <p className="truncate text-xs text-muted-foreground">{formatDateTime(appointment.dateTime)} · {appointment.reason}</p>
                    </div>
                  </div>
                  <StatusPill status={appointment.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="glass-surface rounded-2xl p-5 md:p-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground"><ShieldCheck className="size-5" /></div>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">Your workspace</h2>
              <p className="text-xs text-muted-foreground">Access shaped around your role</p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {getSectionsForRole(user.role).filter((section) => section !== "overview").map((section) => {
              const Icon = sectionIcons[section];
              return (
                <button key={section} type="button" onClick={() => onOpenSection(section)} className="flex w-full items-center gap-3 rounded-lg border border-border/60 bg-background/45 p-3 text-left transition-colors hover:bg-accent/55">
                  <Icon className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{sectionLabels[section]}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function AppointmentPanel({
  role,
  title,
  description,
  appointments,
  search,
  statusFilter,
  onSearch,
  onStatusFilter,
  onCreate,
  onCancel,
  onConfirm,
  onReschedule,
  onOpenNote,
  isLoading = false,
}: {
  role: ClinicRole;
  title: string;
  description: string;
  appointments: Appointment[];
  search: string;
  statusFilter: string;
  onSearch: (value: string) => void;
  onStatusFilter: (value: string) => void;
  onCreate?: () => void;
  onCancel?: (appointment: Appointment) => void;
  onConfirm?: (appointment: Appointment) => void;
  onReschedule?: (appointment: Appointment) => void;
  onOpenNote?: (appointment: Appointment) => void;
  isLoading?: boolean;
}) {
  const isReception = role === "RECEPTIONIST";
  const isDoctor = role === "DOCTOR";
  const isPatient = role === "PATIENT";
  return (
    <div className="space-y-5">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">{roleLabels[role]} workspace</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        </div>
        {onCreate && <Button onClick={onCreate}><Plus className="size-4" />{isPatient ? "Request appointment" : "Book for patient"}</Button>}
      </section>

      {isReception && (
        <div className="flex items-start gap-3 rounded-xl border border-status-pending/80 bg-status-pending/55 p-4 text-status-pending-foreground">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">Restricted Clinical Data</p>
            <p className="mt-0.5 text-xs leading-5">Clinical notes, diagnoses, and prescriptions are not available in the receptionist workspace.</p>
          </div>
        </div>
      )}

      <section className="glass-surface-strong overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">{isReception ? "All clinic appointments" : isDoctor ? "Assigned appointments" : "Your visits"}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{appointments.length} record{appointments.length === 1 ? "" : "s"}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Search appointments" value={search} onChange={(event) => onSearch(event.target.value)} placeholder={isPatient ? "Search reason or clinician" : "Search appointments"} className="pl-9" />
            </div>
            <Select value={statusFilter} onValueChange={onStatusFilter}>
              <SelectTrigger aria-label="Filter by appointment status" className="w-full sm:w-40"><SelectValue placeholder="All statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                {Object.entries(appointmentStatusLabels).map(([status, label]) => <SelectItem key={status} value={status}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        {isLoading ? <LoadingScreen compact label="Loading appointments" /> : appointments.length === 0 ? (
          <EmptyState icon={CalendarDays} title="No appointments found" body="Try changing your search or status filter." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {isPatient ? <TableHead>Clinician</TableHead> : <TableHead>Patient</TableHead>}
                  {isReception && <TableHead>Clinician</TableHead>}
                  <TableHead>Date and time</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments.map((appointment) => (
                  <TableRow key={appointment.id}>
                    <TableCell className="min-w-40 font-medium text-foreground">{isPatient ? appointment.doctorName : appointment.patientName}</TableCell>
                    {isReception && <TableCell className="min-w-40">{appointment.doctorName}</TableCell>}
                    <TableCell className="min-w-40 whitespace-nowrap">{formatDateTime(appointment.dateTime)}</TableCell>
                    <TableCell className="min-w-48 max-w-72 text-muted-foreground">{appointment.reason}</TableCell>
                    <TableCell><StatusPill status={appointment.status} /></TableCell>
                    <TableCell className="min-w-32 text-right">
                      <div className="flex justify-end gap-1.5">
                        {isPatient && appointment.status === "PENDING" && onCancel && (
                          <Button variant="ghost" size="sm" onClick={() => onCancel(appointment)}>Cancel request</Button>
                        )}
                        {isReception && appointment.status === "PENDING" && (
                          <>
                            {onConfirm && <Button variant="outline" size="sm" onClick={() => onConfirm(appointment)}>Confirm</Button>}
                            {onReschedule && <Button variant="ghost" size="sm" onClick={() => onReschedule(appointment)}>Reschedule</Button>}
                          </>
                        )}
                        {isDoctor && onOpenNote && (
                          <Button variant="outline" size="sm" onClick={() => onOpenNote(appointment)}><FileText className="size-4" />{appointment.status === "COMPLETED" ? "Edit note" : "Open visit"}</Button>
                        )}
                        {isReception && appointment.status !== "PENDING" && <span className="px-2 text-xs text-muted-foreground">—</span>}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}

function ClinicalHistoryPanel({
  notes,
  appointments,
  isLoading,
}: {
  notes: VisitNote[];
  appointments: Appointment[];
  isLoading: boolean;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Private to you</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">Clinical history</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your visit summaries, diagnoses, and prescriptions.</p>
      </div>
      {isLoading ? <LoadingScreen compact label="Loading your clinical history" /> : notes.length === 0 ? (
        <EmptyState icon={FileText} title="No visit notes yet" body="Completed visit notes will appear here." />
      ) : (
        <div className="space-y-4">
          {notes.map((note) => {
            const appointment = appointments.find((item) => item.id === note.appointmentId);
            return <VisitNoteCard key={note.id} note={note} appointmentLabel={appointment ? `${appointment.doctorName} · ${formatDate(appointment.dateTime)}` : formatDate(note.createdAt)} />;
          })}
        </div>
      )}
    </div>
  );
}

function VisitNoteCard({ note, appointmentLabel }: { note: VisitNote; appointmentLabel: string }) {
  return (
    <article className="glass-surface-strong rounded-2xl p-5 md:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{appointmentLabel}</p>
          <h2 className="mt-1 font-display text-xl font-semibold text-foreground">{note.diagnosis}</h2>
        </div>
        <Badge variant="secondary" className="w-fit border-transparent"><CheckCircle2 className="mr-1.5 size-3.5" />Visit record</Badge>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">Clinical notes</h3>
          <p className="text-sm leading-6 text-foreground">{note.clinicalNotes}</p>
        </div>
        <div className="space-y-1.5 rounded-xl bg-background/50 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">Prescription</h3>
          <p className="text-sm leading-6 text-foreground">{note.prescription || "No prescription recorded."}</p>
        </div>
      </div>
    </article>
  );
}

function PatientDirectoryPanel({
  patients,
  selectedPatientId,
  selectedPatientName,
  selectedPatientNotes,
  appointments,
  query,
  onSearch,
  onOpenHistory,
  onBack,
  isLoading,
}: {
  patients: { id: string; name: string; appointments: Appointment[] }[];
  selectedPatientId: string | null;
  selectedPatientName: string;
  selectedPatientNotes: VisitNote[];
  appointments: Appointment[];
  query: string;
  onSearch: (value: string) => void;
  onOpenHistory: (patientId: string) => void;
  onBack: () => void;
  isLoading: boolean;
}) {
  if (selectedPatientId) {
    return (
      <div className="space-y-5">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2"><ChevronRight className="size-4 rotate-180" />All assigned patients</Button>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Patient history</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">{selectedPatientName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Clinical notes available for this patient’s appointments with you.</p>
        </div>
        {selectedPatientNotes.length === 0 ? (
          <EmptyState icon={FileText} title="No visit notes yet" body="A note will appear after a visit is documented." />
        ) : (
          <div className="space-y-4">
            {selectedPatientNotes.map((note) => {
              const appointment = appointments.find((item) => item.id === note.appointmentId);
              return <VisitNoteCard key={note.id} note={note} appointmentLabel={appointment ? `${appointment.doctorName} · ${formatDate(appointment.dateTime)}` : formatDate(note.createdAt)} />;
            })}
          </div>
        )}
      </div>
    );
  }

  const filteredPatients = patients.filter((patient) => patient.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Care relationships</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">Patient history</h1>
        <p className="mt-2 text-sm text-muted-foreground">Open history only for patients with appointments assigned to you.</p>
      </div>
      <section className="glass-surface-strong overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
          <div><h2 className="font-display text-base font-semibold text-foreground">Assigned patients</h2><p className="mt-1 text-xs text-muted-foreground">{filteredPatients.length} patient{filteredPatients.length === 1 ? "" : "s"}</p></div>
          <div className="relative sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search assigned patients" value={query} onChange={(event) => onSearch(event.target.value)} placeholder="Search patients" className="pl-9" /></div>
        </div>
        {isLoading ? <LoadingScreen compact label="Loading assigned patients" /> : filteredPatients.length === 0 ? (
          <EmptyState icon={Users} title="No assigned patients found" body="Patients with appointments on your schedule will appear here." />
        ) : (
          <div className="divide-y divide-border/70">
            {filteredPatients.map((patient) => (
              <div key={patient.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">{initials(patient.name)}</div>
                  <div><p className="font-medium text-foreground">{patient.name}</p><p className="text-xs text-muted-foreground">{patient.appointments.length} appointment{patient.appointments.length === 1 ? "" : "s"} with you</p></div>
                </div>
                <Button variant="outline" size="sm" onClick={() => onOpenHistory(patient.id)}>View history<ArrowRight className="size-4" /></Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function UsersPanel({
  users,
  query,
  onSearch,
  onAdd,
  onEdit,
  onDelete,
}: {
  users: User[];
  query: string;
  onSearch: (value: string) => void;
  onAdd: () => void;
  onEdit: (user: User) => void;
  onDelete: (user: User) => void;
}) {
  const filtered = users.filter((user) => `${user.name} ${user.email} ${roleLabels[user.role]}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Administration</p><h1 className="mt-2 font-display text-3xl font-semibold text-foreground">User management</h1><p className="mt-2 text-sm text-muted-foreground">Manage clinic accounts and role access.</p></div>
        <Button onClick={onAdd}><UserPlus className="size-4" />Add user</Button>
      </div>
      <section className="glass-surface-strong overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
          <div><h2 className="font-display text-base font-semibold text-foreground">Clinic users</h2><p className="mt-1 text-xs text-muted-foreground">{filtered.length} account{filtered.length === 1 ? "" : "s"}</p></div>
          <div className="relative sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search users" value={query} onChange={(event) => onSearch(event.target.value)} placeholder="Search name or email" className="pl-9" /></div>
        </div>
        {filtered.length === 0 ? <EmptyState icon={Users} title="No users found" body="Try another name, email, or role." /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
              <TableBody>{filtered.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="min-w-44 font-medium text-foreground"><span className="flex items-center gap-2.5"><span className="flex size-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">{initials(user.name)}</span>{user.name}</span></TableCell>
                  <TableCell className="min-w-52 text-muted-foreground">{user.email}</TableCell>
                  <TableCell><Badge variant="secondary" className="border-transparent">{roleLabels[user.role]}</Badge></TableCell>
                  <TableCell className="text-right"><div className="flex justify-end gap-1"><Button variant="ghost" size="sm" onClick={() => onEdit(user)}>Edit</Button><Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" aria-label={`Remove ${user.name}`} onClick={() => onDelete(user)}>Remove</Button></div></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}

function AuditPanel({
  logs,
  query,
  roleFilter,
  actionFilter,
  onSearch,
  onRoleFilter,
  onActionFilter,
}: {
  logs: AuditLog[];
  query: string;
  roleFilter: string;
  actionFilter: string;
  onSearch: (value: string) => void;
  onRoleFilter: (value: string) => void;
  onActionFilter: (value: string) => void;
}) {
  const filtered = logs.filter((log) => {
    const searchMatch = `${log.actorName} ${log.action} ${log.resourceType} ${log.resourceId}`.toLowerCase().includes(query.trim().toLowerCase());
    return searchMatch && (roleFilter === "ALL" || log.actorRole === roleFilter) && (actionFilter === "ALL" || log.action === actionFilter);
  });
  return (
    <div className="space-y-5">
      <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Compliance</p><h1 className="mt-2 font-display text-3xl font-semibold text-foreground">Audit log</h1><p className="mt-2 text-sm text-muted-foreground">A searchable record of access and changes across the clinic.</p></div>
      <section className="glass-surface-strong overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-display text-base font-semibold text-foreground">Activity records</h2><p className="mt-1 text-xs text-muted-foreground">{filtered.length} matching event{filtered.length === 1 ? "" : "s"}</p></div><span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-4 text-primary" />Admin access</span></div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_170px_220px]">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search audit log" value={query} onChange={(event) => onSearch(event.target.value)} placeholder="Search person, action, or record" className="pl-9" /></div>
            <Select value={roleFilter} onValueChange={onRoleFilter}><SelectTrigger aria-label="Filter audit log by role"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All roles</SelectItem>{Object.entries(roleLabels).map(([role, label]) => <SelectItem key={role} value={role}>{label}</SelectItem>)}</SelectContent></Select>
            <Select value={actionFilter} onValueChange={onActionFilter}><SelectTrigger aria-label="Filter audit log by action"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All actions</SelectItem>{auditActions.map((action) => <SelectItem key={action} value={action}>{formatAuditAction(action)}</SelectItem>)}</SelectContent></Select>
          </div>
        </div>
        {filtered.length === 0 ? <EmptyState icon={ShieldCheck} title="No matching activity" body="Adjust the search or filters to see other records." /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Person</TableHead><TableHead>Action</TableHead><TableHead>Record</TableHead><TableHead>Exact timestamp</TableHead></TableRow></TableHeader>
              <TableBody>{filtered.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="min-w-48"><p className="font-medium text-foreground">{log.actorName}</p><p className="text-xs text-muted-foreground">{roleLabels[log.actorRole]}</p></TableCell>
                  <TableCell className="min-w-48"><Badge variant="secondary" className="border-transparent">{formatAuditAction(log.action)}</Badge></TableCell>
                  <TableCell className="min-w-48"><p className="text-xs font-medium text-foreground">{log.resourceType.replaceAll("_", " ")}</p><p className="font-mono text-xs text-muted-foreground">{log.resourceId}</p></TableCell>
                  <TableCell className="min-w-56 whitespace-nowrap text-xs text-muted-foreground">{formatExactTimestamp(log.timestamp)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}

function formatAuditAction(action: AuditAction): string {
  return action.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function EmptyState({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center px-5 py-9 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><Icon className="size-5" /></span>
      <h3 className="mt-3 font-display text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">{body}</p>
    </div>
  );
}
