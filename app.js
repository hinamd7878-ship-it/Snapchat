const API_BASE = "https://patient-math-d324.gith3620.workers.dev";

const form = document.getElementById("lookup-form");
const urlInput = document.getElementById("profile-url");
const searchBtn = document.getElementById("search-btn");
const loading = document.getElementById("loading");
const result = document.getElementById("result");
const errorBox = document.getElementById("error-box");
const image = document.getElementById("profile-image");
const title = document.getElementById("profile-title");
const toast = document.getElementById("toast");

let currentProfileUrl = "";
let currentBannerUrl = "";
let currentFilename = "snapview-profile";
let toastTimer = null;
let selectedTab = "profile";
let currentSourceProfileUrl = "";

// Read Telegram redirect parameters.
// Example: ?url=https%3A%2F%2Fwww.snapchat.com%2Fadd%2Fusername&tab=stories
const pageParams = new URLSearchParams(window.location.search);
const incomingProfileUrl = pageParams.get("url") || "";
const requestedTab = (pageParams.get("tab") || "profile").toLowerCase();

// Notifications
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}

// Loading state
function setBusy(busy) {
  searchBtn.disabled = busy;

  const label = searchBtn.querySelector(".btn-label");
  if (label) {
    label.textContent = busy ? "Searching..." : "View profile picture";
  }

  loading.hidden = !busy;
}

// Validate Snapchat URL
function validSnapchatUrl(value) {
  try {
    const u = new URL(value);

    return (
      u.protocol === "https:" &&
      ["snapchat.com", "www.snapchat.com"].includes(u.hostname) &&
      u.pathname.startsWith("/add/") &&
      u.pathname.split("/").filter(Boolean).length === 2
    );
  } catch {
    return false;
  }
}

// Get a safe username-based filename
function getProfileFilename(profileUrl) {
  try {
    const parsed = new URL(profileUrl);
    const username = parsed.pathname.split("/").filter(Boolean)[1];
    return (username || "snapview-profile").replace(/[^a-z0-9_-]/gi, "-");
  } catch {
    return "snapview-profile";
  }
}

// Build image proxy URL
function getImageProxyUrl(imageUrl) {
  return `${API_BASE}/api/image?url=${encodeURIComponent(imageUrl)}`;
}

