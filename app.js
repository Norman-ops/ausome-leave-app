// app.js — 100% Real-time Supabase + Live Email Dispatch & Response Emails
const SUPABASE_URL = "https://hsbxqilqaagedvygrebp.supabase.co";
const SUPABASE_KEY = "sb_publishable_NZuBP_JmzzO2Dr2hPS4XTg_sH8kHpU-";
const EMAIL_FUNCTION_URL = "https://hsbxqilqaagedvygrebp.supabase.co/functions/v1/send-leave-email";
const STORAGE_KEY = "ausome_leave_realtime_v1";

if (!window.supabase?.createClient) {
  throw new Error("Supabase SDK failed to load. Check network access to cdn.jsdelivr.net.");
}

const sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const THEME_PRESETS = {
  "purple-clean":   { bg: "#F4F3FA", card: "#FFFFFF", accent: "#635BFF", text: "#1E1B3A" },
  "purple-dark":    { bg: "#140D26", card: "#21163D", accent: "#9B8CFF", text: "#FFFFFF" },
  "dark-navy":      { bg: "#07192E", card: "#0D2542", accent: "#46B1E6", text: "#F8FAFC" },
  "obsidian-black": { bg: "#09090B", card: "#141417", accent: "#818CF8", text: "#FAFAFA" },
  "slate-blue":     { bg: "#102A43", card: "#1E3A5F", accent: "#38BDF8", text: "#F8FAFC" },
  "emerald-forest": { bg: "#041F1A", card: "#09332B", accent: "#10B981", text: "#ECFDF5" },
  "royal-purple":   { bg: "#160D2B", card: "#241645", accent: "#A855F7", text: "#FAF5FF" },
  "crimson-dusk":   { bg: "#220B12", card: "#36131E", accent: "#F43F5E", text: "#FFF1F2" },
  "light-clean":    { bg: "#F1F5F9", card: "#FFFFFF", accent: "#0284C7", text: "#0F172A" },
  "warm-sand":      { bg: "#F5F2EB", card: "#FFFDF9", accent: "#D97706", text: "#292524" }
};

function loadDraftFromStorage() {
  try {
    return JSON.parse(localStorage.getItem(`${STORAGE_KEY}_draft`) || "null");
  } catch (_) {
    return null;
  }
}

const state = {
  totalStaff: 38,
  staffList: [],
  adminEmail: "murendenimuleba5@gmail.com",
  settings: {
    theme: "purple-clean",
    customColors: { bg: "#F4F3FA", card: "#FFFFFF", accent: "#635BFF", text: "#1E1B3A" },
    fontSize: "medium",
    density: "comfortable",
    displayName: "",
    avatarUrl: "",
    email: "",
    phone: "",
    status: "Active",
    browserNotif: true,
    soundNotif: true,
    emailDigest: true,
    urgentSms: false,
    quietHours: "none",
    dateFormat: "DD MMM YYYY",
    autoLogout: "never"
  },
  staffAvatars: {},
  draftLeave: loadDraftFromStorage(),
  latestNotification: "Live portal connected to Supabase Realtime.",
  currentUser: { role: null, name: "", id: null, authUserId: null, email: "" },
  messages: [],
  teacherBalances: {},
  teacherDocs: {},
  outToday: [],
  requests: [],
  nextWeek: []
};

let showAllTeamLeaves = false;
const _nowInit = new Date();
let calYear = _nowInit.getFullYear();
let calMonth = _nowInit.getMonth();
let autoLogoutTimer = null;
let isHydrating = false;

function playNotificationChime() {
  if (!state.settings?.soundNotif) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 660;
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch (_) {}
}

function applyAppearanceSettings() {
  const s = state.settings;
  document.documentElement.setAttribute("data-font", s.fontSize || "medium");
  document.body.setAttribute("data-density", s.density || "comfortable");

  if (s.theme === "custom") {
    document.body.removeAttribute("data-theme");
    document.body.style.setProperty("--bg-page", s.customColors.bg);
    document.body.style.setProperty("--bg-surface", s.customColors.card);
    document.body.style.setProperty("--brand-accent", s.customColors.accent);
    document.body.style.setProperty("--text-main", s.customColors.text);
  } else {
    document.body.style.removeProperty("--bg-page");
    document.body.style.removeProperty("--bg-surface");
    document.body.style.removeProperty("--brand-accent");
    document.body.style.removeProperty("--text-main");
    document.body.setAttribute("data-theme", s.theme || "purple-clean");
  }
}

function showToast(msg) {
  if (state.settings && state.settings.browserNotif === false) return;
  const toast = document.getElementById("toast-banner");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.remove("show"), 3400);
}

function resetAutoLogoutTimer() {
  if (autoLogoutTimer) clearTimeout(autoLogoutTimer);
  const mins = state.settings?.autoLogout;
  if (!state.currentUser?.authUserId || !mins || mins === "never") return;
  autoLogoutTimer = setTimeout(async () => {
    await signOutPortal("Session ended due to inactivity.");
  }, Number(mins) * 60 * 1000);
}

["click", "keydown", "mousemove"].forEach((evt) => {
  window.addEventListener(evt, resetAutoLogoutTimer, { passive: true });
});

function formatPortalDateParts(date = new Date()) {
  const weekdays = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dayName = weekdays[date.getDay()];
  const dayNum = String(date.getDate()).padStart(2, "0");
  const monthName = months[date.getMonth()];
  const year = date.getFullYear();
  return {
    dayName,
    pretty: `${dayNum} ${monthName} ${year}`,
    adminLine: `Office of the Principal · ${dayName.charAt(0) + dayName.slice(1).toLowerCase()} ${dayNum} ${monthName} ${year} · PRINCIPAL ADMINISTRATION`,
  };
}

function updateLiveClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const clockEl = document.getElementById("live-portal-clock");
  if (clockEl) clockEl.textContent = `${hh}:${mm}`;
}

function updatePortalDateHeaders() {
  const parts = formatPortalDateParts();
  const headerEl = document.getElementById("teacher-date-header");
  const displayEl = document.getElementById("teacher-date-display");
  const adminMetaEl = document.getElementById("admin-date-meta");
  const adminCalLabel = document.getElementById("admin-cal-month-label");
  if (headerEl) headerEl.textContent = parts.dayName;
  if (displayEl) displayEl.textContent = parts.pretty;
  if (adminMetaEl) adminMetaEl.textContent = parts.adminLine;
  if (adminCalLabel) {
    const now = new Date();
    const shortMonths = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    adminCalLabel.textContent = `${shortMonths[now.getMonth()]} ${now.getFullYear()}`;
  }
}

setInterval(() => {
  updateLiveClock();
  updatePortalDateHeaders();
}, 15000);
updateLiveClock();
updatePortalDateHeaders();

async function triggerEdgeEmail({ to, subject, text, html, notificationId, leaveRequestId, eventType }) {
  if (!to || !subject) return { ok: false, error: "Missing recipient or subject" };
  const bodyHtml =
    html ||
    `<p>${String(text || subject)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br>")}</p>`;

  try {
    const { data, error } = await sbClient.functions.invoke("send-leave-email", {
      body: {
        to,
        subject,
        text,
        html: bodyHtml,
        notificationId,
        leaveRequestId,
        eventType,
      },
    });
    if (error) {
      console.warn("Edge email invoke error:", error);
      return { ok: false, error };
    }
    if (data && data.ok === false) {
      console.warn("Edge email dispatch response:", data);
      return { ok: false, error: data };
    }
    return data ?? { ok: true };
  } catch (err) {
    console.warn("Edge email request failed:", err);
    return { ok: false, error: err };
  }
}

function getPortalObjectPath(storedValue) {
  if (!storedValue || typeof storedValue !== "string") return null;
  const marker = "/storage/v1/object/public/portal-files/";
  const signedMarker = "/storage/v1/object/sign/portal-files/";
  if (storedValue.includes(marker)) return decodeURIComponent(storedValue.split(marker)[1].split("?")[0]);
  if (storedValue.includes(signedMarker)) return decodeURIComponent(storedValue.split(signedMarker)[1].split("?")[0]);
  return storedValue;
}

async function getPortalSignedUrl(storedValue) {
  const path = getPortalObjectPath(storedValue);
  if (!path) return null;
  const { data, error } = await sbClient.storage.from("portal-files").createSignedUrl(path, 3600);
  if (error) {
    console.warn("Could not create document link:", error.message);
    return null;
  }
  return data?.signedUrl || null;
}

async function uploadToPortalStorage(file, folder = "general") {
  if (!file) return null;
  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!state.currentUser.id) {
    showToast("Sign in before uploading files.");
    return null;
  }
  const filePath = `${folder}/${state.currentUser.id}/${Date.now()}_${cleanName}`;
  const { error } = await sbClient.storage.from("portal-files").upload(filePath, file, { upsert: false });
  if (error) {
    console.warn("Storage upload error:", error.message);
    showToast(`File upload failed: ${error.message}`);
    return null;
  }
  return { name: file.name, type: file.type || "application/octet-stream", url: filePath };
}

function getStaffByName(fullName) {
  return state.staffList.find((s) => s.full_name === fullName) || null;
}

