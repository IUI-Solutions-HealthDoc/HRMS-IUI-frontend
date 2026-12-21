"use client";

import { useState } from "react";
import { Download, Eye, FileText } from "lucide-react";
import { readGhostError } from "@/lib/ghost-api";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FIRST_YEAR = 2015;

const controlStyle = {
  padding: "6px 10px",
  borderRadius: 6,
  background: "var(--surface)",
  border: "1px solid var(--border)",
  color: "var(--text)",
  fontSize: 12,
  fontWeight: 600,
};

const actionStyle = {
  ...controlStyle,
  padding: "5px 10px",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  textDecoration: "none",
  whiteSpace: "nowrap",
};

export function currentPeriod() {
  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

export function PayslipPeriodPicker({ period, onChange }) {
  const now = currentPeriod();
  const years = Array.from({ length: now.year - FIRST_YEAR + 1 }, (_, i) => now.year - i);
  const isFuture = (month, year) => year === now.year && month > now.month;

  function changeYear(year) {
    onChange({ year, month: isFuture(period.month, year) ? now.month : period.month });
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-2)" }}>Payslip month</span>
      <select aria-label="Payslip month" style={controlStyle} value={period.month} onChange={(e) => onChange({ ...period, month: Number(e.target.value) })}>
        {MONTHS.map((name, i) => (
          <option key={name} value={i + 1} disabled={isFuture(i + 1, period.year)}>{name}</option>
        ))}
      </select>
      <select aria-label="Payslip year" style={controlStyle} value={period.year} onChange={(e) => changeYear(Number(e.target.value))}>
        {years.map((year) => <option key={year} value={year}>{year}</option>)}
      </select>
    </div>
  );
}

export function PayslipActions({ row, period }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // While a newly picked month loads, rows still carry the previous month's HR copy.
  const hrCopyUrl = row.month === `${MONTHS[period.month - 1]} ${period.year}` ? row.uploaded_payslip_url : null;
  const url = `/api/ghost/payroll/${row.id}/payslip?month=${period.month}&year=${period.year}`;

  async function download() {
    try {
      setBusy(true);
      setError("");
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(readGhostError(await response.json().catch(() => ({})), "Payslip download failed"));
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") || "")?.[1] || "Payslip.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      setError(err.message || "Payslip download failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
        <a href={`${url}&view=1`} target="_blank" rel="noreferrer" style={actionStyle}><Eye size={12} /> View</a>
        <button type="button" onClick={download} disabled={busy} style={{ ...actionStyle, opacity: busy ? 0.6 : 1 }}>
          <Download size={12} /> {busy ? "Preparing..." : "Download"}
        </button>
        {hrCopyUrl ? (
          <a href={hrCopyUrl} target="_blank" rel="noreferrer" style={actionStyle} title="PDF uploaded by HR for this month">
            <FileText size={12} /> HR copy
          </a>
        ) : null}
      </div>
      {error ? <div role="alert" style={{ color: "#DC2626", fontSize: 11, marginTop: 4 }}>{error}</div> : null}
    </div>
  );
}
