// RenewShield — Pre-Charge Trial & Subscription Renewal Alarm Engine
function sanitizeHttpUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function advanceCycleMs(endMs, cycle) {
  const d = new Date(endMs);
  if (cycle === "weekly") return endMs + 7 * 86400000;
  if (cycle === "annual") {
    d.setFullYear(d.getFullYear() + 1);
    return d.getTime();
  }
  d.setMonth(d.getMonth() + 1);
  return d.getTime();
}

async function checkDeadlines() {
  const { rsEntries = [] } = await chrome.storage.local.get("rsEntries");
  const now = Date.now();
  let urgentCount = 0;
  let changed = false;

  for (const e of rsEntries) {
    if (e.status !== "active") continue;
    // Auto-roll paid subscriptions forward if overdue by >24h so renewal reminders stay active
    if (e.kind === "sub" && e.endMs > 0 && now - e.endMs > 86400000) {
      let next = e.endMs;
      let guard = 0;
      while (next < now && guard < 24) {
        next = advanceCycleMs(next, e.cycle || "monthly");
        guard++;
      }
      if (next !== e.endMs) {
        e.endMs = next;
        e.notified = [];
        changed = true;
      }
    }

    if (!e.endMs || e.endMs <= 0) continue;
    if (e.kind === "sub" && e.remindRenewal === false) continue;

    const hrsLeft = (e.endMs - now) / 3600000;
    if (hrsLeft <= 48 && hrsLeft > -24) urgentCount++;
    e.notified = e.notified || [];
    const label = e.kind === "trial" ? "Trial Ends Soon" : "Subscription Renewal";

    if (hrsLeft <= 48 && hrsLeft > 12 && !e.notified.includes("48h")) {
      e.notified.push("48h");
      changed = true;
      chrome.notifications.create(`${e.id}__48`, {
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: `${label} (48h): ${e.name}`,
        message: `Bills ${e.currency || "$"}${e.price} in ~${Math.max(1, Math.round(hrsLeft))} hours.${e.cancelUrl ? " Click to open cancel page." : ""}`
      });
    } else if (hrsLeft <= 12 && hrsLeft > 0 && !e.notified.includes("12h")) {
      e.notified.push("12h");
      changed = true;
      chrome.notifications.create(`${e.id}__12`, {
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: `Final 12h Alert: ${e.name}`,
        message: `Bills ${e.currency || "$"}${e.price} in ~${Math.max(1, Math.round(hrsLeft))} hours!${e.cancelUrl ? " Click to open cancel page." : ""}`
      });
    }
  }

  if (changed) await chrome.storage.local.set({ rsEntries });
  await chrome.action.setBadgeText({ text: urgentCount ? String(urgentCount) : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#EF4444" });
}

function ensureAlarm() {
  chrome.alarms.create("rs_check", { periodInMinutes: 60 });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
  checkDeadlines();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
  checkDeadlines();
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "rs_check") checkDeadlines();
});

chrome.storage.onChanged.addListener((c) => {
  if (c.rsEntries) checkDeadlines();
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  const entryId = notificationId.split("__")[0];
  const { rsEntries = [] } = await chrome.storage.local.get("rsEntries");
  const entry = rsEntries.find((x) => x.id === entryId);
  const safe = sanitizeHttpUrl(entry?.cancelUrl);
  if (safe) chrome.tabs.create({ url: safe });
  chrome.notifications.clear(notificationId);
});
