let selectedDuration = "1d";
const $ = id => document.getElementById(id);

document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
  $("generatePane").classList.toggle("hidden", tab.dataset.tab !== "generate");
  $("activatePane").classList.toggle("hidden", tab.dataset.tab !== "activate");
}));
document.querySelectorAll(".plan").forEach(plan => plan.addEventListener("click", () => {
  selectedDuration = plan.dataset.duration;
  document.querySelectorAll(".plan").forEach(p => p.classList.toggle("selected", p === plan));
}));

$("generateBtn").addEventListener("click", async () => {
  const token = $("adminToken").value.trim();
  const count = Math.max(1, Math.min(25, Number($("keyCount").value) || 1));
  if (!token) return alert("Enter your admin token first.");
  const btn = $("generateBtn"); btn.disabled = true;
  btn.querySelector("span").textContent = "GENERATING...";
  try {
    const response = await fetch("/api/admin/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-token": token },
      body: JSON.stringify({ duration: selectedDuration, count })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Generation failed.");
    $("keyList").innerHTML = "";
    data.keys.forEach(key => {
      const row = document.createElement("div"); row.className = "key-row";
      const value = document.createElement("span"); value.textContent = key;
      const copy = document.createElement("button"); copy.className = "copy-btn"; copy.textContent = "COPY";
      copy.addEventListener("click", async () => {
        await navigator.clipboard.writeText(key); copy.textContent = "COPIED";
        setTimeout(() => copy.textContent = "COPY", 1200);
      });
      row.append(value, copy); $("keyList").append(row);
    });
    $("generatedResult").classList.remove("hidden");
  } catch (e) { alert(e.message); }
  finally { btn.disabled = false; btn.querySelector("span").textContent = "GENERATE LICENSE KEY"; }
});

function getDeviceId() {
  let id = localStorage.getItem("aenzix_device_id");
  if (!id) {
    id = crypto.randomUUID() + "-" + crypto.randomUUID();
    localStorage.setItem("aenzix_device_id", id);
  }
  return id;
}
$("activateBtn").addEventListener("click", async () => {
  const key = $("licenseKey").value.trim();
  const box = $("activationResult");
  if (!key) { box.textContent = "Please enter your license key."; box.className = "activation-result bad"; box.classList.remove("hidden"); return; }
  const btn = $("activateBtn"); btn.disabled = true;
  btn.querySelector("span").textContent = "VERIFYING...";
  try {
    const response = await fetch("/api/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, deviceId: getDeviceId() })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Activation failed.");
    const expiry = new Date(data.expiresAt).toLocaleString();
    box.textContent = `✓ ${data.message} Your access expires: ${expiry}`;
    box.className = "activation-result good";
  } catch (e) {
    box.textContent = `× ${e.message}`;
    box.className = "activation-result bad";
  } finally {
    box.classList.remove("hidden");
    btn.disabled = false; btn.querySelector("span").textContent = "VERIFY & ACTIVATE";
  }
});
