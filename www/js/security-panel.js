import { titanApi } from "./apiClient.js";

const panel = document.getElementById("titanSecurityPanel");
if (panel) {
  const tokenInput = document.getElementById("titanOwnerToken");
  const sessionStatus = document.getElementById("titanSessionStatus");
  const details = document.getElementById("titanSecurityDetails");
  const audit = document.getElementById("titanAuditLog");
  const grantScope = document.getElementById("titanGrantScope");
  const grantMinutes = document.getElementById("titanGrantMinutes");
  const providerId = document.getElementById("titanProviderId");
  const providerEnabled = document.getElementById("titanProviderEnabled");
  const providerRequests = document.getElementById("titanProviderRequests");
  const providerTokens = document.getElementById("titanProviderTokens");
  const providerCost = document.getElementById("titanProviderCost");
  const providerInputRate = document.getElementById("titanProviderInputRate");
  const providerOutputRate = document.getElementById("titanProviderOutputRate");
  const providerUsage = document.getElementById("titanProviderUsage");

  function status(message, error = false) {
    sessionStatus.textContent = message;
    sessionStatus.dataset.state = error ? "error" : "normal";
  }

  function renderDetails(data) {
    details.textContent = [
      `Emergency Stop: ${data.emergencyStopped ? "ACTIVE" : "OFF"}`,
      `Active executions: ${data.activeExecutions ?? "—"}`,
      `Permission grants: ${data.permissionCount ?? "—"}`,
      data.stopReason ? `Stop reason: ${data.stopReason}` : ""
    ].filter(Boolean).join("\\n");
  }

  async function loadStatus() {
    const response = await titanApi.request("/api/admin/security/status");
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.error || `Status failed (${response.status}).`);
    renderDetails(data);
    status("Owner session authenticated.");
  }

  document.getElementById("titanSignInBtn")?.addEventListener("click", async () => {
    try {
      titanApi.setToken(tokenInput.value);
      tokenInput.value = "";
      await loadStatus();
    } catch (error) {
      titanApi.clearToken();
      status(error.message, true);
    }
  });

  document.getElementById("titanSignOutBtn")?.addEventListener("click", () => {
    titanApi.clearToken();
    details.textContent = "No active session.";
    audit.textContent = "";
    status("Signed out. Session token cleared from memory.");
  });

  document.getElementById("titanRefreshSecurityBtn")?.addEventListener("click", async () => {
    try {
      await loadStatus();
      const response = await titanApi.request("/api/admin/security/audit");
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Audit request failed.");
      audit.textContent = (data.audit || []).slice(-30).map((entry) =>
        `${new Date(entry.at).toISOString()} · ${entry.type} · ${entry.reason || entry.event || entry.executionId || ""}`
      ).join("\\n") || "No audit events.";
    } catch (error) {
      status(error.message, true);
    }
  });

  document.getElementById("titanGrantBtn")?.addEventListener("click", async () => {
    try {
      const minutes = Number(grantMinutes.value);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error("Grant duration must be 1–1440 minutes.");
      const response = await titanApi.request("/api/admin/permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ route: grantScope.value, ttlMs: minutes * 60 * 1000 })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Permission grant failed.");
      status(`Temporary permission granted for ${minutes} minute(s).`);
      await loadStatus();
    } catch (error) {
      status(error.message, true);
    }
  });

  document.getElementById("titanProviderSaveBtn")?.addEventListener("click", async () => {
    try {
      const id = document.getElementById("titanProviderId").value.trim();
      const enabled = document.getElementById("titanProviderEnabled").checked;
      if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(id)) throw new Error("Enter a valid provider ID.");
      if (enabled && !window.confirm("Enable paid usage under these daily hard caps? This is an explicit spending authorization.")) return;
      const body = {
        enabled,
        maxRequests: Number(document.getElementById("titanProviderRequests").value),
        maxTokens: Number(document.getElementById("titanProviderTokens").value),
        maxCostMicroUsd: Number(document.getElementById("titanProviderCost").value),
        inputRateMicroUsdPerMillion: Number(document.getElementById("titanProviderInputRate").value),
        outputRateMicroUsdPerMillion: Number(document.getElementById("titanProviderOutputRate").value)
      };
      const response = await titanApi.request("/api/admin/providers/" + encodeURIComponent(id) + "/budget", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Provider policy update failed.");
      status("Provider policy saved. No inference was started.");
    } catch (error) { status(error.message, true); }
  });

  document.getElementById("titanProviderUsageBtn")?.addEventListener("click", async () => {
    try {
      const id = document.getElementById("titanProviderId").value.trim();
      if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(id)) throw new Error("Enter a valid provider ID.");
      const response = await titanApi.request("/api/admin/providers/" + encodeURIComponent(id) + "/usage");
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Usage lookup failed.");
      document.getElementById("titanProviderUsage").textContent = JSON.stringify(data.usage, null, 2);
    } catch (error) { status(error.message, true); }
  });

  document.getElementById("titanEmergencyStopBtn")?.addEventListener("click", async () => {
    if (!window.confirm("Activate TITAN Emergency Stop? New protected work will be blocked.")) return;
    try {
      const response = await titanApi.request("/api/admin/emergency-stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Owner activated Emergency Stop from security panel." })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Emergency Stop failed.");
      status("Emergency Stop activated.");
      await loadStatus();
    } catch (error) {
      status(error.message, true);
    }
  });

  document.getElementById("titanEmergencyResetBtn")?.addEventListener("click", async () => {
    if (!window.confirm("Confirm that you have reviewed the situation and want to reset Emergency Stop?")) return;
    try {
      const response = await titanApi.request("/api/admin/emergency-stop/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledged: true })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Emergency Stop reset failed.");
      status("Emergency Stop reset.");
      await loadStatus();
    } catch (error) {
      status(error.message, true);
    }
  });
}