function getCurrentWeekDays() {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri"];

  return labels.map((label, idx) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return { day: label, date: dd, iso: `${yyyy}-${mm}-${dd}` };
  });
}

function buildWeeklyScheduleFromLiveData(absences, requests) {
  const days = getCurrentWeekDays();
  const todayIso = new Date().toISOString().slice(0, 10);

  return days.map((d) => {
    const matchingReqs = requests.filter(
      (r) => r.status !== "Rejected" && r.start_date <= d.iso && r.return_date >= d.iso
    );
    const dots = [];
    const summaries = [];

    matchingReqs.forEach((r) => {
      const t = (r.leave_type || "").toLowerCase();
      if (t.includes("study") && !dots.includes("purple")) dots.push("purple");
      else if (t.includes("family") && !dots.includes("yellow")) dots.push("yellow");
      else if (!dots.includes("peach")) dots.push("peach");
      summaries.push(`${r.applicant_name} (${r.leave_type})`);
    });

    if (d.iso === todayIso && absences.length > 0 && summaries.length === 0) {
      absences.forEach((a) => summaries.push(`${a.teacher} (${a.reason})`));
      dots.push("peach");
    }

    return {
      day: d.day,
      date: d.date,
      dots,
      summary: summaries.length ? summaries.join(" · ") : "No scheduled leave recorded.",
    };
  });
}

async function hydrateAllLiveData() {
  if (isHydrating) return;
  isHydrating = true;

  try {
    const [
      { data: staffRows },
      { data: balanceRows },
      { data: requestRows },
      { data: absenceRows },
      { data: docRows },
      { data: msgRows },
      { data: notifRows },
    ] = await Promise.all([
      sbClient.from("staff").select("*").order("full_name", { ascending: true }),
      sbClient.from("leave_balances").select("*"),
      sbClient.from("leave_requests").select("*").order("created_at", { ascending: false }),
      sbClient.from("active_absences").select("*").is("returned_at", null).order("created_at", { ascending: false }),
      sbClient.from("staff_documents").select("*").order("uploaded_at", { ascending: false }),
      sbClient.from("chat_messages").select("*").order("created_at", { ascending: true }),
      sbClient.from("leave_notifications").select("*").order("created_at", { ascending: false }).limit(1),
    ]);

    if (staffRows && staffRows.length > 0) {
      state.staffList = staffRows;
      state.totalStaff = staffRows.filter((s) => s.role === "teacher").length || staffRows.length;
      const adminRow = staffRows.find((s) => s.role === "admin");
      if (adminRow && adminRow.email) state.adminEmail = adminRow.email;

      await Promise.all(
        staffRows.map(async (s) => {
          if (s.avatar_url) {
            state.staffAvatars[s.full_name] = await getPortalSignedUrl(s.avatar_url);
          } else {
            delete state.staffAvatars[s.full_name];
          }
        })
      );
    }

    const byId = Object.fromEntries((staffRows || []).map((s) => [s.id, s]));

    const balancesMap = {};
    (balanceRows || []).forEach((b) => {
      const s = byId[b.staff_id];
      if (s) {
        balancesMap[s.full_name] = {
          used: Number(b.used_days ?? 0),
          total: Number(b.total_days ?? 10),
          sickLeft: Number(b.sick_left ?? 6),
          familyLeft: Number(b.family_left ?? 3),
          studyLeft: Number(b.study_left ?? 2),
        };
      }
    });
    state.teacherBalances = balancesMap;

    const docsMap = {};
    (docRows || []).forEach((d) => {
      const s = byId[d.staff_id];
      const owner = s ? s.full_name : state.currentUser.name;
      if (!owner) return;
      if (!docsMap[owner]) docsMap[owner] = [];
      docsMap[owner].push({
        name: d.file_name,
        type: d.doc_type,
        date: d.uploaded_at ? new Date(d.uploaded_at).toISOString().slice(0, 10) : "",
        url: null,
        storedUrl: d.file_url || null,
      });
    });
    state.teacherDocs = docsMap;
    await Promise.all(
      Object.values(state.teacherDocs).flat().map(async (doc) => {
        doc.url = doc.storedUrl ? await getPortalSignedUrl(doc.storedUrl) : null;
        delete doc.storedUrl;
      })
    );

    state.outToday = (absenceRows || []).map((row) => {
      const s = byId[row.staff_id];
      return {
        id: row.id,
        staffId: row.staff_id,
        teacher: s ? s.full_name : "Staff Member",
        reason: row.reason,
        duration: row.duration,
        returnDate: row.return_label,
        classes: row.classes,
        handover: row.handover || "",
        worksheetName: row.worksheet_name || null,
        urgent: Boolean(row.urgent),
        cover: row.cover_staff_name || null,
      };
    });

    state.requests = (requestRows || []).map((row) => {
      const s = byId[row.staff_id];
      return {
        id: row.id,
        staffId: row.staff_id,
        teacher: row.applicant_name || (s ? s.full_name : "Staff Member"),
        applicantEmail: row.applicant_email || (s ? s.email : ""),
        reason: row.leave_type,
        duration: row.duration,
        dates: `${row.start_date} → ${row.return_date}`,
        start_date: row.start_date,
        return_date: row.return_date,
        classes: row.affected_classes,
        handover: row.handover_notes || "",
        docName: row.document_url ? decodeURIComponent(row.document_url.split("/").pop().replace(/^\d+_/, "")) : null,
        docUrl: null,
        worksheetUrl: null,
        storedDocUrl: row.document_url || null,
        storedWorksheetUrl: row.worksheet_url || null,
        urgent: Boolean(row.is_urgent),
        status: row.status,
        applicantNotifiedAt: row.applicant_notified_at,
      };
    });

    await Promise.all(
      state.requests.map(async (request) => {
        request.docUrl = request.storedDocUrl ? await getPortalSignedUrl(request.storedDocUrl) : null;
        request.worksheetUrl = request.storedWorksheetUrl ? await getPortalSignedUrl(request.storedWorksheetUrl) : null;
        delete request.storedDocUrl;
        delete request.storedWorksheetUrl;
      })
    );

    state.messages = (msgRows || []).map((row) => ({
      id: row.id,
      sender: row.sender_label,
      text: row.message_text || "",
      time: row.created_at ? new Date(row.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
      attachment: row.attachment_url
        ? {
            name: row.attachment_name || "Attachment",
            type: row.attachment_type || "application/octet-stream",
            url: null,
            storedUrl: row.attachment_url,
          }
        : null,
    }));
    await Promise.all(
      state.messages.filter((message) => message.attachment).map(async (message) => {
        message.attachment.url = await getPortalSignedUrl(message.attachment.storedUrl);
        delete message.attachment.storedUrl;
      })
    );

    if (notifRows && notifRows[0]) {
      state.latestNotification = `${notifRows[0].subject} (${notifRows[0].delivery_status})`;
    }

    state.nextWeek = buildWeeklyScheduleFromLiveData(state.outToday, state.requests);

    const activeStaff = state.currentUser.id
      ? (staffRows || []).find((s) => s.id === state.currentUser.id)
      : null;
    if (activeStaff) {
      state.currentUser.id = activeStaff.id;
      state.currentUser.email = activeStaff.email;
      state.settings.email = activeStaff.email;
      state.settings.phone = activeStaff.phone || "";
      state.settings.status = activeStaff.presence_status || "Active";
      state.settings.avatarUrl = activeStaff.avatar_url ? (await getPortalSignedUrl(activeStaff.avatar_url)) || "" : "";

      const { data: prefRow } = await sbClient
        .from("user_settings")
        .select("*")
        .eq("staff_id", activeStaff.id)
        .maybeSingle();

      if (prefRow) {
        // Only allow White (purple-clean) or Purple (purple-dark). Any other saved theme falls back to White.
        const savedTheme = prefRow.theme === "purple-dark" ? "purple-dark" : "purple-clean";
        state.settings = {
          ...state.settings,
          theme: savedTheme,
          customColors: THEME_PRESETS[savedTheme] || state.settings.customColors,
          fontSize: prefRow.font_size || state.settings.fontSize,
          density: prefRow.density || state.settings.density,
          displayName: prefRow.display_name || "",
          avatarUrl: prefRow.avatar_url ? (await getPortalSignedUrl(prefRow.avatar_url)) || state.settings.avatarUrl : state.settings.avatarUrl,
          browserNotif: prefRow.browser_notif ?? true,
          soundNotif: prefRow.sound_notif ?? true,
          emailDigest: prefRow.email_digest ?? true,
          urgentSms: prefRow.urgent_sms ?? false,
          quietHours: prefRow.quiet_hours || "none",
          dateFormat: prefRow.date_format || "DD MMM YYYY",
          autoLogout: prefRow.auto_logout || "never",
        };
      }
    }

    applyAppearanceSettings();
    renderAllChatContainers();
    if (teacherView?.classList.contains("active")) renderTeacher();
    if (adminView?.classList.contains("active")) renderAdmin();
  } finally {
    isHydrating = false;
  }
}

function subscribeToRealtimeUpdates() {
  sbClient
    .channel("ausome-live-all-tables")
    .on("postgres_changes", { event: "*", schema: "public", table: "leave_requests" }, async () => {
      await hydrateAllLiveData();
      playNotificationChime();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "active_absences" }, async () => {
      await hydrateAllLiveData();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "leave_balances" }, async () => {
      await hydrateAllLiveData();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, async () => {
      await hydrateAllLiveData();
      playNotificationChime();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "staff_documents" }, async () => {
      await hydrateAllLiveData();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "staff" }, async () => {
      await hydrateAllLiveData();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "leave_notifications" }, (payload) => {
      const row = payload.new;
      if (row) {
        state.latestNotification = `${row.subject} → ${row.recipient_email} (${row.delivery_status})`;
        if (adminView?.classList.contains("active")) renderAdmin();
        if (teacherView?.classList.contains("active")) renderTeacher();
      }
    })
    .subscribe();
}

// SUBPAGE NAVIGATION
const sharedSettingsPanel = document.getElementById("shared-settings-panel");

function mountSettingsPanelInto(rolePrefix) {
  const mountTarget = document.getElementById(`settings-page-mount-${rolePrefix}`);
  if (mountTarget && sharedSettingsPanel && sharedSettingsPanel.parentElement !== mountTarget) {
    mountTarget.appendChild(sharedSettingsPanel);
  }
  hydrateSettingsForm();
}

function goToTeacherPage(pageName) {
  document.querySelectorAll("#teacher-view .subpage").forEach((sp) => sp.classList.remove("active"));
  const target = document.getElementById(`t-page-${pageName}`);
  if (target) target.classList.add("active");

  document.querySelectorAll("#teacher-view .rail-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.teacherPage === pageName);
  });

  if (pageName === "settings") mountSettingsPanelInto("teacher");
  if (pageName === "chat") renderAllChatContainers();
  if (pageName === "request") renderMiniCalendar();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goToAdminPage(pageName) {
  document.querySelectorAll("#admin-view .subpage").forEach((sp) => sp.classList.remove("active"));
  const target = document.getElementById(`a-page-${pageName}`);
  if (target) target.classList.add("active");

  document.querySelectorAll("#admin-view .rail-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.adminPage === pageName);
  });

  if (pageName === "settings") mountSettingsPanelInto("admin");
  if (pageName === "chat") renderAllChatContainers();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-teacher-page]").forEach((btn) => {
  btn.addEventListener("click", () => goToTeacherPage(btn.dataset.teacherPage));
});
document.querySelectorAll("[data-go-teacher-page]").forEach((btn) => {
  btn.addEventListener("click", () => goToTeacherPage(btn.dataset.goTeacherPage));
});
document.getElementById("teacher-rail-home")?.addEventListener("click", () => goToTeacherPage("dashboard"));
document.getElementById("teacher-avatar-chip")?.addEventListener("click", () => {
  goToTeacherPage("settings");
  activateSettingsTab("tab-profile");
});