// Download an image
async function downloadImage(imageUrl, filename) {
  if (!imageUrl) {
    notify("This image is not available.");
    return;
  }

  const response = await fetch(imageUrl);

  if (!response.ok) {
    throw new Error("Image download failed.");
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

// Create banner preview section dynamically.
const bannerSection = document.createElement("section");

bannerSection.id = "banner-section";
bannerSection.hidden = true;

bannerSection.style.cssText = `
  margin-top: 24px;
  padding: 18px;
  border: 1px solid rgba(180, 140, 255, 0.25);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.03);
`;

const bannerHeading = document.createElement("h3");
bannerHeading.textContent = "Profile Banner";
bannerHeading.style.cssText = `
  margin: 0 0 14px;
  font-size: 17px;
`;

const bannerImage = document.createElement("img");
bannerImage.alt = "Snapchat profile banner";
bannerImage.style.cssText = `
  display: block;
  width: 100%;
  max-height: 260px;
  object-fit: contain;
  border-radius: 10px;
  background: rgba(0,0,0,0.2);
`;

const bannerDownloadButton = document.createElement("button");
bannerDownloadButton.type = "button";
bannerDownloadButton.textContent = "Download Banner";
bannerDownloadButton.style.cssText = `
  display: block;
  width: 100%;
  margin-top: 14px;
  padding: 13px;
  border: 0;
  border-radius: 10px;
  background: linear-gradient(90deg, #a879ff, #d08cff);
  color: #171020;
  font-weight: 700;
  cursor: pointer;
`;

const bannerUnavailable = document.createElement("p");
bannerUnavailable.textContent =
  "No publicly accessible banner was found for this profile.";
bannerUnavailable.style.cssText = `
  margin: 0;
  color: #b9a9d3;
  font-size: 14px;
`;

bannerSection.append(
  bannerHeading,
  bannerImage,
  bannerDownloadButton,
  bannerUnavailable
);

result.appendChild(bannerSection);

// Create Profile / Stories tabs with Snapchat public embeds.
const contentTabs = document.createElement("section");
contentTabs.id = "snapview-content-tabs";
contentTabs.hidden = true;
contentTabs.style.cssText = `
  margin-top: 22px;
  padding: 18px;
  border: 1px solid rgba(180, 140, 255, 0.25);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.03);
`;

const tabsNav = document.createElement("div");
tabsNav.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px;";

const tabsPanel = document.createElement("div");
tabsPanel.style.cssText = "color:#c9bbdc;font-size:14px;line-height:1.6;";

const tabButtons = {};

function makeSnapFrame(contentUrl, label) {
  const wrapper = document.createElement("div");
  wrapper.style.cssText = `
    width:100%; max-width:416px; min-height:692px; margin:0 auto 18px;
    overflow:hidden; border-radius:14px; background:#08060d;
  `;

  const frame = document.createElement("iframe");
  const embedUrl = contentUrl.replace(/\/+$/, "") + "/embed";
  frame.src = embedUrl;
  frame.title = label;
  frame.width = "416";
  frame.height = "692";
  frame.loading = "lazy";
  frame.allow = "autoplay; fullscreen; picture-in-picture";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.style.cssText = "display:block;width:100%;max-width:416px;height:692px;border:0;background:#08060d;";
  wrapper.appendChild(frame);

  const fallback = document.createElement("a");
  fallback.href = contentUrl;
  fallback.target = "_blank";
  fallback.rel = "noopener noreferrer";
  fallback.textContent = `If ${label} does not load, open it on Snapchat`;
  fallback.style.cssText = "display:block;padding:12px;color:#d6baff;text-align:center;";
  wrapper.appendChild(fallback);

  return wrapper;
}
async function resolveSnapchatEmbed(contentUrl) {
  const response = await fetch(`${API_BASE}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: contentUrl })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.embedUrl) {
    throw new Error(data.error || "This Snapchat link cannot be embedded.");
  }
  return data.embedUrl;
}

async function addPublicDownloadOption(container, contentUrl) {
  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;margin:14px 0;";
  const downloadButton = document.createElement("button");
  downloadButton.type = "button";
  downloadButton.textContent = "⬇️ Check Download Availability";
  downloadButton.style.cssText = `
    padding:11px 16px;border:0;border-radius:10px;
    background:linear-gradient(90deg,#a879ff,#d08cff);
    color:#171020;font-weight:700;cursor:pointer;
  `;
  const status = document.createElement("span");
  status.style.cssText = "align-self:center;color:#c9bbdc;font-size:13px;";
  downloadButton.addEventListener("click", async () => {
    downloadButton.disabled = true;
    status.textContent = "Checking public media…";
    try {
      const response = await fetch(`${API_BASE}/api/public-media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: contentUrl })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.available || !data.mediaUrl) {
        status.textContent = data.error || "Direct download is not available for this content.";
        return;
      }
      const link = document.createElement("a");
      link.href = data.mediaUrl;
      link.download = "snapview-public-content.mp4";
      link.textContent = "⬇️ Download video";
      link.style.cssText = "color:#d6baff;font-weight:700;";
      actions.replaceChildren(link);
    } catch (error) {
      status.textContent = error.message || "Could not check download availability.";
    } finally {
      downloadButton.disabled = false;
    }
  });
  actions.append(downloadButton, status);
  container.appendChild(actions);
}

