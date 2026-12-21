import { getGhostSessionToken, jsonResponse } from "@/lib/ghost-session";

// Binary passthrough: proxyGhostRequest reads text, which would corrupt the PDF.
// ?view=1 opens the PDF in the browser instead of downloading it.
export async function GET(request, { params }) {
  const token = await getGhostSessionToken();
  if (!token) return jsonResponse({ error: "Unauthorized" }, 403);

  const { id } = await params;
  if (!/^\d+$/.test(id)) return jsonResponse({ error: "Invalid employee" }, 400);

  const query = new URL(request.url).searchParams;
  const backendUrl = new URL(`/ghost/payroll/${id}/payslip`, process.env.BACKEND_URL || "http://localhost:8000");
  backendUrl.searchParams.set("month", query.get("month") || "");
  backendUrl.searchParams.set("year", query.get("year") || "");

  const response = await fetch(backendUrl, { cache: "no-store", headers: { "X-Ghost-Token": token } });
  const headers = {
    "Content-Type": response.headers.get("content-type") || "application/json",
    "Cache-Control": "private, no-store",
  };
  const disposition = response.headers.get("content-disposition");
  if (disposition) {
    headers["Content-Disposition"] = query.get("view") === "1" ? disposition.replace(/^attachment/, "inline") : disposition;
  }
  return new Response(await response.arrayBuffer(), { status: response.status, headers });
}