document.querySelectorAll("[data-admin-page]").forEach((btn) => {
  btn.addEventListener("click", () => goToAdminPage(btn.dataset.adminPage));
});
document.querySelectorAll("[data-go-admin-page]").forEach((btn) => {
  btn.addEventListener("click", () => goToAdminPage(btn.dataset.goAdminPage));
});
document.getElementById("admin-avatar-chip")?.addEventListener("click", () => {
  goToAdminPage("settings");
  activateSettingsTab("tab-profile");
});

// LOGIN & THEME
const loginView = document.getElementById("login-view");
const teacherView = document.getElementById("teacher-view");
const adminView = document.getElementById("admin-view");

sbClient.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    state.currentUser = { role: null, name: "", id: null, authUserId: null, email: "" };
    if (autoLogoutTimer) clearTimeout(autoLogoutTimer);
    [loginView, teacherView, adminView].forEach((view) => view?.classList.remove("active"));
    loginView?.classList.add("active");
  }
});

const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const showLoginModeBtn = document.getElementById("show-login-mode");
const showSignupModeBtn = document.getElementById("show-signup-mode");

function setAuthMode(mode) {
  const signingUp = mode === "signup";
  if (loginForm) loginForm.style.display = signingUp ? "none" : "block";
  if (signupForm) signupForm.style.display = signingUp ? "block" : "none";
  if (showLoginModeBtn) showLoginModeBtn.className = signingUp ? "btn-outline-pill" : "btn-primary";
  if (showSignupModeBtn) showSignupModeBtn.className = signingUp ? "btn-primary" : "btn-outline-pill";
}
showLoginModeBtn?.addEventListener("click", () => setAuthMode("login"));
showSignupModeBtn?.addEventListener("click", () => setAuthMode("signup"));

async function openPortalForSession(authUser) {
  if (!authUser?.id) return false;
  const { data: staffRec, error } = await sbClient
    .from("staff").select("*").eq("auth_user_id", authUser.id).maybeSingle();
  if (error || !staffRec) {
    await sbClient.auth.signOut();
    showToast("Your account profile is not linked yet. Contact the portal administrator.");
    return false;
  }
  if (staffRec.is_approved !== true) {
    await sbClient.auth.signOut();
    showToast("Your account is awaiting administrator approval.");
    return false;
  }
  state.currentUser = {
    role: staffRec.role,
    name: staffRec.full_name,
    id: staffRec.id,
    authUserId: authUser.id,
    email: authUser.email || staffRec.email || "",
  };
  state.settings.email = state.currentUser.email;
  await hydrateAllLiveData();
  switchView(staffRec.role === "admin" ? "admin" : "teacher");
  resetAutoLogoutTimer();
  return true;
}

async function signOutPortal(message = "You have been signed out.") {
  if (autoLogoutTimer) clearTimeout(autoLogoutTimer);
  await sbClient.auth.signOut();
  state.currentUser = { role: null, name: "", id: null, authUserId: null, email: "" };
  switchView("login");
  showToast(message);
}

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
  if (error) { showToast(`Sign-in failed: ${error.message}`); return; }
  const opened = await openPortalForSession(data.user);
  if (opened) showToast(`Welcome, ${state.currentUser.name}.`);
});

signupForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fullName = document.getElementById("signup-name").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const password = document.getElementById("signup-password").value;
  if (fullName.length < 2) { showToast("Please enter your full name."); return; }
  const { data, error } = await sbClient.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } }
  });
  if (error) { showToast(`Registration failed: ${error.message}`); return; }
  signupForm.reset();
  setAuthMode("login");
  if (data.session && data.user) {
    await sbClient.auth.signOut();
  }
  showToast("Account created. Verify your email if prompted, then wait for an administrator to approve your educator account.");
});

["logout-btn", "logout-top-admin-btn", "teacher-logout-btn", "teacher-logout-top-btn"].forEach((id) => {
  document.getElementById(id)?.addEventListener("click", () => signOutPortal());
});

async function togglePurpleDarkLight() {
  const current = document.body.getAttribute("data-theme") || state.settings.theme || "purple-clean";
  // Only two modes: White (light) ↔ Purple (dark)
  const next = current === "purple-dark" ? "purple-clean" : "purple-dark";
  state.settings.theme = next;
  const preset = THEME_PRESETS[next];
  if (preset) state.settings.customColors = { ...preset };
  applyAppearanceSettings();
  hydrateSettingsForm();
  if (state.currentUser.id) {
    await sbClient.from("user_settings").upsert({
      staff_id: state.currentUser.id,
      theme: state.settings.theme,
      custom_colors: state.settings.customColors,
      updated_at: new Date().toISOString(),
    });
  }
  showToast(next === "purple-dark" ? "Dark Mode (Purple) enabled." : "Light Mode (White) enabled.");
}

document.getElementById("quick-mode-toggle-teacher")?.addEventListener("click", togglePurpleDarkLight);
document.getElementById("quick-mode-toggle-admin")?.addEventListener("click", togglePurpleDarkLight);

document.getElementById("reset-demo-btn")?.addEventListener("click", async () => {
  await hydrateAllLiveData();
  showToast("Synced with live Supabase database.");
});

function switchView(viewName) {
  [loginView, teacherView, adminView].forEach((v) => v?.classList.remove("active"));
  applyAppearanceSettings();
  if (viewName === "teacher") {
    teacherView?.classList.add("active");
    goToTeacherPage("dashboard");
    renderTeacher();
  } else if (viewName === "admin") {
    adminView?.classList.add("active");
    goToAdminPage("dashboard");
    renderAdmin();
  } else {
    loginView?.classList.add("active");
  }
}

