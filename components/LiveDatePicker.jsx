"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";

/** YYYY-MM-DD of the given moment in the browser's local time zone. */
export function localIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Attendance board for one day. Today is the default and refreshes live;
 * a past day is loaded once with /attendance/today?day=YYYY-MM-DD.
 */
export function useAttendanceBoard(intervalMs = 60000) {
  const [viewDate, setViewDateState] = useState(() => localIsoDate());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const requestRef = useRef(0);
  const isToday = viewDate === localIsoDate();

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    const query = isToday ? "" : `?day=${encodeURIComponent(viewDate)}`;
    try {
      const data = await apiFetch(`/attendance/today${query}`);
      if (requestId !== requestRef.current) return; // an older date answered late
      const recs = data?.records || data;
      setRecords(Array.isArray(recs) ? recs : []);
    } catch (error) {
      if (requestId === requestRef.current && !isToday) setRecords([]);
      throw error;
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [isToday, viewDate]);

  // Only today's board changes, so only today polls.
  usePolling(load, intervalMs, { enabled: isToday });

  useEffect(() => {
    if (!isToday) load().catch(() => {});
  }, [isToday, load]);

  const setViewDate = useCallback((iso) => {
    if (!iso) return;
    const today = localIsoDate();
    setLoading(true);
    setViewDateState(iso > today ? today : iso);
  }, []);

  return { viewDate, setViewDate, isToday, records, loading };
}

function shiftIsoDate(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  return localIsoDate(new Date(y, m - 1, d + days));
}

const arrowStyle = { padding: "6px 10px", fontSize: 14, lineHeight: 1 };

/** Day picker for the live boards: today shows the Live badge, a past day shows a Today button. */
export default function LiveDatePicker({ value, onChange }) {
  const today = localIsoDate();
  const isToday = value === today;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <button type="button" className="btn-ghost" style={arrowStyle} aria-label="Previous day" onClick={() => onChange(shiftIsoDate(value, -1))}>‹</button>
      <input
        type="date"
        className="input"
        aria-label="Attendance date"
        style={{ width: "auto", padding: "6px 10px" }}
        value={value}
        max={today}
        onChange={(event) => onChange(event.target.value)}
      />
      <button type="button" className="btn-ghost" style={arrowStyle} aria-label="Next day" disabled={isToday} onClick={() => onChange(shiftIsoDate(value, 1))}>›</button>
      {isToday ? (
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "6px 14px", borderRadius: 999,
          background: "rgba(16,185,129,0.08)",
          border: "1px solid rgba(16,185,129,0.25)",
        }}>
          <span style={{
            width: 8, height: 8, borderRadius: "50%",
            background: "#10B981",
            boxShadow: "0 0 6px #10B981, 0 0 12px rgba(16,185,129,0.5)",
            animation: "pulse 2s infinite",
            display: "inline-block",
          }} />
          <span style={{ fontSize: 12, color: "#10B981", fontWeight: 700, letterSpacing: "0.05em" }} className="syne">Live</span>
        </div>
      ) : (
        <button type="button" className="btn-ghost" style={{ padding: "6px 12px", fontSize: 12, fontWeight: 600 }} onClick={() => onChange(today)}>Back to Today</button>
      )}
    </div>
  );
}
