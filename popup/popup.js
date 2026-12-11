const $ = (id) => document.getElementById(id);
let activeView = "active";
let editingId = null;
let clearAllArmed = false;
let clearAllTimer = null;

function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 1800);
}

function sanitizeHttpUrl(url) {
  try {
    const u = new URL((url || "").trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}

function toDateInputVal(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromDateInputVal(str) {
  if (!str) return 0;
  const [y, m, d] = str.split("-").map(Number);
  if (!y || !m || !d) return 0;
  return new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
}

function syncDefaultDate() {
  const mode = $("sDays").value;
  const now = new Date();
  if (mode === "7" || mode === "14" || mode === "30") {
    now.setDate(now.getDate() + Number(mode));
    $("sEndDate").value = toDateInputVal(now.getTime());
  } else if (mode === "sub_weekly") {
    now.setDate(now.getDate() + 7);
    $("sEndDate").value = toDateInputVal(now.getTime());
  } else if (mode === "sub_monthly") {
    now.setMonth(now.getMonth() + 1);
    $("sEndDate").value = toDateInputVal(now.getTime());
  } else if (mode === "sub_annual") {
    now.setFullYear(now.getFullYear() + 1);
    $("sEndDate").value = toDateInputVal(now.getTime());
  } else if (!$("sEndDate").value) {
    now.setDate(now.getDate() + 7);
    $("sEndDate").value = toDateInputVal(now.getTime());
  }
}

function monthlyEquivalent(e) {
  const p = Number(e.price) || 0;
  if (e.cycle === "weekly") return (p * 52) / 12;
  if (e.cycle === "annual") return p / 12;
  return p;
}

function formatDayDiff(endMs) {
  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  const targetDay = new Date(endMs);
  targetDay.setHours(0, 0, 0, 0);
  return Math.round((targetDay.getTime() - startToday.getTime()) / 86400000);
}

function escapeIcsText(s) {
  return String(s || "").replace(/[\\,;]/g, "\\$&").replace(/\r?\n/g, " ");
}

function downloadIcs(e) {
  const reminderMs = Math.max(Date.now() + 60000, (e.endMs || Date.now() + 86400000) - 24 * 3600000);
  const fmtUtc = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const dtStamp = fmtUtc(Date.now());
  const dtStart = fmtUtc(reminderMs);
  const dtEnd = fmtUtc(reminderMs + 3600000);
  const uid = `${e.id || Date.now()}@renewshield.local`;
  const kindWord = e.kind === "trial" ? "Trial" : "Subscription Renewal";
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RenewShield//MV3 Extension//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(`Cancel ${e.name} ${kindWord} (${e.currency || "$"}${e.price})`)}`,
    `DESCRIPTION:${escapeIcsText(`Cancel URL: ${e.cancelUrl || "Not specified"}`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(`RenewShield reminder: ${e.name}`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const blobUrl = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = `cancel-${(e.name || "entry").replace(/\W+/g, "-")}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

async function render() {
  const { rsEntries = [], rsSaved = 0 } = await chrome.storage.local.get(["rsEntries", "rsSaved"]);
  const activeSubs = rsEntries.filter((e) => e.status === "active" && e.kind === "sub");
  const activeList = rsEntries.filter((e) => e.status === "active").sort((a, b) => (a.endMs || 9e15) - (b.endMs || 9e15));
  const cancelledList = rsEntries.filter((e) => e.status === "cancelled").sort((a, b) => (b.cancelledAt || 0) - (a.cancelledAt || 0));

  const mo = activeSubs.reduce((sum, e) => sum + monthlyEquivalent(e), 0);
  const primaryCurr = activeSubs[0]?.currency || "$";
  $("moSpend").textContent = `${primaryCurr}${mo.toFixed(2)}`;
  $("totSaved").textContent = `${primaryCurr}${Number(rsSaved || 0).toFixed(0)}`;

  $("tabActive").textContent = `Active (${activeList.length})`;
  $("tabCancelled").textContent = `Cancelled (${cancelledList.length})`;

  const list = $("entryList");
  list.textContent = "";
  const shown = activeView === "active" ? activeList : cancelledList;

  if (!shown.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = activeView === "active"
      ? "No active trials or subscriptions logged yet."
      : "No cancelled entries in history yet.";
    list.appendChild(empty);
    return;
  }

  shown.forEach((e) => {
    const wrapper = document.createElement("div");
    wrapper.className = "col";
    wrapper.style.gap = "4px";

    const row = document.createElement("div");
    row.className = "list-item";

    const left = document.createElement("div");
    left.className = "truncate";
    left.style.flex = "1";

    const nameEl = document.createElement("div");
    nameEl.style.fontWeight = "600";
    nameEl.className = "truncate";
    const cycleSuffix = e.kind === "sub"
      ? (e.cycle === "weekly" ? "/wk" : e.cycle === "annual" ? "/yr" : "/mo")
      : "";
    nameEl.textContent = `${e.name} · ${e.currency || "$"}${e.price}${cycleSuffix}`;

    const subEl = document.createElement("div");
    let statusText = "";
    let urgent = false;
    if (e.status === "cancelled") {
      statusText = e.cancelledAt
        ? `Cancelled ${new Date(e.cancelledAt).toLocaleDateString()}`
        : "Cancelled";
    } else if (e.kind === "trial") {
      const d = formatDayDiff(e.endMs);
      if (d < 0) {
        statusText = `Expired ${Math.abs(d)}d ago`;
        urgent = true;
      } else if (d === 0) {
        statusText = "Ends today!";
        urgent = true;
      } else {
        statusText = `${d}d left in trial`;
        urgent = d <= 2;
      }
    } else {
      const cycleLabel = e.cycle === "weekly" ? "Weekly" : e.cycle === "annual" ? "Annual" : "Monthly";
      if (e.endMs > 0) {
        const d = formatDayDiff(e.endMs);
        const rTxt = d < 0 ? `past due ${Math.abs(d)}d ago` : d === 0 ? "renews today!" : `renews in ${d}d`;
        statusText = `${cycleLabel} · ${rTxt}`;
        urgent = d <= 2;
      } else {
        statusText = `${cycleLabel} subscription`;
      }
    }
    subEl.style.cssText = `font-size:11px;color:${urgent ? "#EF4444" : "var(--muted)"}`;
    subEl.textContent = statusText;
    left.append(nameEl, subEl);

    const acts = document.createElement("div");
    acts.className = "row";
    acts.style.gap = "3px";

    if (e.status === "active") {
      if (e.cancelUrl) {
        const go = document.createElement("button");
        go.className = "btn";
        go.textContent = "Cancel ↗";
        go.style.cssText = "padding:3px 7px;font-size:11px";
        go.addEventListener("click", () => {
          const safe = sanitizeHttpUrl(e.cancelUrl);
          if (safe) chrome.tabs.create({ url: safe });
          else toast("Invalid cancel URL");
        });
        acts.appendChild(go);
      }

      if (e.endMs > 0) {
        const icsBtn = document.createElement("button");
        icsBtn.className = "btn btn-ghost";
        icsBtn.textContent = "📅";
        icsBtn.title = "Download .ics reminder";
        icsBtn.addEventListener("click", () => downloadIcs(e));
        acts.appendChild(icsBtn);
      }

      const editBtn = document.createElement("button");
      editBtn.className = "btn btn-ghost";
      editBtn.textContent = "✎";
      editBtn.title = "Edit price, date, or cancel URL";
      editBtn.addEventListener("click", () => {
        editingId = editingId === e.id ? null : e.id;
        render();
      });

      const done = document.createElement("button");
      done.className = "btn btn-ghost";
      done.textContent = "✓";
      done.title = "Mark Cancelled (Saved!)";
      done.addEventListener("click", async () => {
        const store = await chrome.storage.local.get(["rsEntries", "rsSaved"]);
        const nextEntries = (store.rsEntries || []).map((x) =>
          x.id === e.id ? { ...x, status: "cancelled", cancelledAt: Date.now() } : x
        );
        const savedAmt = e.kind === "sub" ? monthlyEquivalent(e) : (Number(e.price) || 0);
        await chrome.storage.local.set({
          rsEntries: nextEntries,
          rsSaved: Number(store.rsSaved || 0) + savedAmt
        });
        toast(`Saved ${e.currency || "$"}${savedAmt.toFixed(2)}!`);
        render();
      });
      acts.append(editBtn, done);
    } else {
      const restoreBtn = document.createElement("button");
      restoreBtn.className = "btn";
      restoreBtn.textContent = "Restore";
      restoreBtn.style.cssText = "padding:3px 8px;font-size:11px";
      restoreBtn.addEventListener("click", async () => {
        const store = await chrome.storage.local.get(["rsEntries", "rsSaved"]);
        const nextEntries = (store.rsEntries || []).map((x) =>
          x.id === e.id ? { ...x, status: "active", notified: [] } : x
        );
        const savedAmt = e.kind === "sub" ? monthlyEquivalent(e) : (Number(e.price) || 0);
        await chrome.storage.local.set({
          rsEntries: nextEntries,
          rsSaved: Math.max(0, Number(store.rsSaved || 0) - savedAmt)
        });
        toast("Restored to Active");
        render();
      });
      acts.appendChild(restoreBtn);
    }

    const del = document.createElement("button");
    del.className = "btn btn-ghost";
    del.textContent = "×";
    del.title = "Delete entry";
    del.addEventListener("click", async () => {
      const store = await chrome.storage.local.get("rsEntries");
      await chrome.storage.local.set({
        rsEntries: (store.rsEntries || []).filter((x) => x.id !== e.id)
      });
      toast("Removed entry");
      render();
    });
    acts.appendChild(del);

    row.append(left, acts);
    wrapper.appendChild(row);

    if (editingId === e.id && e.status === "active") {
      const editBox = document.createElement("div");
      editBox.className = "card col";
      editBox.style.cssText = "padding:8px;gap:6px;border-radius:11px";

      const r1 = document.createElement("div");
      r1.className = "row";
      r1.style.gap = "6px";
      const pInp = document.createElement("input");
      pInp.className = "input";
      pInp.type = "number";
      pInp.step = "0.01";
      pInp.value = e.price;
      pInp.style.width = "84px";
      const dInp = document.createElement("input");
      dInp.className = "input";
      dInp.type = "date";
      dInp.value = e.endMs ? toDateInputVal(e.endMs) : "";
      r1.append(pInp, dInp);

      const uInp = document.createElement("input");
      uInp.className = "input";
      uInp.placeholder = "Cancel URL (https://...)";
      uInp.value = e.cancelUrl || "";

      const r2 = document.createElement("div");
      r2.className = "row";
      r2.style.justifyContent = "flex-end";
      const cancelEdit = document.createElement("button");
      cancelEdit.className = "btn btn-ghost";
      cancelEdit.textContent = "Cancel";
      cancelEdit.addEventListener("click", () => { editingId = null; render(); });
      const saveEdit = document.createElement("button");
      saveEdit.className = "btn btn-primary";
      saveEdit.textContent = "Save";
      saveEdit.style.padding = "5px 12px";
      saveEdit.addEventListener("click", async () => {
        const nextPrice = parseFloat(pInp.value);
        const nextMs = fromDateInputVal(dInp.value);
        const rawUrl = uInp.value.trim();
        const nextUrl = rawUrl ? sanitizeHttpUrl(rawUrl) : "";
        if (rawUrl && !nextUrl) return toast("Cancel URL must be http/https");

        const store = await chrome.storage.local.get("rsEntries");
        const updated = (store.rsEntries || []).map((x) => {
          if (x.id !== e.id) return x;
          return {
            ...x,
            price: Number.isFinite(nextPrice) && nextPrice >= 0 ? nextPrice : x.price,
            endMs: nextMs || x.endMs,
            cancelUrl: nextUrl,
            notified: []
          };
        });
        await chrome.storage.local.set({ rsEntries: updated });
        editingId = null;
        toast("Updated entry");
        render();
      });
      r2.append(cancelEdit, saveEdit);

      editBox.append(r1, uInp, r2);
      wrapper.appendChild(editBox);
    }

    list.appendChild(wrapper);
  });
}

(async () => {
  syncDefaultDate();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const safeTabUrl = sanitizeHttpUrl(tab?.url || "");
  if (safeTabUrl) {
    $("sCancelUrl").value = safeTabUrl;
    try {
      $("sName").value = new URL(safeTabUrl).hostname.replace(/^www\./, "").split(".")[0];
    } catch {}
  }
  render();
})();

$("sDays").addEventListener("change", syncDefaultDate);

$("viewTabs").addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-tab]");
  if (!btn) return;
  activeView = btn.dataset.tab;
  $("tabActive").classList.toggle("active", activeView === "active");
  $("tabCancelled").classList.toggle("active", activeView === "cancelled");
  render();
});

$("addBtn").addEventListener("click", async () => {
  const name = $("sName").value.trim();
  const price = parseFloat($("sPrice").value);
  const mode = $("sDays").value;
  const endMs = fromDateInputVal($("sEndDate").value);
  const rawUrl = $("sCancelUrl").value.trim();
  const cancelUrl = rawUrl ? sanitizeHttpUrl(rawUrl) : "";

  if (!name) return toast("Enter service name");
  if (!Number.isFinite(price) || price < 0) return toast("Enter valid price");
  if (rawUrl && !cancelUrl) return toast("Cancel URL must be http/https");

  const isSub = mode.startsWith("sub_");
  const cycle = mode === "sub_weekly" ? "weekly" : mode === "sub_annual" ? "annual" : "monthly";
  const resolvedEnd = endMs || (Date.now() + 7 * 86400000);

  const { rsEntries = [] } = await chrome.storage.local.get("rsEntries");
  rsEntries.unshift({
    id: "rs_" + Date.now(),
    name,
    price,
    currency: $("sCurr").value || "$",
    kind: isSub ? "sub" : "trial",
    cycle: isSub ? cycle : undefined,
    endMs: resolvedEnd,
    cancelUrl,
    remindRenewal: $("sRemind").checked,
    status: "active",
    notified: []
  });
  await chrome.storage.local.set({ rsEntries });
  toast("Protected by RenewShield!");
  render();
});

$("resetSavedBtn").addEventListener("click", async () => {
  await chrome.storage.local.set({ rsSaved: 0 });
  toast("Saved counter reset to 0");
  render();
});

$("clearAllBtn").addEventListener("click", async () => {
  const { rsEntries = [] } = await chrome.storage.local.get("rsEntries");
  if (!rsEntries.length) return toast("No entries to clear");
  if (!clearAllArmed) {
    clearAllArmed = true;
    $("clearAllBtn").textContent = "Confirm Clear?";
    $("clearAllBtn").style.color = "#EF4444";
    clearTimeout(clearAllTimer);
    clearAllTimer = setTimeout(() => {
      clearAllArmed = false;
      $("clearAllBtn").textContent = "Clear All";
      $("clearAllBtn").style.color = "";
    }, 3000);
    return;
  }
  clearAllArmed = false;
  clearTimeout(clearAllTimer);
  $("clearAllBtn").textContent = "Clear All";
  $("clearAllBtn").style.color = "";
  await chrome.storage.local.set({ rsEntries: [] });
  toast("All entries cleared");
  render();
});