// SETTINGS & PROFILE PHOTO UPLOAD
function activateSettingsTab(tabId) {
  document.querySelectorAll(".s-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".settings-tab-panel").forEach((p) => p.classList.toggle("active", p.id === tabId));
}

document.querySelectorAll(".s-tab").forEach((btn) => {
  btn.addEventListener("click", () => activateSettingsTab(btn.dataset.tab));
});

const themeSelectEl = document.getElementById("theme-select");
const bgPicker = document.getElementById("custom-bg-color");
const cardPicker = document.getElementById("custom-card-color");
const accentPicker = document.getElementById("custom-accent-color");
const textPicker = document.getElementById("custom-text-color");

themeSelectEl?.addEventListener("change", () => {
  const preset = THEME_PRESETS[themeSelectEl.value];
  if (preset && bgPicker && cardPicker && accentPicker && textPicker) {
    bgPicker.value = preset.bg;
    cardPicker.value = preset.card;
    accentPicker.value = preset.accent;
    textPicker.value = preset.text;
  }
});

[bgPicker, cardPicker, accentPicker, textPicker].forEach((picker) => {
  picker?.addEventListener("input", () => {
    if (themeSelectEl) themeSelectEl.value = "custom";
  });
});

function renderProfilePhotoPreview() {
  const box = document.getElementById("profile-photo-preview");
  const nameLabel = document.getElementById("profile-preview-name");
  const nameInput = document.getElementById("settings-display-name");
  if (!box || !nameLabel) return;
  const activeName = (nameInput?.value || "").trim() || state.currentUser.name || "Staff";
  const photoUrl = state.settings.avatarUrl || state.staffAvatars[state.currentUser.name] || "";
  nameLabel.textContent = activeName;
  if (photoUrl) {
    box.innerHTML = `<img src="${photoUrl}" alt="${activeName}" />`;
  } else {
    box.textContent = getInitials(activeName);
  }
}

document.getElementById("profile-photo-input")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const uploaded = await uploadToPortalStorage(file, "avatars");
  const objectPath = uploaded?.url || "";
  if (!objectPath) return;
  const url = await getPortalSignedUrl(objectPath);
  state.settings.avatarUrl = url || "";
  state.staffAvatars[state.currentUser.name] = url || "";
  if (state.currentUser.id) {
    await sbClient.from("staff").update({ avatar_url: objectPath }).eq("id", state.currentUser.id);
    await sbClient.from("user_settings").upsert({ staff_id: state.currentUser.id, avatar_url: objectPath });
  }
  renderProfilePhotoPreview();
  if (state.currentUser.role === "teacher") renderTeacher();
  else renderAdmin();
  showToast("Profile photograph saved to Supabase.");
});

document.getElementById("remove-profile-photo-btn")?.addEventListener("click", async () => {
  state.settings.avatarUrl = "";
  delete state.staffAvatars[state.currentUser.name];
  const photoInput = document.getElementById("profile-photo-input");
  if (photoInput) photoInput.value = "";
  if (state.currentUser.id) {
    await sbClient.from("staff").update({ avatar_url: null }).eq("id", state.currentUser.id);
    await sbClient.from("user_settings").upsert({ staff_id: state.currentUser.id, avatar_url: null });
  }
  renderProfilePhotoPreview();
  if (state.currentUser.role === "teacher") renderTeacher();
  else renderAdmin();
  showToast("Profile photograph removed.");
});

function hydrateSettingsForm() {
  const s = state.settings;
  if (!themeSelectEl) return;
  themeSelectEl.value = s.theme || "purple-clean";
  const activeColors = s.theme === "custom" ? s.customColors : (THEME_PRESETS[s.theme] || THEME_PRESETS["purple-clean"]);
  if (bgPicker) bgPicker.value = activeColors.bg;
  if (cardPicker) cardPicker.value = activeColors.card;
  if (accentPicker) accentPicker.value = activeColors.accent;
  if (textPicker) textPicker.value = activeColors.text;

  document.getElementById("font-size-select").value = s.fontSize || "medium";
  document.getElementById("density-select").value = s.density || "comfortable";
  document.getElementById("settings-display-name").value = s.displayName || state.currentUser.name;
  document.getElementById("settings-email-input").value = s.email || state.currentUser.email || "murendenimuleba5@gmail.com";
  document.getElementById("settings-phone-input").value = s.phone || "";
  document.getElementById("settings-status-select").value = s.status || "Active";
  document.getElementById("settings-notif-check").checked = s.browserNotif ?? true;
  document.getElementById("settings-sound-check").checked = s.soundNotif ?? true;
  document.getElementById("settings-email-digest-check").checked = s.emailDigest ?? true;
  document.getElementById("settings-urgent-sms-check").checked = s.urgentSms ?? false;
  document.getElementById("settings-quiet-hours").value = s.quietHours || "none";
  document.getElementById("settings-date-format").value = s.dateFormat || "DD MMM YYYY";
  document.getElementById("settings-auto-logout").value = s.autoLogout || "never";
  renderProfilePhotoPreview();
}

document.getElementById("save-settings-btn")?.addEventListener("click", async () => {
  const newName = document.getElementById("settings-display-name").value.trim();
  const avatarUrl = state.settings.avatarUrl || state.staffAvatars[state.currentUser.name] || "";

  state.settings = {
    theme: themeSelectEl.value,
    customColors: { bg: bgPicker.value, card: cardPicker.value, accent: accentPicker.value, text: textPicker.value },
    fontSize: document.getElementById("font-size-select").value,
    density: document.getElementById("density-select").value,
    displayName: newName,
    avatarUrl,
    email: state.currentUser.email,
    phone: document.getElementById("settings-phone-input").value.trim(),
    status: document.getElementById("settings-status-select").value,
    browserNotif: document.getElementById("settings-notif-check").checked,
    soundNotif: document.getElementById("settings-sound-check").checked,
    emailDigest: document.getElementById("settings-email-digest-check").checked,
    urgentSms: document.getElementById("settings-urgent-sms-check").checked,
    quietHours: document.getElementById("settings-quiet-hours").value,
    dateFormat: document.getElementById("settings-date-format").value,
    autoLogout: document.getElementById("settings-auto-logout").value
  };

  state.currentUser.email = state.settings.email;
  applyAppearanceSettings();
  resetAutoLogoutTimer();

  if (state.currentUser.id) {
    await Promise.all([
      sbClient.from("staff").update({
        phone: state.settings.phone,
        avatar_url: avatarUrl || null,
        presence_status: state.settings.status,
        updated_at: new Date().toISOString()
      }).eq("id", state.currentUser.id),
      sbClient.from("user_settings").upsert({
        staff_id: state.currentUser.id,
        theme: state.settings.theme,
        custom_colors: state.settings.customColors,
        font_size: state.settings.fontSize,
        density: state.settings.density,
        display_name: state.settings.displayName,
        avatar_url: avatarUrl || null,
        browser_notif: state.settings.browserNotif,
        sound_notif: state.settings.soundNotif,
        email_digest: state.settings.emailDigest,
        urgent_sms: state.settings.urgentSms,
        quiet_hours: state.settings.quietHours,
        date_format: state.settings.dateFormat,
        auto_logout: state.settings.autoLogout,
        updated_at: new Date().toISOString()
      })
    ]);
  }

  await hydrateAllLiveData();
  showToast("Profile & preferences saved to Supabase.");
});

document.getElementById("settings-export-json-btn")?.addEventListener("click", () => {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state, null, 2));
  const dlAnchor = document.createElement("a");
  dlAnchor.href = dataStr;
  dlAnchor.download = "Ausome_Portal_Live_Snapshot.json";
  document.body.appendChild(dlAnchor);
  dlAnchor.click();
  document.body.removeChild(dlAnchor);
  showToast("Live snapshot exported.");
});

document.getElementById("settings-reset-all-btn")?.addEventListener("click", async () => {
  localStorage.removeItem(`${STORAGE_KEY}_draft`);
  await hydrateAllLiveData();
  hydrateSettingsForm();
  showToast("Reloaded live records from Supabase.");
});

// INLINE MINI CALENDAR & LEAVE SUBMISSION
const inlineStartEl = document.getElementById("inline-start-date");
const inlineEndEl = document.getElementById("inline-end-date");
const inlineDaysEl = document.getElementById("inline-days-count");
const inlineDurEl = document.getElementById("inline-duration");

function recalcInlineDays() {
  if (!inlineStartEl || !inlineEndEl || !inlineDaysEl || !inlineDurEl) return;
  const s = inlineStartEl.value;
  const e = inlineEndEl.value;
  if (!s || !e) {
    inlineDaysEl.value = "1";
    renderMiniCalendar();
    return;
  }
  const d1 = new Date(s + "T00:00:00");
  const d2 = new Date(e + "T00:00:00");
  const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
  let days = Math.max(1, diff);
  if (inlineDurEl.value.includes("Half")) days = 0.5;
  inlineDaysEl.value = String(days);
  renderMiniCalendar();
}

inlineStartEl?.addEventListener("change", recalcInlineDays);
inlineEndEl?.addEventListener("change", recalcInlineDays);
inlineDurEl?.addEventListener("change", recalcInlineDays);

document.getElementById("cal-prev-month")?.addEventListener("click", () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderMiniCalendar();
});

document.getElementById("cal-next-month")?.addEventListener("click", () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderMiniCalendar();
});

function renderMiniCalendar() {
  const label = document.getElementById("cal-month-label");
  const grid = document.getElementById("inline-cal-days");
  if (!label || !grid || !inlineStartEl || !inlineEndEl) return;

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  label.textContent = `${monthNames[calMonth]} ${calYear}`;

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const offset = (firstDay + 6) % 7;
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  grid.innerHTML = "";
  for (let i = 0; i < offset; i++) {
    const emptyBtn = document.createElement("button");
    emptyBtn.type = "button";
    emptyBtn.className = "mini-day-btn";
    emptyBtn.disabled = true;
    grid.appendChild(emptyBtn);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mini-day-btn";
    btn.textContent = String(d);

    const sVal = inlineStartEl.value;
    const eVal = inlineEndEl.value;
    if (iso === sVal || iso === eVal) btn.classList.add("selected");
    else if (sVal && eVal && iso > sVal && iso < eVal) btn.classList.add("in-range");

    btn.addEventListener("click", () => {
      if (!inlineStartEl.value || (inlineStartEl.value && inlineEndEl.value && inlineStartEl.value !== inlineEndEl.value)) {
        inlineStartEl.value = iso;
        inlineEndEl.value = iso;
      } else if (iso < inlineStartEl.value) {
        inlineEndEl.value = inlineStartEl.value;
        inlineStartEl.value = iso;
      } else {
        inlineEndEl.value = iso;
      }
      recalcInlineDays();
    });
    grid.appendChild(btn);
  }
}

