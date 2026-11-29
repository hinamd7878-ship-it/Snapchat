// Set this to your deployed Cloudflare Worker URL, e.g.
// https://snapview-api.YOUR-SUBDOMAIN.workers.dev
const API_BASE = window.SNAPVIEW_API_BASE || "https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev";

const form = document.getElementById("lookup-form");
const urlInput = document.getElementById("profile-url");
const searchBtn = document.getElementById("search-btn");
const loading = document.getElementById("loading");
const result = document.getElementById("result");
const errorBox = document.getElementById("error-box");
const image = document.getElementById("profile-image");
const title = document.getElementById("profile-title");
const toast = document.getElementById("toast");
let currentDataUrl = "";
let currentFilename = "snapview-profile.jpg";
let toastTimer;

function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}
function setBusy(busy) {
  searchBtn.disabled = busy;
  searchBtn.querySelector(".btn-label").textContent = busy ? "Searching…" : "View profile picture";
  loading.hidden = !busy;
}
function validSnapchatUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && ["snapchat.com", "www.snapchat.com"].includes(u.hostname);
  } catch { return false; }
}
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = urlInput.value.trim();
  result.hidden = true;
  errorBox.hidden = true;
  if (!validSnapchatUrl(url)) {
    errorBox.textContent = "Please enter a valid Snapchat profile URL beginning with https://www.snapchat.com/";
    errorBox.hidden = false;
    return;
  }
  setBusy(true);
  try {
    const response = await fetch(`${API_BASE}/api/preview`, {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({url})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not find a public profile image.");
    currentDataUrl = `${API_BASE}/api/image?url=${encodeURIComponent(data.imageUrl)}`;
    currentFilename = data.filename || "snapview-profile.jpg";
    image.src = currentDataUrl;
    title.textContent = data.title || "Snapchat profile";
    result.hidden = false;
    result.scrollIntoView({behavior:"smooth", block:"nearest"});
  } catch (err) {
    errorBox.textContent = err.message || "Something went wrong. Please try again.";
    errorBox.hidden = false;
  } finally {
    setBusy(false);
  }
});
document.getElementById("clear-btn").addEventListener("click", () => {
  urlInput.value = "";
  result.hidden = true;
  errorBox.hidden = true;
  urlInput.focus();
});
document.getElementById("download-btn").addEventListener("click", () => {
  if (!currentDataUrl) return notify("Search for a profile image first.");
  const a = document.createElement("a");
  a.href = currentDataUrl;
  a.download = currentFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  notify("Your image download has started.");
});
document.getElementById("copy-btn").addEventListener("click", async () => {
  if (!currentDataUrl) return notify("Search for a profile image first.");
  try {
    const blob = await (await fetch(currentDataUrl)).blob();
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({[blob.type]: blob})]);
      notify("Image copied to clipboard.");
    } else {
      await navigator.clipboard.writeText(currentDataUrl);
      notify("Image data URL copied.");
    }
  } catch {
    try { await navigator.clipboard.writeText(currentDataUrl); notify("Image data URL copied."); }
    catch { notify("Clipboard access is unavailable in this browser."); }
  }
});
