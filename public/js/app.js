// ---------- Theme toggle ----------
const themeToggle = document.getElementById("themeToggle");
if (themeToggle) {
  const apply = () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    themeToggle.textContent = isDark ? "☀️" : "🌙";
  };
  apply();
  themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("theme", "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("theme", "dark");
    }
    apply();
  });
}

// ---------- Toast ----------
function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2800);
}

// ---------- Manual sync ----------
const syncBtn = document.getElementById("syncBtn");
if (syncBtn) {
  syncBtn.addEventListener("click", async () => {
    syncBtn.classList.add("syncing");
    syncBtn.disabled = true;
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        showToast(`Synced — ${data.count} activities found`);
        setTimeout(() => window.location.reload(), 600);
      } else if (data.error === "reauth_required") {
        showToast("Your Strava session expired — please reconnect.");
        setTimeout(() => (window.location.href = "/"), 1200);
      } else {
        showToast("Couldn't reach Strava. Please try again.");
      }
    } catch (e) {
      showToast("Network error during sync.");
    } finally {
      syncBtn.classList.remove("syncing");
      syncBtn.disabled = false;
    }
  });
}

const retryBtn = document.getElementById("retryBtn");
if (retryBtn) {
  retryBtn.addEventListener("click", () => window.location.reload());
}

// ---------- Edit modal ----------
const editModal = document.getElementById("editModal");
const editForm = document.getElementById("editForm");
const modalStatus = document.getElementById("modalStatus");

document.querySelectorAll(".activity-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.getElementById("editId").value = chip.dataset.id;
    document.getElementById("editName").value = chip.dataset.name;
    document.getElementById("editType").value = chip.dataset.type;
    document.getElementById("editDescription").value = chip.dataset.description;
    document.getElementById("editVisibility").value = chip.dataset.visibility;
    modalStatus.textContent = "";
    modalStatus.className = "modal-status";
    editModal.classList.add("open");
  });
});

const cancelEdit = document.getElementById("cancelEdit");
if (cancelEdit) {
  cancelEdit.addEventListener("click", () => editModal.classList.remove("open"));
}
if (editModal) {
  editModal.addEventListener("click", (e) => {
    if (e.target === editModal) editModal.classList.remove("open");
  });
}

if (editForm) {
  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("editId").value;
    const saveBtn = document.getElementById("saveEdit");
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving…";
    modalStatus.textContent = "";
    modalStatus.className = "modal-status";

    const payload = {
      name: document.getElementById("editName").value,
      type: document.getElementById("editType").value,
      description: document.getElementById("editDescription").value,
      visibility: document.getElementById("editVisibility").value,
    };

    try {
      const res = await fetch(`/api/activities/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.ok) {
        modalStatus.textContent = "Saved to Strava ✓";
        modalStatus.className = "modal-status success";
        showToast("Activity updated on Strava");
        setTimeout(() => window.location.reload(), 700);
      } else if (data.error === "reauth_required") {
        modalStatus.textContent = "Session expired — please reconnect.";
        modalStatus.className = "modal-status error";
      } else if (data.error === "activity_not_found") {
        modalStatus.textContent = "Activity not found on Strava — it may have been deleted.";
        modalStatus.className = "modal-status error";
      } else {
        modalStatus.textContent = "Couldn't save changes. Please try again.";
        modalStatus.className = "modal-status error";
      }
    } catch (err) {
      modalStatus.textContent = "Network error — changes were not saved.";
      modalStatus.className = "modal-status error";
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save to Strava";
    }
  });
}