function hydrateInlineFormFromDraftOrDefaults() {
  if (!inlineStartEl || !inlineEndEl || !inlineDurEl) return;
  const d = state.draftLeave;
  const todayIso = new Date().toISOString().slice(0, 10);
  if (d) {
    inlineStartEl.value = d.startDate || todayIso;
    inlineEndEl.value = d.returnDate || todayIso;
    document.getElementById("inline-leave-type").value = d.reason || "Sick";
    inlineDurEl.value = d.duration || "Full Day";
    document.getElementById("inline-classes").value = d.classes || "";
    document.getElementById("inline-comment").value = d.handover || "";
    document.getElementById("inline-out-today").checked = d.outToday ?? true;
  } else {
    inlineStartEl.value = todayIso;
    inlineEndEl.value = todayIso;
  }
  recalcInlineDays();
}

document.getElementById("inline-worksheet-file")?.addEventListener("change", (e) => {
  const el = document.getElementById("inline-worksheet-label");
  if (el) el.textContent = e.target.files?.[0]?.name || "None";
});

document.getElementById("inline-medical-file")?.addEventListener("change", (e) => {
  const el = document.getElementById("inline-medical-label");
  if (el) el.textContent = e.target.files?.[0]?.name || "None";
});

document.getElementById("save-draft-leave-btn")?.addEventListener("click", () => {
  state.draftLeave = {
    startDate: inlineStartEl.value,
    returnDate: inlineEndEl.value,
    reason: document.getElementById("inline-leave-type").value,
    duration: inlineDurEl.value,
    classes: document.getElementById("inline-classes").value,
    handover: document.getElementById("inline-comment").value,
    outToday: document.getElementById("inline-out-today").checked
  };
  localStorage.setItem(`${STORAGE_KEY}_draft`, JSON.stringify(state.draftLeave));
  showToast("Draft saved.");
});

document.getElementById("inline-leave-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await createLeaveSubmission({
    teacher: state.currentUser.name,
    reason: document.getElementById("inline-leave-type").value,
    duration: inlineDurEl.value,
    startRaw: inlineStartEl.value,
    returnRaw: inlineEndEl.value || inlineStartEl.value,
    classes: document.getElementById("inline-classes").value.trim() || "Assigned classes",
    handover: document.getElementById("inline-comment").value.trim() || `${document.getElementById("inline-leave-type").value} leave submitted.`,
    worksheetFile: document.getElementById("inline-worksheet-file").files?.[0],
    medicalFile: document.getElementById("inline-medical-file").files?.[0],
    isOutToday: document.getElementById("inline-out-today").checked
  });

  state.draftLeave = null;
  localStorage.removeItem(`${STORAGE_KEY}_draft`);
  e.target.reset();
  document.getElementById("inline-worksheet-label").textContent = "None";
  document.getElementById("inline-medical-label").textContent = "None";
  hydrateInlineFormFromDraftOrDefaults();
  await hydrateAllLiveData();
  goToTeacherPage("history");
});

async function deductLeaveBalanceInDb(staffId, reason, duration) {
  if (!staffId || staffId !== state.currentUser.id) return;
  const { error } = await sbClient.rpc("deduct_own_leave_balance", {
    p_reason: reason || "",
    p_duration: duration || "Full Day",
  });
  if (error) console.warn("Leave balance update failed:", error.message);
}

async function createLeaveSubmission({ teacher, reason, duration, startRaw, returnRaw, classes, handover, worksheetFile, medicalFile, isOutToday }) {
  const staffRec = getStaffByName(teacher);
  const applicantEmail = (state.settings.email && state.settings.email.trim()) || staffRec?.email || "murendenimuleba5@gmail.com";
  const targetAdminEmail = state.adminEmail || "murendenimuleba5@gmail.com";

  const [uploadedWorksheet, uploadedMedical] = await Promise.all([
    uploadToPortalStorage(worksheetFile, "worksheets"),
    uploadToPortalStorage(medicalFile, "documents"),
  ]);

  if (medicalFile && staffRec?.id && uploadedMedical?.url) {
    await sbClient.from("staff_documents").insert({
      staff_id: staffRec.id,
      file_name: medicalFile.name,
      file_url: uploadedMedical.url,
      doc_type: "Supporting Document",
    });
  }

  const { data: insertedReq, error } = await sbClient
    .from("leave_requests")
    .insert({
      staff_id: staffRec?.id || null,
      applicant_name: teacher,
      applicant_email: applicantEmail,
      admin_email: targetAdminEmail,
      leave_type: reason,
      duration,
      start_date: startRaw,
      return_date: returnRaw,
      affected_classes: classes,
      handover_notes: handover,
      worksheet_url: uploadedWorksheet?.url || null,
      document_url: uploadedMedical?.url || null,
      is_urgent: reason === "Emergency" || reason.toLowerCase().includes("sick"),
      status: "Pending",
    })
    .select()
    .single();

  if (error) {
    showToast(`Failed to submit leave: ${error.message}`);
    return;
  }

  if (staffRec?.id) {
    await deductLeaveBalanceInDb(staffRec.id, reason, duration);
  }

  if (isOutToday) {
    await sbClient.from("active_absences").insert({
      staff_id: staffRec?.id || null,
      reason,
      duration,
      return_label: returnRaw,
      classes,
      handover,
      worksheet_name: uploadedWorksheet ? worksheetFile?.name || null : null,
      urgent: reason === "Emergency",
      cover_staff_name: null,
    });
  }

  const emailRes = await triggerEdgeEmail({
    to: targetAdminEmail,
    subject: `New Leave Application: ${teacher} (${reason})`,
    text: `${teacher} (${applicantEmail}) applied for ${reason} [${duration}] from ${startRaw} to ${returnRaw}. Classes: ${classes}. Notes: ${handover}`,
    html: `
      <h3>New Leave Application</h3>
      <p><strong>Staff:</strong> ${teacher} (${applicantEmail})</p>
      <p><strong>Type & Duration:</strong> ${reason} (${duration})</p>
      <p><strong>Dates:</strong> ${startRaw} → ${returnRaw}</p>
      <p><strong>Classes:</strong> ${classes}</p>
      <p><strong>Handover:</strong> ${handover}</p>
    `,
    leaveRequestId: insertedReq?.id || null,
    eventType: "submitted_to_admin",
  });

  if (emailRes?.ok === false) {
    showToast(`Leave saved, but email dispatch to ${targetAdminEmail} failed.`);
  } else {
    showToast(`Leave submitted & email sent to ${targetAdminEmail}.`);
  }
}

function getInitials(name) {
  return String(name || "")
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase() || "AL";
}

function setAvatarButtonContent(btnEl, name, photoUrl) {
  if (!btnEl) return;
  if (photoUrl) btnEl.innerHTML = `<img src="${photoUrl}" alt="${name}" />`;
  else btnEl.textContent = getInitials(name);
}

