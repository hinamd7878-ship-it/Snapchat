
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

let currentDataUrl = "";
let currentFilename = "snapview-profile.jpg";
let toastTimer = null;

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

    searchBtn.querySelector(".btn-label").textContent =
        busy ? "Searching..." : "View profile picture";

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

// Search profile
form.addEventListener("submit", async (event) => {

    event.preventDefault();

    const url = urlInput.value.trim();

    result.hidden = true;
    errorBox.hidden = true;

    currentDataUrl = "";

    if (!validSnapchatUrl(url)) {
        errorBox.textContent =
            "Please enter a valid Snapchat profile URL, for example https://www.snapchat.com/add/username";

        errorBox.hidden = false;
        return;
    }

    setBusy(true);

    try {

        const response = await fetch(`${API_BASE}/api/preview`, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                url: url
            })
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                "Invalid response from Cloudflare Worker."
            );
        }

        if (!response.ok) {
            throw new Error(
                data.error || `Server error: ${response.status}`
            );
        }

        if (!data.imageUrl) {
            throw new Error(
                "No public profile image URL was returned."
            );
        }

        currentDataUrl =
            `${API_BASE}/api/image?url=${encodeURIComponent(data.imageUrl)}`;

        currentFilename =
            data.filename || "snapview-profile.jpg";

        // Load image before showing result
        image.onload = () => {
            result.hidden = false;

            result.scrollIntoView({
                behavior: "smooth",
                block: "nearest"
            });
        };

        image.onerror = () => {
            result.hidden = true;

            errorBox.textContent =
                "Profile image could not be loaded. Please try another public profile.";

            errorBox.hidden = false;

            currentDataUrl = "";
        };

        title.textContent =
            data.title || "Snapchat profile";

        image.src = currentDataUrl;

    } catch (error) {

        console.error("SnapView API Error:", error);

        if (error instanceof TypeError) {
            errorBox.textContent =
                "Failed to connect to Cloudflare Worker. Check Worker URL, deployment and CORS settings.";
        } else {
            errorBox.textContent =
                error.message || "Something went wrong. Please try again.";
        }

        errorBox.hidden = false;

    } finally {

        setBusy(false);

    }

});

// Clear input
document.getElementById("clear-btn").addEventListener("click", () => {

    urlInput.value = "";

    result.hidden = true;
    errorBox.hidden = true;

    image.removeAttribute("src");

    currentDataUrl = "";

    urlInput.focus();

});

// Download image
document.getElementById("download-btn").addEventListener("click", async () => {

    if (!currentDataUrl) {
        notify("Search for a profile image first.");
        return;
    }

    try {

        const response = await fetch(currentDataUrl);

        if (!response.ok) {
            throw new Error("Image download failed.");
        }

        const blob = await response.blob();

        const blobUrl = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = blobUrl;
        link.download = currentFilename;

        document.body.appendChild(link);

        link.click();
        link.remove();

        URL.revokeObjectURL(blobUrl);

        notify("Image download started.");

    } catch (error) {

        console.error(error);

        notify("Download failed. Please try again.");

    }

});

// Copy image
document.getElementById("copy-btn").addEventListener("click", async () => {

    if (!currentDataUrl) {
        notify("Search for a profile image first.");
        return;
    }

    try {

        const response = await fetch(currentDataUrl);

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

            notify("Image copied successfully.");

        } else {

            await navigator.clipboard.writeText(currentDataUrl);

            notify("Image link copied.");

        }

    } catch (error) {

        console.error(error);

        notify("Copy failed. Check browser clipboard permissions.");

    }

});
