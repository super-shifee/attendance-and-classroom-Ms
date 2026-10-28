"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Search, Trash2 } from "lucide-react";

type StudentRecord = {
  _id: string;
  fullName: string;
  ugr: string;
  department?: string;
  campus: string;
  phoneNumber?: string;
  registeredCourses: string[];
  createdAt?: string;
};

const courseOptions = [
  "Operating System",
  "Java Programming",
  "Software Engineering",
  "Automata",
  "Microprocessor",
  "Database",
  "Web Programming",
];
const emptyForm = {
  fullName: "",
  ugr: "",
  department: "",
  campus: "",
  phoneNumber: "",
  registeredCourses: [] as string[],
};

export default function StudentRecords() {
  const [form, setForm] = useState(emptyForm);
  const [records, setRecords] = useState<StudentRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [loadFailed, setLoadFailed] = useState(false);

  async function loadRecords() {
    const response = await fetch("/api/students", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setLoadFailed(true);
      throw new Error(data.error || "Could not load student records.");
    }
    setRecords(Array.isArray(data.records) ? data.records : []);
    setLoadFailed(false);
    setLoading(false);
  }

  useEffect(() => {
    loadRecords().catch((cause) => {
      setLoading(false);
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not load student records.",
      );
    });
  }, []);

  function updateField(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }
  function toggleCourse(course: string) {
    setForm((current) => ({
      ...current,
      registeredCourses: current.registeredCourses.includes(course)
        ? current.registeredCourses.filter((item) => item !== course)
        : [...current.registeredCourses, course],
    }));
  }
  function clearForm() {
    setForm(emptyForm);
    setEditingId(null);
    setMessage("");
  }

  async function saveRecord(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        editingId ? `/api/students/${editingId}` : "/api/students",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(form),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || "Could not save student record.");
      const wasEditing = Boolean(editingId);
      clearForm();
      setMessage(
        wasEditing ? "Student record updated." : "Student record saved.",
      );
      await loadRecords().catch(() =>
        setError("Saved, but the records table could not be refreshed."),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save student record.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteRecord(id: string) {
    if (!window.confirm("Delete this student record?")) return;
    setError("");
    try {
      const response = await fetch(`/api/students/${id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not delete student record.");
        return;
      }
      await loadRecords();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not delete student record.",
      );
    }
  }

  const visibleRecords = useMemo(
    () =>
      records.filter((record) =>
        `${record.fullName} ${record.ugr} ${record.department} ${record.phoneNumber}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [records, query],
  );
  const date = (value?: string) =>
    value
      ? new Intl.DateTimeFormat("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }).format(new Date(value))
      : "—";

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">
          Workspace
        </p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight">
          Student registration
        </h2>
        <p className="mt-1 text-sm text-[#858698]">
          Register students and manage saved records from MongoDB.
        </p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,390px)_minmax(0,1fr)]">
        <form
          onSubmit={saveRecord}
          className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"
        >
          <h3 className="mb-5 text-sm font-bold">
            {editingId ? "Edit student" : "Student information"}
          </h3>
          <div className="flex flex-col gap-4">
            {[
              ["fullName", "Full Name"],
              ["ugr", "UGR"],
              ["department", "Department"],
              ["campus", "Campus"],
              ["phoneNumber", "Phone Number"],
            ].map(([field, label]) => (
              <label key={field} className="text-xs font-bold">
                {label}
                <input
                  required={field !== "department"}
                  value={form[field as keyof typeof form] as string}
                  onChange={(event) =>
                    updateField(
                      field as keyof typeof emptyForm,
                      event.target.value,
                    )
                  }
                  className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-[#5046e5]"
                />
              </label>
            ))}
            <fieldset>
              <legend className="text-xs font-bold">Registered Courses</legend>
              <div className="mt-2 grid gap-2">
                {courseOptions.map((course) => (
                  <label
                    key={course}
                    className="flex items-center gap-2 text-xs font-normal"
                  >
                    <input
                      type="checkbox"
                      checked={form.registeredCourses.includes(course)}
                      onChange={() => toggleCourse(course)}
                    />
                    {course}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          {error && (
            <p role="alert" className="mt-4 text-xs font-semibold text-red-600">
              {error}
            </p>
          )}
          {message && (
            <p
              role="status"
              className="mt-4 text-xs font-semibold text-[#269b77]"
            >
              {message}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              disabled={busy}
              className="rounded-xl bg-[#5046e5] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save Record"}
            </button>
            <button
              type="button"
              onClick={clearForm}
              className="rounded-xl border px-4 py-2.5 text-xs font-bold"
            >
              {editingId ? "Cancel" : "Clear Form"}
            </button>
          </div>
        </form>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#e8e9f1] bg-white shadow-[0_12px_35px_rgba(31,35,61,0.04)]">
          <div className="border-b border-[#eef0f6] px-5 py-5 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="text-base font-bold tracking-tight text-[#202133]">Saved Students Records</h3>
                  <span className="rounded-full bg-[#f0efff] px-2.5 py-1 text-[11px] font-bold text-[#5046e5]">{records.length} total</span>
                </div>
                <p className="mt-1 text-xs text-[#858698]">Review, search, and manage registered students.</p>
              </div>
              <label className="flex h-10 w-full items-center rounded-xl border border-[#e3e5ef] bg-[#fafaff] px-3 transition-colors focus-within:border-[#5046e5] focus-within:bg-white sm:max-w-[260px]">
                <Search size={16} aria-hidden="true" className="shrink-0 text-[#9295a8]" />
                <span className="sr-only">Search students by full name, UGR, or phone number</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, UGR, or phone" className="min-w-0 flex-1 bg-transparent px-2 text-xs text-[#202133] outline-none placeholder:text-[#a5a7b5]" />
              </label>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-xs">
              <thead className="bg-[#fafaff]">
                <tr className="border-b border-[#eef0f6] text-[10px] uppercase tracking-[0.12em] text-[#858698]">
                  {['No.', 'Full Name', 'UGR', 'Department', 'Campus', 'Phone Number', 'Registered Courses', 'Registration Date', 'Actions'].map((heading) => <th key={heading} className="whitespace-nowrap px-4 py-3.5 font-bold">{heading}</th>)}
                </tr>
              </thead>
              <tbody>
                {loading ? <tr><td colSpan={9} className="px-4 py-14 text-center"><div className="flex items-center justify-center gap-2 text-xs text-[#858698]"><span className="h-4 w-4 animate-spin rounded-full border-2 border-[#d9d9f8] border-t-[#5046e5]" aria-hidden="true" />Loading student records…</div></td></tr> : visibleRecords.map((record, index) => (
                  <tr className="border-b border-[#f0f1f6] align-top transition-colors last:border-0 hover:bg-[#fcfcff]" key={record._id}>
                    <td className="px-4 py-4 font-medium text-[#858698]">{index + 1}</td>
                    <td className="px-4 py-4 font-bold text-[#202133]">{record.fullName || '—'}</td>
                    <td className="px-4 py-4 font-medium text-[#4e5063]">{record.ugr || '—'}</td>
                    <td className="max-w-[150px] whitespace-normal break-words px-4 py-4 text-[#4e5063]">{record.department || '—'}</td>
                    <td className="px-4 py-4 text-[#4e5063]">{record.campus || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-[#4e5063]">{record.phoneNumber || '—'}</td>
                    <td className="max-w-[230px] whitespace-normal break-words px-4 py-4 leading-5 text-[#4e5063]">{record.registeredCourses?.length ? record.registeredCourses.join(', ') : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-[#4e5063]">{date(record.createdAt)}</td>
                    <td className="px-4 py-4"><div className="flex gap-2">
                      <button type="button" onClick={() => { setEditingId(record._id); setForm({ fullName: record.fullName, ugr: record.ugr, department: record.department || '', campus: record.campus, phoneNumber: record.phoneNumber || '', registeredCourses: record.registeredCourses || [] }); }} aria-label={`Edit ${record.fullName}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e3e5ef] text-[#5046e5] transition-colors hover:border-[#5046e5] hover:bg-[#f0efff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5046e5]"><Pencil size={14} aria-hidden="true" /></button>
                      <button type="button" onClick={() => deleteRecord(record._id)} aria-label={`Delete ${record.fullName}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#f1dfe2] text-[#c85c6a] transition-colors hover:border-[#c85c6a] hover:bg-[#fff5f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c85c6a]"><Trash2 size={14} aria-hidden="true" /></button>
                    </div></td>
                  </tr>
                ))}
                {!loading && !visibleRecords.length && <tr><td colSpan={9} className="px-4 py-14 text-center"><div className="mx-auto max-w-xs"><p className="text-sm font-bold text-[#4e5063]">{loadFailed ? 'Student records unavailable' : query ? 'No matching students' : 'No students registered yet'}</p><p className="mt-1 text-xs leading-5 text-[#999baa]">{loadFailed ? 'Records will load once the database connection (MONGODB_URI) is configured and reachable.' : query ? 'Try a different name, UGR, or phone number.' : 'Registered students will appear here once they are saved.'}</p></div></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#eef0f6] px-5 py-3 text-[11px] text-[#999baa] sm:px-6">Showing {visibleRecords.length} of {records.length} students</div>
        </section>
      </div>
    </div>
  );
}