function renderTeacher() {
  const teacherName = state.currentUser.name;
  const shownName = state.settings.displayName || teacherName;
  const statusLabel = state.settings.status || "Active";
  const myPhoto = state.settings.avatarUrl || state.staffAvatars[teacherName] || "";

  document.getElementById("teacher-greeting").textContent = `Welcome, ${shownName}`;
  document.getElementById("logged-in-teacher-label").textContent = `${shownName.toUpperCase()} PORTAL`;
  setAvatarButtonContent(document.getElementById("teacher-avatar-chip"), shownName, myPhoto);
  document.getElementById("teacher-status-badge").textContent = statusLabel;

  const bal = state.teacherBalances[teacherName] || { used: 0, total: 10, sickLeft: 6, familyLeft: 3, studyLeft: 2 };
  const remaining = Math.max(0, Number(bal.total) - Number(bal.used));

  document.getElementById("stat-remaining-days").textContent = String(remaining);
  document.getElementById("stat-used-days").textContent = String(bal.used);
  document.getElementById("stat-breakdown-num").textContent = `${bal.sickLeft} / ${bal.familyLeft} / ${bal.studyLeft}`;
  document.getElementById("inline-pto-remaining").textContent = `${remaining} leave days remaining`;

  const myPending = state.requests.filter((r) => r.teacher === teacherName && r.status === "Pending").length;
  document.getElementById("teacher-pending-badge").textContent = String(myPending);

  const dotsRow = document.getElementById("leave-dots");
  dotsRow.innerHTML = "";
  for (let i = 0; i < Number(bal.total); i++) {
    const dot = document.createElement("span");
    dot.className = i < Number(bal.used) ? "leave-dot used" : "leave-dot";
    dotsRow.appendChild(dot);
  }
  document.getElementById("leave-balance-text").textContent = `${bal.used} utilized · ${remaining} remaining`;

  const outRecord = state.outToday.find((o) => o.teacher === teacherName);
  const handoverText = outRecord
    ? outRecord.handover
    : "No active absence recorded today. Open Handover Directives to prepare relief instructions.";
  document.getElementById("handover-header").textContent = outRecord ? `Handover — ${outRecord.classes}` : "Class Handover & Relief Directives";
  document.getElementById("handover-display").textContent = handoverText;
  document.getElementById("handover-page-copy").textContent = handoverText;

  const fileBadge = document.getElementById("handover-file-badge");
  fileBadge.innerHTML =
    outRecord && outRecord.worksheetName
      ? `<div class="doc-item"><span class="doc-item-left"><span class="material-symbols-rounded inline-sym" aria-hidden="true">description</span><span>${outRecord.worksheetName}</span></span><span class="doc-tag">Relief Pack</span></div>`
      : "";

  const showMoreBtn = document.getElementById("teacher-show-more-team");
  const teamContainer = document.getElementById("teacher-team-leaves-list");
  if (state.outToday.length <= 3) {
    showMoreBtn.style.display = "none";
  } else {
    showMoreBtn.style.display = "inline-block";
    showMoreBtn.textContent = showAllTeamLeaves ? "Show less ↑" : `Show more (${state.outToday.length - 3}) →`;
  }
  const teamItems = showAllTeamLeaves ? state.outToday : state.outToday.slice(0, 3);
  teamContainer.innerHTML = teamItems.length
    ? teamItems.map((item) => {
        const pPhoto = state.staffAvatars[item.teacher] || (item.teacher === teacherName ? myPhoto : "");
        const avatarInner = pPhoto ? `<img src="${pPhoto}" alt="${item.teacher}" />` : getInitials(item.teacher);
        return `
          <div class="team-leave-row">
            <div class="team-person-left">
              <span class="team-avatar-circle">${avatarInner}</span>
              <div>
                <div class="team-name">${item.teacher}</div>
                <div class="team-sub">${item.reason} · ${item.classes}</div>
              </div>
            </div>
            <div class="team-status-right">
              ${item.cover ? `Covered (${item.cover})` : "On leave"}
              <span>Returns ${item.returnDate}</span>
            </div>
          </div>`;
      }).join("")
    : `<p class="req-dates">No staff currently on leave today.</p>`;

  const miniChat = document.getElementById("mini-chat-preview");
  const lastMsg = state.messages[state.messages.length - 1];
  miniChat.innerHTML = lastMsg
    ? `<div class="chat-bubble"><span class="chat-sender">${lastMsg.sender}:</span> ${lastMsg.text || "[Attachment]"} <span class="req-dates">(${lastMsg.time})</span></div>`
    : `<p>No recent communications.</p>`;

  const docs = state.teacherDocs[teacherName] || [];
  const docsList = document.getElementById("teacher-docs-list");
  docsList.innerHTML = docs.length
    ? docs.map((d) => `<div class="doc-item"><span class="doc-item-left"><span class="material-symbols-rounded inline-sym" aria-hidden="true">attach_file</span><span>${d.name} (${d.date})</span></span><span class="doc-tag">${d.type}</span></div>`).join("")
    : `<p class="req-dates">No supporting documents on file.</p>`;

  const myRequests = state.requests.filter((r) => r.teacher === teacherName);
  document.getElementById("my-latest-count").textContent = `${myRequests.length} records`;

  const reqList = document.getElementById("teacher-requests-list");
  reqList.innerHTML = myRequests.length
    ? myRequests.slice(0, 3).map((r) => `
      <div class="latest-leave-item">
        <div>
          <div class="req-title">${r.reason} <span class="req-dates">(${r.duration})</span></div>
          <div class="req-dates">${r.dates}${r.status === "Approved" ? " · Accepted (Email sent)" : r.status === "Rejected" ? " · Declined (Email sent)" : ""}</div>
        </div>
        <span class="status-pill ${r.status.toLowerCase()}">${r.status === "Approved" ? "Accepted" : r.status}</span>
      </div>`).join("")
    : `<p class="req-dates">No leave history records on file.</p>`;

  const fullHistoryEl = document.getElementById("teacher-history-full-list");
  fullHistoryEl.innerHTML = myRequests.length
    ? myRequests.map((r) => `
      <div class="latest-leave-item">
        <div>
          <div class="req-title">${r.reason} <span class="req-dates">(${r.duration})</span></div>
          <div class="req-dates">${r.dates}${r.classes ? ` · ${r.classes}` : ""}${r.status !== "Pending" ? " · Decision email dispatched" : ""}</div>
        </div>
        <span class="status-pill ${r.status.toLowerCase()}">${r.status === "Approved" ? "Accepted" : r.status}</span>
      </div>`).join("")
    : `<p class="req-dates">No leave history records on file.</p>`;

  hydrateInlineFormFromDraftOrDefaults();
}

document.getElementById("teacher-show-more-team")?.addEventListener("click", () => {
  showAllTeamLeaves = !showAllTeamLeaves;
  renderTeacher();
});

document.getElementById("teacher-notif-bell")?.addEventListener("click", () => {
  showToast(state.latestNotification);
});

// CHAT RENDERING
function buildChatHTML() {
  const currentSenderLabel = state.currentUser.role === "admin" ? "Principal (Admin)" : state.currentUser.name;
  return state.messages.map((m) => {
    const isMine = m.sender === currentSenderLabel;
    let attachmentHTML = "";
    if (m.attachment) {
      if (m.attachment.type.startsWith("image/") && m.attachment.url) {
        attachmentHTML = `<img src="${m.attachment.url}" class="chat-media-preview" alt="Attachment" />`;
      } else if (m.attachment.type.startsWith("video/") && m.attachment.url) {
        attachmentHTML = `<video src="${m.attachment.url}" controls class="chat-video-preview"></video>`;
      } else {
        attachmentHTML = `<div class="doc-item" style="margin-top:6px;"><span class="doc-item-left"><span class="material-symbols-rounded inline-sym" aria-hidden="true">attach_file</span><span>${m.attachment.name}</span></span><span class="doc-tag">File</span></div>`;
      }
    }
    return `
      <div class="chat-msg-row ${isMine ? "mine" : "theirs"}">
        <div class="chat-bubble-card">
          <div class="chat-msg-header">
            <span><strong>${m.sender}</strong></span>
            <span>${m.time}</span>
          </div>
          ${m.text ? `<div>${m.text}</div>` : ""}
          ${attachmentHTML}
        </div>
      </div>`;
  }).join("");
}

function renderAllChatContainers() {
  const html = buildChatHTML();
  ["teacher-chat-messages-container", "admin-chat-messages-container"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.innerHTML = html;
      el.scrollTop = el.scrollHeight;
    }
  });
}

async function handleChatSubmit(inputEl, fileInputEl, barEl, nameEl) {
  const text = inputEl.value.trim();
  const file = fileInputEl.files?.[0];
  if (!text && !file) return;

  const senderName = state.currentUser.role === "admin" ? "Principal (Admin)" : state.currentUser.name;
  let attachmentData = null;
  if (file) {
    const uploaded = await uploadToPortalStorage(file, "chat");
    if (!uploaded) return;
    attachmentData = { name: uploaded.name, type: file.type || "application/octet-stream", url: uploaded.url };
  }

  await sbClient.from("chat_messages").insert({
    sender_id: state.currentUser.id || null,
    sender_label: senderName,
    message_text: text || "",
    attachment_name: attachmentData ? attachmentData.name : null,
    attachment_type: attachmentData ? attachmentData.type : null,
    attachment_url: attachmentData ? attachmentData.url : null,
  });

  inputEl.value = "";
  fileInputEl.value = "";
  barEl.style.display = "none";
  nameEl.textContent = "";
  await hydrateAllLiveData();
}

const tChatFile = document.getElementById("teacher-chat-file-input");
const tChatBar = document.getElementById("teacher-chat-selected-file-bar");
const tChatName = document.getElementById("teacher-chat-selected-file-name");
tChatFile?.addEventListener("change", () => {
  const f = tChatFile.files?.[0];
  if (f) {
    tChatName.innerHTML = `<span class="doc-item-left"><span class="material-symbols-rounded inline-sym" aria-hidden="true">attach_file</span><span>Attached: ${f.name}</span></span>`;
    tChatBar.style.display = "flex";
  } else {
    tChatBar.style.display = "none";
  }
});
document.getElementById("teacher-clear-chat-file-btn")?.addEventListener("click", () => {
  tChatFile.value = "";
  tChatBar.style.display = "none";
});
document.getElementById("teacher-chat-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  handleChatSubmit(document.getElementById("teacher-chat-input-msg"), tChatFile, tChatBar, tChatName);
});

const aChatFile = document.getElementById("admin-chat-file-input");
const aChatBar = document.getElementById("admin-chat-selected-file-bar");
const aChatName = document.getElementById("admin-chat-selected-file-name");
aChatFile?.addEventListener("change", () => {
  const f = aChatFile.files?.[0];
  if (f) {
    aChatName.innerHTML = `<span class="doc-item-left"><span class="material-symbols-rounded inline-sym" aria-hidden="true">attach_file</span><span>Attached: ${f.name}</span></span>`;
    aChatBar.style.display = "flex";
  } else {
    aChatBar.style.display = "none";
  }
});
document.getElementById("admin-clear-chat-file-btn")?.addEventListener("click", () => {
  aChatFile.value = "";
  aChatBar.style.display = "none";
});
document.getElementById("admin-chat-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  handleChatSubmit(document.getElementById("admin-chat-input-msg"), aChatFile, aChatBar, aChatName);
});

