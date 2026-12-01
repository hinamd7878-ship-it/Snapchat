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
let currentSourceProfileUrl = "";

// Read Telegram redirect parameters.
// Example: ?url=https%3A%2F%2Fwww.snapchat.com%2Fadd%2Fusername&tab=stories
const pageParams = new URLSearchParams(window.location.search);
const incomingProfileUrl = pageParams.get("url") || "";
const requestedTab = (pageParams.get("tab") || "").toLowerCase();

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

// Always-visible Stories and Spotlight watch cards, displayed like the DP and cover sections.
const contentShowcase = document.createElement("section");
contentShowcase.id = "snapview-public-content";
contentShowcase.hidden = true;
contentShowcase.style.cssText = `
  margin-top:22px;padding:18px;border:1px solid rgba(180,140,255,.25);
  border-radius:16px;background:rgba(255,255,255,.03);
`;

const showcaseHeading = document.createElement("h3");
showcaseHeading.textContent = "Watch Public Content";
showcaseHeading.style.cssText = "margin:0 0 14px;font-size:18px;color:#f0eaff;";

const showcaseDescription = document.createElement("p");
showcaseDescription.textContent =
  "Choose Stories or Spotlight to open the creator's publicly available Snapchat content below.";
showcaseDescription.style.cssText = "margin:0 0 16px;color:#b9a9d3;font-size:13px;";

const contentChoiceRow = document.createElement("div");
contentChoiceRow.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;";

const contentViewer = document.createElement("div");
contentViewer.id = "snapview-content-viewer";
contentViewer.style.cssText = "margin-top:18px;";

function makeWatchCard(title, description, buttonText, onClick) {
  const card = document.createElement("article");
  card.style.cssText = `
    padding:16px;border:1px solid rgba(180,140,255,.22);border-radius:14px;
    background:rgba(255,255,255,.025);display:flex;flex-direction:column;gap:10px;
  `;
  const heading = document.createElement("h4");
  heading.textContent = title;
  heading.style.cssText = "margin:0;font-size:16px;color:#f0eaff;";
  const detail = document.createElement("p");
  detail.textContent = description;
  detail.style.cssText = "margin:0;min-height:38px;color:#b9a9d3;font-size:12px;line-height:1.5;";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = buttonText;
  button.style.cssText = `
    width:100%;padding:13px;border:0;border-radius:10px;
    background:linear-gradient(90deg,#a879ff,#d08cff);
    color:#171020;font-weight:800;cursor:pointer;
  `;
  button.addEventListener("click", onClick);
  card.append(heading, detail, button);
  return card;
}

function canonicalSnapchatUrl(value) {
  const u = new URL(value);
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length === 2 && parts[0] === "add") {
    u.pathname = `/@${parts[1]}`;
    u.search = "";
    u.hash = "";
  }
  return `https://www.snapchat.com${u.pathname.replace(/\/$/, "")}`;
}

function makeSnapFrame(contentUrl, label) {
  const canonicalUrl = canonicalSnapchatUrl(contentUrl);
  const embedUrl = `${canonicalUrl}/embed`;

  const wrapper = document.createElement("div");
  wrapper.style.cssText = `
    width:100%;max-width:416px;margin:14px auto 0;
    border-radius:14px;background:#08060d;overflow:hidden;
  `;

  const frame = document.createElement("iframe");
  frame.src = embedUrl;
  frame.title = label;
  frame.width = "416";
  frame.height = "692";
  frame.loading = "eager";
  frame.allow = "autoplay; fullscreen; picture-in-picture";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.style.cssText = "display:block;width:100%;max-width:416px;height:692px;border:0;background:#08060d;";
  wrapper.appendChild(frame);

  const open = document.createElement("a");
  open.href = canonicalUrl;
  open.target = "_blank";
  open.rel = "noopener noreferrer";
  open.textContent = `Open ${label} on Snapchat`;
  open.style.cssText = "display:block;padding:12px;color:#d6baff;text-align:center;";
  wrapper.appendChild(open);

  return wrapper;
}