function showTab(tabName) {
  selectedTab = tabName;

  Object.entries(tabButtons).forEach(([name, button]) => {
    const active = name === tabName;
    button.style.background = active
      ? "linear-gradient(90deg, #a879ff, #d08cff)"
      : "rgba(255,255,255,0.06)";
    button.style.color = active ? "#171020" : "#eee5ff";
    button.style.borderColor = active ? "transparent" : "rgba(180,140,255,0.25)";
  });

  tabsPanel.replaceChildren();

  if (tabName === "profile") {
    const note = document.createElement("p");
    note.textContent = "Profile Picture and Profile Banner are shown above when publicly available.";
    tabsPanel.appendChild(note);
    return;
  }

  if (tabName === "stories") {
    const note = document.createElement("p");
    note.textContent = "Public Stories from this profile (if Snapchat makes them available for embedding) appear below.";
    tabsPanel.appendChild(note);

    if (!currentSourceProfileUrl) {
      note.textContent = "Search a Snapchat public profile first.";
      return;
    }

    const loadingNote = document.createElement("p");
    loadingNote.textContent = "Loading Snapchat public profile embed…";
    tabsPanel.appendChild(loadingNote);

    resolveSnapchatEmbed(currentSourceProfileUrl)
      .then(async (embedUrl) => {
        if (selectedTab !== "stories") return;
        loadingNote.remove();
        tabsPanel.appendChild(makeSnapFrame(embedUrl, "Snapchat public profile and Stories"));
        await addPublicDownloadOption(tabsPanel, currentSourceProfileUrl);
      })
      .catch((error) => {
        loadingNote.textContent = `${error.message} You can open the public profile directly on Snapchat.`;
        const link = document.createElement("a");
        link.href = currentSourceProfileUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open Snapchat profile";
        link.style.cssText = "display:inline-block;margin-top:10px;color:#c9a7ff;";
        tabsPanel.appendChild(link);
      });
    return;
  }


  if (tabName === "spotlight") {
    const note = document.createElement("p");
    note.textContent = "Loading publicly listed Spotlight videos from this profile…";
    tabsPanel.appendChild(note);

    if (!currentSourceProfileUrl) {
      note.textContent = "Search a Snapchat public profile first.";
      return;
    }

    fetch(`${API_BASE}/api/public-content`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: currentSourceProfileUrl })
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not load public content.");
        return data;
      })
      .then((data) => {
        if (selectedTab !== "spotlight") return;
        note.remove();
        const items = Array.isArray(data.spotlights) ? data.spotlights : [];
        if (!items.length) {
          const empty = document.createElement("p");
          empty.textContent = "Snapchat did not expose any embeddable Spotlight links on this public profile. Only Spotlight videos publicly listed by Snapchat can appear here.";
          tabsPanel.appendChild(empty);
          const open = document.createElement("a");
          open.href = currentSourceProfileUrl;
          open.target = "_blank";
          open.rel = "noopener noreferrer";
          open.textContent = "Open public profile on Snapchat";
          open.style.cssText = "display:inline-block;margin-top:8px;color:#c9a7ff;";
          tabsPanel.appendChild(open);
          return;
        }
        items.forEach((item, index) => {
          const heading = document.createElement("p");
          heading.textContent = `Spotlight ${index + 1}`;
          heading.style.cssText = "font-weight:700;margin:18px 0 8px;";
          tabsPanel.appendChild(heading);
          tabsPanel.appendChild(makeSnapFrame(item, `Snapchat Spotlight ${index + 1}`));
        });
      })
      .catch((error) => {
        note.textContent = `${error.message} Open the profile directly on Snapchat to view its public Spotlight content.`;
      });
    return;
  }

}

[
  ["profile", "Profile"],
  ["stories", "Stories"],
  ["spotlight", "Spotlight"]
].forEach(([name, label]) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.style.cssText = `
    padding:10px 18px;border:1px solid rgba(180,140,255,.25);
    border-radius:10px;background:rgba(255,255,255,.06);
    color:#eee5ff;font-weight:700;cursor:pointer;
  `;
  button.addEventListener("click", () => showTab(name));
  tabButtons[name] = button;
  tabsNav.appendChild(button);
});

contentTabs.append(tabsNav, tabsPanel);
result.insertAdjacentElement("afterend", contentTabs);