// EMERGENCY SICK ALERT & MODALS
document.getElementById("emergency-alert-btn")?.addEventListener("click", async () => {
  const teacher = state.currentUser.name;
  const staffRec = getStaffByName(teacher);
  const applicantEmail = state.settings.email || staffRec?.email || "murendenimuleba5@gmail.com";
  const targetAdminEmail = state.adminEmail || "murendenimuleba5@gmail.com";
  const todayIso = new Date().toISOString().slice(0, 10);

  const urgentEntry = {
    staff_id: staffRec?.id || null,
    reason: "Same-Day Sick Notice",
    duration: "Full Day",
    return_label: "Next School Day (TBC)",
    classes: "All scheduled periods today",
    handover: "Same-day illness reported. Relief teaching folder available at educator station.",
    worksheet_name: null,
    urgent: true,
    cover_staff_name: null,
  };

  const { data: insertedReq } = await sbClient
    .from("leave_requests")
    .insert({
      staff_id: staffRec?.id || null,
      applicant_name: teacher,
      applicant_email: applicantEmail,
      admin_email: targetAdminEmail,
      leave_type: "Same-Day Sick Leave",
      duration: "Full Day",
      start_date: todayIso,
      return_date: todayIso,
      affected_classes: urgentEntry.classes,
      handover_notes: urgentEntry.handover,
      is_urgent: true,
      status: "Pending",
    })
    .select()
    .single();

  await Promise.all([
    sbClient.from("active_absences").insert(urgentEntry),
    staffRec?.id ? deductLeaveBalanceInDb(staffRec.id, "Sick Leave", "Full Day") : Promise.resolve(),
    sbClient.from("chat_messages").insert({
      sender_id: staffRec?.id || null,
      sender_label: teacher,
      message_text: "Same-Day Sick Notice submitted. Relief coverage requested for today's timetable.",
    }),
    triggerEdgeEmail({
      to: targetAdminEmail,
      subject: `URGENT Same-Day Sick Notice: ${teacher}`,
      text: `${teacher} submitted a Same-Day Sick Notice for ${todayIso}. Classes: ${urgentEntry.classes}.`,
      html: `
        <h3>URGENT Same-Day Sick Notice</h3>
        <p><strong>Staff:</strong> ${teacher} (${applicantEmail})</p>
        <p><strong>Date:</strong> ${todayIso}</p>
        <p><strong>Classes:</strong> ${urgentEntry.classes}</p>
      `,
      leaveRequestId: insertedReq?.id || null,
      eventType: "submitted_to_admin",
    }),
  ]);

  await hydrateAllLiveData();
  showToast("Same-day sick notice saved & emailed to admin.");
});

document.getElementById("quick-doc-upload")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const teacher = state.currentUser.name;
  const staffRec = getStaffByName(teacher);
  const uploaded = await uploadToPortalStorage(file, "documents");
  if (!uploaded) return;
  await sbClient.from("staff_documents").insert({
    staff_id: staffRec?.id || null,
    file_name: file.name,
    file_url: uploaded.url,
    doc_type: "Official Record",
  });
  await hydrateAllLiveData();
  showToast(`Uploaded ${file.name} to Supabase.`);
});

const leaveModal = document.getElementById("leave-modal");
document.getElementById("open-leave-modal-btn")?.addEventListener("click", () => leaveModal?.classList.add("open"));
document.getElementById("close-leave-modal")?.addEventListener("click", () => leaveModal?.classList.remove("open"));
document.getElementById("cancel-leave-btn")?.addEventListener("click", () => leaveModal?.classList.remove("open"));

document.getElementById("leave-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await createLeaveSubmission({
    teacher: state.currentUser.name,
    reason: document.getElementById("leave-type").value,
    duration: document.getElementById("day-duration").value,
    startRaw: document.getElementById("start-date").value,
    returnRaw: document.getElementById("return-date").value,
    classes: document.getElementById("affected-classes").value,
    handover: document.getElementById("handover-input").value,
    worksheetFile: document.getElementById("worksheet-file").files?.[0],
    medicalFile: document.getElementById("medical-file").files?.[0],
    isOutToday: document.getElementById("out-today-check").checked
  });
  leaveModal?.classList.remove("open");
  e.target.reset();
  await hydrateAllLiveData();
});

const handoverModal = document.getElementById("handover-modal");
document.getElementById("open-handover-modal-btn")?.addEventListener("click", () => handoverModal?.classList.add("open"));
document.getElementById("close-handover-modal")?.addEventListener("click", () => handoverModal?.classList.remove("open"));
document.getElementById("cancel-handover-btn")?.addEventListener("click", () => handoverModal?.classList.remove("open"));

document.getElementById("handover-only-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const teacher = state.currentUser.name;
  const staffRec = getStaffByName(teacher);
  const classes = document.getElementById("handover-only-classes").value;
  const notes = document.getElementById("handover-only-notes").value;
  const file = document.getElementById("handover-only-file").files?.[0];
  const uploadedFile = await uploadToPortalStorage(file, "worksheets");

  const existingOut = state.outToday.find((o) => o.teacher === teacher);
  if (existingOut) {
    await sbClient
      .from("active_absences")
      .update({
        classes,
        handover: notes,
        worksheet_name: uploadedFile ? file.name : existingOut.worksheetName,
      })
      .eq("id", existingOut.id);
  } else {
    await sbClient.from("active_absences").insert({
      staff_id: staffRec?.id || null,
      reason: "Scheduled Absence",
      duration: "Full Day",
      return_label: "Next School Day",
      classes,
      handover: notes,
      worksheet_name: uploadedFile ? file.name : null,
      urgent: false,
      cover_staff_name: null,
    });
  }

  if (uploadedFile && file) {
    await sbClient.from("staff_documents").insert({
      staff_id: staffRec?.id || null,
      file_name: file.name,
      file_url: uploadedFile.url,
      doc_type: "Relief Worksheet",
    });
  }

  handoverModal?.classList.remove("open");
  e.target.reset();
  await hydrateAllLiveData();
  showToast("Handover directives saved to Supabase.");
});

// ADMIN RENDERING & DELEGATED ACTIONS
document.getElementById("admin-search-input")?.addEventListener("input", renderAdmin);
document.getElementById("admin-status-filter")?.addEventListener("change", renderAdmin);

function buildOutCardsHTML(filteredOut) {
  if (!filteredOut.length) return `<p class="req-dates">No matching staff absences found.</p>`;
  return filteredOut.map((item) => `
    <div class="out-card ${item.urgent ? "emergency-card" : ""}">
      <div>
        <div class="out-card-top">
          <h4>${item.teacher}</h4>
          ${item.urgent ? `<span class="urgent-tag">SAME-DAY NOTICE</span>` : ""}
        </div>
        <div class="out-reason">${item.reason} (${item.duration}) · returns ${item.returnDate}</div>
        <div class="out-classes">${item.classes}</div>
        <div class="out-handover-note">
          <strong>Handover:</strong> ${item.handover}
          ${item.worksheetName ? `<br><span class="doc-tag"><span class="material-symbols-rounded inline-sym" aria-hidden="true">description</span> ${item.worksheetName}</span>` : ""}
        </div>
      </div>
      <div class="card-footer-actions">
        ${item.cover
          ? `<button class="cover-badge covered" type="button" data-action="cover" data-out-id="${item.id}">COVER ASSIGNED · ${item.cover}</button>`
          : `<button class="cover-badge needed" type="button" data-action="cover" data-out-id="${item.id}">COVER REQUIRED</button>`}
        <button class="btn-link-soft" type="button" data-action="return" data-out-id="${item.id}">Record Return</button>
      </div>
    </div>`).join("");
}