async function showPublicContent(contentType) {
  contentViewer.replaceChildren();

  const heading = document.createElement("h4");
  heading.textContent = contentType === "stories" ? "Public Stories" : "Spotlight Videos";
  heading.style.cssText = "margin:0 0 8px;color:#f0eaff;font-size:17px;";
  const status = document.createElement("p");
  status.textContent = contentType === "stories"
    ? "Loading publicly available Stories…"
    : "Loading publicly available Spotlight videos…";
  status.style.cssText = "margin:0;color:#b9a9d3;font-size:13px;";
  contentViewer.append(heading, status);

  if (!currentSourceProfileUrl) {
    status.textContent = "Search a Snapchat public profile first.";
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/api/public-content`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: currentSourceProfileUrl })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Could not retrieve public content.");

    const items = contentType === "stories"
      ? (Array.isArray(data.stories) ? data.stories : [])
      : (Array.isArray(data.spotlights) ? data.spotlights : []);

    // The profile embed is a useful Stories fallback, but it is not an individual story item.
    if (!items.length && contentType === "stories") {
      const profileResponse = await fetch(`${API_BASE}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: currentSourceProfileUrl })
      });
      const profileData = await profileResponse.json().catch(() => ({}));
      if (profileResponse.ok && profileData.embedUrl) {
        items.push(profileData.embedUrl);
      }
    }

    status.remove();

    if (!items.length) {
      const note = document.createElement("p");
      note.textContent = contentType === "stories"
        ? "No individual public Story links were exposed by Snapchat for this profile."
        : "No individual public Spotlight links were exposed by Snapchat for this profile.";
      note.style.cssText = "color:#b9a9d3;font-size:13px;";
      contentViewer.appendChild(note);
      const open = document.createElement("a");
      open.href = canonicalSnapchatUrl(currentSourceProfileUrl);
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      open.textContent = `Open ${contentType === "stories" ? "Stories" : "Spotlight"} on Snapchat`;
      open.style.cssText = "display:inline-block;margin-top:8px;color:#d6baff;";
      contentViewer.appendChild(open);
      return;
    }

    let index = 0;
    const playerHost = document.createElement("div");
    playerHost.style.cssText = "margin-top:12px;";
    const controls = document.createElement("div");
    controls.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;";
    const previous = document.createElement("button");
    const next = document.createElement("button");
    const counter = document.createElement("span");
    const download = document.createElement("button");
    const controlStyle = "padding:11px 14px;border:0;border-radius:10px;background:linear-gradient(90deg,#a879ff,#d08cff);color:#171020;font-weight:800;cursor:pointer;";
    [previous, next, download].forEach(button => {
      button.type = "button";
      button.style.cssText = controlStyle;
    });
    previous.textContent = "← Previous";
    next.textContent = "Next →";
    download.textContent = "⬇ Download this item";
    counter.style.cssText = "color:#d9c9ef;font-size:13px;white-space:nowrap;";
    controls.append(previous, counter, next);

    const downloadRow = document.createElement("div");
    downloadRow.style.cssText = "display:flex;justify-content:center;margin-top:10px;";
    downloadRow.appendChild(download);
    contentViewer.append(playerHost, controls, downloadRow);

    function renderItem() {
      const itemUrl = items[index];
      playerHost.replaceChildren();
      downloadRow.replaceChildren(download);

      const itemTitle = document.createElement("p");
      itemTitle.textContent = `${contentType === "stories" ? "Story" : "Spotlight"} ${index + 1}`;
      itemTitle.style.cssText = "margin:0 0 8px;color:#f0eaff;font-weight:700;";
      playerHost.appendChild(itemTitle);
      playerHost.appendChild(makeSnapFrame(itemUrl, `${contentType} ${index + 1}`));

      counter.textContent = `${index + 1} / ${items.length}`;
      previous.disabled = index === 0;
      next.disabled = index === items.length - 1;
      previous.style.opacity = previous.disabled ? "0.4" : "1";
      next.style.opacity = next.disabled ? "0.4" : "1";
      download.disabled = false;
      download.textContent = "⬇ Download this item";
      download.onclick = async () => {
        download.disabled = true;
        download.textContent = "Checking…";
        try {
          const mediaResponse = await fetch(`${API_BASE}/api/public-media`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: itemUrl })
          });
          const media = await mediaResponse.json().catch(() => ({}));
          if (!mediaResponse.ok || !media.available || !media.mediaUrl) {
            throw new Error(media.error || "Snapchat does not expose a direct downloadable video for this item.");
          }
          const link = document.createElement("a");
          link.href = media.mediaUrl;
          link.download = `snapview-${contentType}-${index + 1}.mp4`;
          link.textContent = "Download MP4";
          link.style.cssText = "display:inline-block;margin-top:8px;color:#d6baff;font-weight:700;";
          downloadRow.replaceChildren(link);
        } catch (error) {
          download.textContent = "Download unavailable";
          download.disabled = false;
          download.title = error.message || "No direct public video file is available.";
          let message = downloadRow.querySelector("[data-download-error]");
          if (!message) {
            message = document.createElement("p");
            message.dataset.downloadError = "true";
            message.style.cssText = "margin:8px 0 0;color:#ffb7c0;font-size:12px;text-align:center;";
            downloadRow.appendChild(message);
          }
          message.textContent = error.message || "Snapchat has not exposed a direct downloadable video file for this item.";
        }
      };
    }

    previous.addEventListener("click", () => {
      if (index > 0) { index--; renderItem(); }
    });
    next.addEventListener("click", () => {
      if (index < items.length - 1) { index++; renderItem(); }
    });

    // Touch swipe gestures: swipe left for next, right for previous.
    let touchStartX = 0;
    playerHost.addEventListener("touchstart", event => {
      touchStartX = event.changedTouches[0]?.screenX || 0;
    }, { passive: true });
    playerHost.addEventListener("touchend", event => {
      const endX = event.changedTouches[0]?.screenX || 0;
      const delta = endX - touchStartX;
      if (Math.abs(delta) < 55) return;
      if (delta < 0 && index < items.length - 1) { index++; renderItem(); }
      if (delta > 0 && index > 0) { index--; renderItem(); }
    }, { passive: true });

    renderItem();
  } catch (error) {
    status.textContent = error.message || "Could not load public content.";
  }
}

contentChoiceRow.append(
  makeWatchCard(
    "📖 Stories",
    "Watch Stories the creator has shared publicly.",
    "▶ Watch Stories",
    () => showPublicContent("stories")
  ),
  makeWatchCard(
    "🎬 Spotlight",
    "Watch Spotlight content featured on the public profile.",
    "▶ Watch Spotlight",
    () => showPublicContent("spotlight")
  )
);

contentShowcase.append(showcaseHeading, showcaseDescription, contentChoiceRow, contentViewer);
result.insertAdjacentElement("afterend", contentShowcase);

// Search profile
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const url = urlInput.value.trim();

  result.hidden = true;
  contentShowcase.hidden = true;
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
        contentShowcase.hidden = false;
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

    // Show profile area and public-content watch cards even if images are absent.
    if (!profileSource) {
      image.hidden = true;
    } else {
      image.hidden = false;
    }

    result.hidden = false;
    contentShowcase.hidden = false;
    result.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });

    // Telegram can request the Stories player to open automatically.
    if (requestedTab === "stories") {
      showPublicContent("stories");
    } else if (requestedTab === "spotlight") {
      showPublicContent("spotlight");
    }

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
  contentShowcase.hidden = true;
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