// Search profile
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const url = urlInput.value.trim();

  result.hidden = true;
  contentTabs.hidden = true;
  errorBox.hidden = true;

  currentProfileUrl = "";
  currentBannerUrl = "";
  currentSourceProfileUrl = url;

  bannerSection.hidden = true;
  image.hidden = false;
  bannerImage.removeAttribute("src");

  if (!validSnapchatUrl(url)) {
    errorBox.textContent =
      "Please enter a valid Snapchat profile URL, for example https://www.snapchat.com/add/username";

    errorBox.hidden = false;
    return;
  }

  currentFilename = getProfileFilename(url);
  setBusy(true);

  try {
    const response = await fetch(`${API_BASE}/api/preview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ url })
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Invalid response from Cloudflare Worker.");
    }

    if (!response.ok) {
      throw new Error(data.error || `Server error: ${response.status}`);
    }

    // Support old imageUrl response as a fallback.
    const profileSource = data.profileImageUrl || data.imageUrl || null;
    const bannerSource = data.bannerImageUrl || null;

    title.textContent = data.title || "Snapchat profile";

    // Profile picture
    if (profileSource) {
      currentProfileUrl = getImageProxyUrl(profileSource);

      image.onload = () => {
        result.hidden = false;
        contentTabs.hidden = false;
        result.scrollIntoView({
          behavior: "smooth",
          block: "nearest"
        });
      };

      image.onerror = () => {
        currentProfileUrl = "";

        errorBox.textContent =
          "Profile picture could not be loaded.";

        errorBox.hidden = false;
      };

      image.src = currentProfileUrl;
    } else {
      image.removeAttribute("src");
      image.alt = "Profile picture unavailable";
    }

    // Profile banner
    if (bannerSource) {
      currentBannerUrl = getImageProxyUrl(bannerSource);

      bannerImage.onload = () => {
        bannerImage.hidden = false;
        bannerDownloadButton.hidden = false;
        bannerUnavailable.hidden = true;
        bannerSection.hidden = false;
      };

      bannerImage.onerror = () => {
        currentBannerUrl = "";
        bannerImage.hidden = true;
        bannerDownloadButton.hidden = true;
        bannerUnavailable.hidden = false;
        bannerSection.hidden = false;
      };

      bannerImage.hidden = false;
      bannerDownloadButton.hidden = false;
      bannerUnavailable.hidden = true;
      bannerImage.src = currentBannerUrl;
    } else {
      currentBannerUrl = "";
      bannerImage.hidden = true;
      bannerDownloadButton.hidden = true;
      bannerUnavailable.hidden = false;
      bannerSection.hidden = false;
    }

    // Show profile area and content tabs even if Snapchat exposes no images.
    if (!profileSource) {
      image.hidden = true;
    } else {
      image.hidden = false;
    }

    result.hidden = false;
    contentTabs.hidden = false;
    result.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });

    showTab(
      ["profile", "stories", "spotlight"].includes(selectedTab)
        ? selectedTab
        : "profile"
    );

  } catch (error) {
    console.error("SnapView API Error:", error);

    errorBox.textContent =
      error instanceof TypeError
        ? "Failed to connect to Cloudflare Worker. Check Worker URL and CORS settings."
        : error.message || "Something went wrong. Please try again.";

    errorBox.hidden = false;

  } finally {
    setBusy(false);
  }
});

// Clear input
document.getElementById("clear-btn").addEventListener("click", () => {
  urlInput.value = "";

  result.hidden = true;
  contentTabs.hidden = true;
  errorBox.hidden = true;

  image.removeAttribute("src");
  bannerImage.removeAttribute("src");

  bannerSection.hidden = true;

  currentProfileUrl = "";
  currentBannerUrl = "";
  currentSourceProfileUrl = "";
  currentFilename = "snapview-profile";

  urlInput.focus();
});

// Download profile picture
document.getElementById("download-btn").addEventListener("click", async () => {
  try {
    await downloadImage(
      currentProfileUrl,
      `${currentFilename}-picture.jpg`
    );

    notify("Profile picture download started.");
  } catch (error) {
    console.error(error);
    notify("Profile picture download failed.");
  }
});

// Download banner
bannerDownloadButton.addEventListener("click", async () => {
  try {
    await downloadImage(
      currentBannerUrl,
      `${currentFilename}-banner.jpg`
    );

    notify("Banner download started.");
  } catch (error) {
    console.error(error);
    notify("Banner download failed.");
  }
});

// Copy profile picture
document.getElementById("copy-btn").addEventListener("click", async () => {
  if (!currentProfileUrl) {
    notify("Profile picture is not available.");
    return;
  }

  try {
    const response = await fetch(currentProfileUrl);

    if (!response.ok) {
      throw new Error("Could not fetch image.");
    }

    const blob = await response.blob();

    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({
          [blob.type]: blob
        })
      ]);

      notify("Profile picture copied successfully.");
    } else {
      await navigator.clipboard.writeText(currentProfileUrl);
      notify("Profile image link copied.");
    }
  } catch (error) {
    console.error(error);
    notify("Copy failed. Check browser clipboard permissions.");
  }
});

// Telegram website redirect support:
// Automatically fill the Snapchat URL and start the profile lookup.
if (incomingProfileUrl) {
  if (validSnapchatUrl(incomingProfileUrl)) {
    urlInput.value = incomingProfileUrl;

    if (["profile", "stories", "spotlight"].includes(requestedTab)) {
      selectedTab = requestedTab;
    } else {
      selectedTab = "profile";
    }

    // Wait for the page controls to be ready, then submit the form.
    window.addEventListener("load", () => {
      form.requestSubmit();
    }, { once: true });
  } else {
    errorBox.textContent =
      "The Snapchat link received from Telegram is not a valid public profile URL.";
    errorBox.hidden = false;
  }
} else if (["profile", "stories", "spotlight"].includes(requestedTab)) {
  selectedTab = requestedTab;
}