function renderAdmin() {
  const adminPhoto = state.settings.avatarUrl || state.staffAvatars["Principal (Admin)"] || "";
  setAvatarButtonContent(document.getElementById("admin-avatar-chip"), "Principal (Admin)", adminPhoto);

  const query = (document.getElementById("admin-search-input")?.value || "").trim().toLowerCase();
  const statusFilter = document.getElementById("admin-status-filter")?.value || "ALL";

  document.getElementById("admin-alert-bar-text").innerHTML = `<strong>Dispatch Notice:</strong> ${state.latestNotification}`;
  document.getElementById("out-count-badge").textContent = `${state.outToday.length} / ${state.totalStaff}`;

  const filteredOut = state.outToday.filter((item) => {
    if (!query) return true;
    return item.teacher.toLowerCase().includes(query) || item.reason.toLowerCase().includes(query) || item.classes.toLowerCase().includes(query);
  });

  const outHtml = buildOutCardsHTML(filteredOut);
  const outTop2Html = buildOutCardsHTML(filteredOut.slice(0, 2));
  const whosOutGrid = document.getElementById("whos-out-grid");
  const whosOutPageGrid = document.getElementById("whos-out-page-grid");
  if (whosOutGrid) whosOutGrid.innerHTML = outTop2Html;
  if (whosOutPageGrid) whosOutPageGrid.innerHTML = outHtml;

  const pendingItems = state.requests.filter((r) => r.status === "Pending");
  document.getElementById("pending-count-pill").textContent = `${pendingItems.length} Pending`;
  document.getElementById("admin-pending-rail-badge").textContent = String(pendingItems.length);

  document.getElementById("admin-dashboard-pending-preview").innerHTML = pendingItems.length
    ? pendingItems.map((r) => `
      <div class="latest-leave-item">
        <div>
          <div class="req-title">${r.teacher} — ${r.reason}</div>
          <div class="req-dates">${r.dates} (${r.duration}) · ${r.applicantEmail}</div>
        </div>
        <span class="status-pill pending">Pending</span>
      </div>`).join("")
    : `<p class="req-dates">No leave requests awaiting review.</p>`;

  const filteredRequests = state.requests.filter((req) => {
    const matchesStatus = statusFilter === "ALL" || req.status === statusFilter;
    const matchesQuery = !query || req.teacher.toLowerCase().includes(query) || req.reason.toLowerCase().includes(query) || req.status.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  document.getElementById("approvals-tbody").innerHTML = filteredRequests.map((req) => `
    <tr>
      <td><strong>${req.teacher}</strong><span class="sub-cell">${req.applicantEmail || ""}</span></td>
      <td>${req.reason}<span class="sub-cell">${req.duration}</span></td>
      <td>${req.dates}</td>
      <td>${req.docName ? `<span class="doc-tag"><span class="material-symbols-rounded inline-sym" aria-hidden="true">attach_file</span> ${req.docName}</span>` : `<span class="sub-cell">—</span>`}</td>
      <td class="text-right">
        ${req.status === "Pending" ? `
          <div class="action-btn-group">
            <button class="btn-approve" type="button" data-action="approve" data-req-id="${req.id}">ACCEPT</button>
            <button class="btn-decline" type="button" data-action="decline" data-req-id="${req.id}">DECLINE</button>
          </div>` : `<span class="${req.status === "Approved" ? "approved-label" : "declined-label"}">${req.status === "Approved" ? "ACCEPTED" : "DECLINED"}</span>`}
      </td>
    </tr>`).join("");

  document.getElementById("next-week-grid").innerHTML = state.nextWeek.map((d, idx) => `
    <div class="day-cell" data-day-index="${idx}">
      <span class="day-name">${d.day}</span>
      <span class="day-num">${d.date}</span>
      <div class="day-dots">${d.dots.map((color) => `<i class="dot ${color}"></i>`).join("")}</div>
    </div>`).join("");

  const uncoveredCount = state.outToday.filter((o) => !o.cover).length;
  const attendanceRate = state.totalStaff > 0
    ? (((state.totalStaff - state.outToday.length) / state.totalStaff) * 100).toFixed(1)
    : "100.0";
  document.getElementById("admin-attendance-rate").textContent = `${attendanceRate}%`;

  document.getElementById("hr-stats-grid").innerHTML = `
    <div class="stat-tile"><span>Daily Attendance</span><strong>${attendanceRate}%</strong></div>
    <div class="stat-tile"><span>Uncovered Classes</span><strong>${uncoveredCount}</strong></div>
    <div class="stat-tile"><span>Total Staff</span><strong>${state.totalStaff}</strong></div>
    <div class="stat-tile"><span>Logged Requests</span><strong>${state.requests.length}</strong></div>
  `;
}

document.getElementById("admin-view")?.addEventListener("click", (e) => {
  const actionBtn = e.target.closest("[data-action]");
  if (actionBtn) {
    const action = actionBtn.dataset.action;
    if (action === "cover") openCoverModal(actionBtn.dataset.outId);
    else if (action === "return") markReturned(actionBtn.dataset.outId);
    else if (action === "approve") updateRequestStatus(actionBtn.dataset.reqId, "Approved");
    else if (action === "decline") updateRequestStatus(actionBtn.dataset.reqId, "Rejected");
    return;
  }

  const dayCell = e.target.closest(".day-cell[data-day-index]");
  if (dayCell) {
    inspectCalendarDay(Number(dayCell.dataset.dayIndex));
  }
});

function inspectCalendarDay(index) {
  const day = state.nextWeek[index];
  if (!day) return;
  document.querySelectorAll(".day-cell").forEach((el, i) => el.classList.toggle("selected", i === index));
  document.getElementById("calendar-day-detail").innerHTML = `<strong>${day.day} ${day.date}:</strong> ${day.summary}`;
}

async function updateRequestStatus(id, newStatus) {
  const target = state.requests.find((r) => String(r.id) === String(id));
  if (!target) return;

  const decisionWord = newStatus === "Approved" ? "accepted" : "declined";
  const nowIso = new Date().toISOString();

  const { error } = await sbClient
    .from("leave_requests")
    .update({ status: newStatus, updated_at: nowIso })
    .eq("id", id);

  if (error) {
    showToast(`Failed to update status: ${error.message}`);
    return;
  }

  const staffRec = getStaffByName(target.teacher);
  const recipientEmail = target.applicantEmail || staffRec?.email || "murendenimuleba5@gmail.com";

  await sbClient.from("chat_messages").insert({
    sender_id: state.currentUser.id || null,
    sender_label: "Principal (Admin)",
    message_text: `Leave update for ${target.teacher}: your ${target.reason} request (${target.dates}) has been ${decisionWord}.`,
  });

  if (recipientEmail) {
    await triggerEdgeEmail({
      to: recipientEmail,
      subject: `Leave Request ${newStatus === "Approved" ? "Accepted" : "Declined"}: ${target.reason}`,
      text: `Hello ${target.teacher},\n\nYour ${target.reason} request (${target.duration}) for ${target.dates} has been ${decisionWord.toUpperCase()} by administration.\n\nAusome Learning Minds`,
      html: `
        <p>Hello ${target.teacher},</p>
        <p>Your <strong>${target.reason}</strong> request (${target.duration}) for <strong>${target.dates}</strong> has been <strong>${decisionWord.toUpperCase()}</strong> by administration.</p>
        <p>Ausome Learning Minds</p>
      `,
      leaveRequestId: id,
      eventType: newStatus === "Approved" ? "approved_to_applicant" : "rejected_to_applicant",
    });
  }

  await hydrateAllLiveData();
  showToast(`Request ${decisionWord} & response email sent to ${recipientEmail || target.teacher}.`);
}

async function markReturned(outId) {
  await sbClient
    .from("active_absences")
    .update({ returned_at: new Date().toISOString() })
    .eq("id", outId);

  await hydrateAllLiveData();
  showToast("Staff return recorded in Supabase.");
}

const coverModal = document.getElementById("cover-modal");
const coverPreset = document.getElementById("cover-preset-select");
const customCoverGroup = document.getElementById("custom-cover-group");

coverPreset?.addEventListener("change", () => {
  if (customCoverGroup) {
    customCoverGroup.style.display = coverPreset.value === "CUSTOM" ? "block" : "none";
  }
});

function openCoverModal(outId) {
  const item = state.outToday.find((o) => String(o.id) === String(outId));
  if (!item || !coverModal) return;
  document.getElementById("cover-record-id").value = item.id;
  document.getElementById("cover-teacher-info").textContent = `Assigning relief coverage for ${item.teacher} (${item.classes})`;
  if (coverPreset) coverPreset.value = "";
  if (customCoverGroup) customCoverGroup.style.display = "none";
  coverModal.classList.add("open");
}

document.getElementById("close-cover-modal")?.addEventListener("click", () => coverModal?.classList.remove("open"));
document.getElementById("cancel-cover-btn")?.addEventListener("click", () => coverModal?.classList.remove("open"));

document.getElementById("cover-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("cover-record-id").value;
  const selected = coverPreset?.value || "";
  const customVal = (document.getElementById("cover-staff-input")?.value || "").trim().toUpperCase();
  const finalCover = selected === "CUSTOM" ? customVal : selected;

  if (id && finalCover) {
    await sbClient
      .from("active_absences")
      .update({ cover_staff_name: finalCover })
      .eq("id", id);
    await hydrateAllLiveData();
    showToast(`Relief coverage assigned to ${finalCover}.`);
  }
  coverModal?.classList.remove("open");
});

document.getElementById("export-csv-btn")?.addEventListener("click", () => {
  const rows = [
    ["Staff Member", "Email", "Category", "Session", "Dates", "Status"],
    ...state.requests.map((r) => [r.teacher, r.applicantEmail || "", r.reason, r.duration, r.dates, r.status])
  ];
  const csvBody = rows
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csvBody], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "Ausome_Learning_Minds_Live_Leave_Log.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast("Live leave register exported to CSV.");
});

document.getElementById("export-pdf-btn")?.addEventListener("click", () => {
  window.print();
});

// BOOTSTRAP LIVE REALTIME PORTAL
applyAppearanceSettings();
renderMiniCalendar();
subscribeToRealtimeUpdates();
(async function restoreAuthenticatedSession() {
  const { data: { session } } = await sbClient.auth.getSession();
  if (session?.user) await openPortalForSession(session.user);
})();