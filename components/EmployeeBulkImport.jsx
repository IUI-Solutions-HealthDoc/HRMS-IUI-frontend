"use client";

import { useState } from "react";
import { apiFetch, getToken, apiUrl } from "@/lib/api";
import Modal from "@/components/ui/Modal";

// Admin / HR: download the import template (empty or filled with existing employees)
// and bulk-add employees from it.
export default function EmployeeBulkImport({ onDone, showToast }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [validated, setValidated] = useState(false);

  async function download(path, fallbackName, label) {
    try {
      const token = getToken();
      const res = await fetch(apiUrl(path), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`${label} download failed`);
      const match = /filename="?([^";]+)"?/i.exec(res.headers.get("Content-Disposition") || "");
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = match ? match[1] : fallbackName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      showToast(error.message || `${label} download failed`, "error");
    }
  }

  const downloadTemplate = () => download("/employees/import-template", "employee_import_template.xlsx", "Template");
  // Existing employees in the same columns as the template (password left blank).
  const downloadExisting = () => download("/employees/export", `employees_${new Date().toISOString().slice(0, 10)}.xlsx`, "Employee list");

  function reset() {
    setOpen(false);
    setFile(null);
    setResult(null);
    setValidated(false);
  }

  async function run(dryRun) {
    if (!file) {
      showToast("Choose the filled .xlsx template first", "error");
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await apiFetch(`/employees/bulk-import?dry_run=${dryRun ? "true" : "false"}`, { method: "POST", body });
      setResult(res);
      if (dryRun) {
        setValidated(Boolean(res.success));
        if (res.success) showToast(`File is valid: ${res.total} employee(s) ready to import`);
      } else if (res.created > 0) {
        showToast(`${res.created} employee(s) added`);
        await onDone?.();
        if (res.success) reset();
      }
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn-ghost" onClick={downloadTemplate}>⬇ Import Template</button>
      <button className="btn-ghost" onClick={downloadExisting} title="All current employees in the import template format">⬇ Download Existing Employees</button>
      <button className="btn-ghost" onClick={() => setOpen(true)}>⬆ Bulk Add Employees</button>
      <EmployeeBulkUpdate onDone={onDone} showToast={showToast} />
      {open ? (
        <Modal
          title="Bulk Add Employees"
          onClose={reset}
          footer={
            <>
              <button className="btn-ghost" onClick={reset} disabled={busy}>Close</button>
              <button className="btn-ghost" onClick={() => run(true)} disabled={busy || !file}>{busy ? "Working..." : "Validate"}</button>
              <button className="btn-primary" onClick={() => run(false)} disabled={busy || !file || !validated}>Import</button>
            </>
          }
        >
          <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 0 }}>
            Download the template, fill it from row 2 (columns marked Required must be filled), then upload it here.
            Username and bank details can be left blank: a username is created automatically and bank details can be added later.
            Click Validate first; Import is enabled once the whole file passes.
          </p>
          <input
            className="input"
            type="file"
            accept=".xlsx"
            onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); setValidated(false); }}
          />
          {result && result.errors?.length ? (
            <div className="table-wrap" style={{ marginTop: 12, maxHeight: 260, overflowY: "auto" }}>
              <table>
                <thead><tr><th>Row</th><th>Field</th><th>Problem</th></tr></thead>
                <tbody>
                  {result.errors.map((err, i) => (
                    <tr key={i}><td>{err.row}</td><td>{err.field || "—"}</td><td>{err.message}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {result && result.success && validated ? (
            <div style={{ marginTop: 12, fontSize: 13 }}>✓ {result.total} employee(s) validated. Click Import to add them.</div>
          ) : null}
        </Modal>
      ) : null}
    </>
  );
}


// HR / Admin: upload the edited "Download Existing Employees" sheet to update those
// employees. Preview first; Apply saves the previewed changes.
function EmployeeBulkUpdate({ onDone, showToast }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  function reset() {
    setOpen(false);
    setFile(null);
    setResult(null);
  }

  async function run(dryRun) {
    if (!file) {
      showToast("Choose the edited employee sheet first", "error");
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await apiFetch(`/employees/bulk-update?dry_run=${dryRun ? "true" : "false"}`, { method: "POST", body });
      setResult(res);
      if (dryRun) {
        if (res.success) showToast(res.to_update ? `${res.to_update} employee(s) will be updated` : "No changes found in this file");
      } else {
        if (res.updated > 0) {
          const review = res.sent_for_review?.length ? `; ${res.sent_for_review.length} sent to Accounts for salary / bank review` : "";
          showToast(`${res.updated} employee(s) updated${review}`);
          await onDone?.();
        }
        if (res.success && !res.sent_for_review?.length) reset();
      }
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  const canApply = result && result.dry_run && result.success && result.to_update > 0;

  return (
    <>
      <button className="btn-ghost" onClick={() => setOpen(true)} title="Upload the edited Download Existing Employees sheet">⬆ Bulk Update Employees</button>
      {open ? (
        <Modal
          title="Bulk Update Existing Employees"
          onClose={reset}
          footer={
            <>
              <button className="btn-ghost" onClick={reset} disabled={busy}>Close</button>
              <button className="btn-ghost" onClick={() => run(true)} disabled={busy || !file}>{busy ? "Working..." : "Preview Changes"}</button>
              <button className="btn-primary" onClick={() => run(false)} disabled={busy || !canApply}>Apply {result?.to_update || ""} Update{result?.to_update === 1 ? "" : "s"}</button>
            </>
          }
        >
          <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 0 }}>
            Download Existing Employees, correct the details in the sheet, then upload it here. Rows are matched on Employee ID
            and the change shows everywhere in the portal. Blank cells keep the saved value; Username and Password are ignored.
            Admin rows are included for reference only, leave them as they are.
            Changing a saved bank detail or base salary goes to Accounts for review, filling an empty bank detail saves directly.
          </p>
          <input
            className="input"
            type="file"
            accept=".xlsx"
            onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); }}
          />
          {result && result.errors?.length ? (
            <div className="table-wrap" style={{ marginTop: 12, maxHeight: 220, overflowY: "auto" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#ef4444", marginBottom: 6 }}>
                {result.dry_run ? "Fix these rows and upload again (nothing was saved):" : "These rows could not be saved:"}
              </div>
              <table>
                <thead><tr><th>Row</th><th>Field</th><th>Problem</th></tr></thead>
                <tbody>
                  {result.errors.map((err, i) => (
                    <tr key={i}><td>{err.row}</td><td>{err.field || "—"}</td><td>{err.message}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {result && result.preview?.length ? (
            <div className="table-wrap" style={{ marginTop: 12, maxHeight: 340, overflowY: "auto" }}>
              <div style={{ fontSize: 13, marginBottom: 6 }}>
                {result.dry_run
                  ? <><b>{result.to_update}</b> employee(s) will change, {result.unchanged} unchanged.</>
                  : <><b>{result.updated}</b> employee(s) updated.</>}
              </div>
              <table>
                <thead><tr><th>Employee</th><th>Field</th><th>Saved now</th><th>New value</th></tr></thead>
                <tbody>
                  {result.preview.flatMap((p) => p.changes.map((c, i) => (
                    <tr key={`${p.emp_id}-${i}`}>
                      <td>{i === 0 ? <><b>{p.emp_id}</b><div style={{ fontSize: 12, color: "var(--muted)" }}>{p.name}</div></> : null}</td>
                      <td>{c.field}</td>
                      <td style={{ color: "var(--muted)" }}>{c.old}</td>
                      <td>
                        <b>{c.new}</b>
                        {c.review ? <div style={{ fontSize: 11, color: "#d97706" }}>Needs Accounts review</div> : null}
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          ) : null}
          {result && !result.dry_run && result.sent_for_review?.length ? (
            <div style={{ marginTop: 10, fontSize: 13, color: "#d97706" }}>
              Sent to Accounts for review: {result.sent_for_review.map((r) => r.emp_id).join(", ")}
            </div>
          ) : null}
        </Modal>
      ) : null}
    </>
  );
}
