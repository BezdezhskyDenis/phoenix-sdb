// C:\Users\Production\Documents\Phoenix SDB\frontend\src\App.jsx
import { useEffect, useMemo, useState } from "react";
import { LAW_CATEGORIES, NEW_EMPLOYEE_GUIDE, WORKPLACE_SAFETY_GUIDES } from "./safetyData";
import ComplianceModules from "./ComplianceModules";
import SafetyPlanAndHazmat from "./SafetyPlanAndHazmat";
import { installAuthFetchInterceptor } from "./authInterceptor";
import "./App.css";

installAuthFetchInterceptor();

const API =
  import.meta.env.VITE_API_URL ||
  (window.location.hostname === "localhost" ? "http://localhost:3001/api" : "/api");

const STUDY_THEMES = [
  "תפקידי ממונה בטיחות וחקיקה",
  "בטיחות בעבודה בגובה ופיגומים",
  "חשמל, LOTO ואנרגיה מסוכנת",
  "חומרים מסוכנים (חומ״ס) ו-SDS",
  "גיהות תעסוקתית, ניטור ורפואה",
  "מכונות, הרמה, לחץ וכיבוי אש",
  "תחקירי תאונות וניהול סיכונים"
];

export default function App() {
  const [page, setPage] = useState("home"); // home | laws-study | operations | admin-users
  const [subSection, setSubSection] = useState("all");
  const [globalSearch, setGlobalSearch] = useState("");
  const [selectedTheme, setSelectedTheme] = useState("הכל");

  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [selectedOnboardingEmp, setSelectedOnboardingEmp] = useState("");
  const [onboardingChecked, setOnboardingChecked] = useState(false);

  // Auth & User Management state
  const [officer, setOfficer] = useState(() => {
    try {
      const saved = localStorage.getItem("phoenix_sdb_officer");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loginUser, setLoginUser] = useState("admin");
  const [loginPass, setLoginPass] = useState("");
  const [usersList, setUsersList] = useState([]);

  const [profileForm, setProfileForm] = useState({
    full_name: officer?.full_name || "",
    role_title: officer?.role_title || "ממונה בטיחות",
    email: officer?.email || "",
    competency_cert_no: officer?.competency_cert_no || "",
    current_password: "",
    new_password: ""
  });

  const [newUserForm, setNewUserForm] = useState({
    username: "",
    password: "",
    full_name: "",
    role_title: "ממונה / נאמן בטיחות",
    email: "",
    competency_cert_no: ""
  });

  const [editingUserId, setEditingUserId] = useState(null);
  const [editUserForm, setEditUserForm] = useState({
    full_name: "",
    role_title: "",
    email: "",
    competency_cert_no: "",
    new_password: ""
  });

  // Study materials state (ready for PDF / Word study documents)
  const [studyMaterials, setStudyMaterials] = useState([]);
  const [studyForm, setStudyForm] = useState({
    title: "",
    category: "חומרי לימוד והכשרה",
    theme: STUDY_THEMES[0],
    source_file_type: "PDF / Word",
    legal_reference: "נבו 74793 / נבו 98546 / ISMB",
    summary: "",
    key_points: ""
  });

  const [stats, setStats] = useState({
    totalEmployees: 0,
    expiredTraining: 0,
    unsignedOnboarding: 0,
    openHazards: 0,
    criticalStopWork: [],
    ministryReportIncidents: 0
  });
  const [employees, setEmployees] = useState([]);
  const [hazards, setHazards] = useState([]);
  const [incidents, setIncidents] = useState([]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const [empForm, setEmpForm] = useState({
    full_name: "", id_number: "", department: "", role: "", phone: "",
    start_date: todayStr, last_training_date: todayStr,
    certifications: "", ppe_issued: "", signed_risk_summary: false
  });

  const [hazardForm, setHazardForm] = useState({
    title: "", location: "", severity: "בינונית",
    legal_clause: "פקודת הבטיחות בעבודה (74793) / תקנה 10 (98546)",
    reported_date: todayStr, notes: ""
  });

  const [incidentForm, setIncidentForm] = useState({
    employee_name: "", incident_date: todayStr, incident_type: "כמעט ונפגע",
    location: "", days_lost: 0, description: "", corrective_action: ""
  });

  const notify = (msg, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setSuccessMsg("");
    } else {
      setSuccessMsg(msg);
      setErrorMsg("");
    }
  };

  const loadUsers = async () => {
    try {
      const res = await fetch(`${API}/users`);
      if (res.ok) {
        const list = await res.json();
        setUsersList(list);
      }
    } catch {
      // Ignore if offline
    }
  };

  const loadData = async () => {
    try {
      const [s, e, h, i, st] = await Promise.all([
        fetch(`${API}/dashboard`).then((r) => r.json()),
        fetch(`${API}/employees`).then((r) => r.json()),
        fetch(`${API}/hazards`).then((r) => r.json()),
        fetch(`${API}/incidents`).then((r) => r.json()),
        fetch(`${API}/study-materials`).then((r) => r.json())
      ]);
      if (!s.error) setStats(s);
      if (Array.isArray(e)) setEmployees(e);
      if (Array.isArray(h)) setHazards(h);
      if (Array.isArray(i)) setIncidents(i);
      if (Array.isArray(st)) setStudyMaterials(st);
      await loadUsers();
    } catch {
      notify("לא ניתן להתחבר לשרת. ודא שהשרת פועל והחיבור למסד הנתונים תקין.", true);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (officer) {
      setProfileForm((prev) => ({
        ...prev,
        full_name: officer.full_name || "",
        role_title: officer.role_title || "ממונה בטיחות",
        email: officer.email || "",
        competency_cert_no: officer.competency_cert_no || "",
        current_password: "",
        new_password: ""
      }));
    }
  }, [officer]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: loginUser, password: loginPass })
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאת התחברות", true);

    localStorage.setItem("phoenix_sdb_token", data.token);
    localStorage.setItem("phoenix_sdb_officer", JSON.stringify(data.officer));
    setOfficer(data.officer);
    setLoginPass("");
    notify(`מחובר כעת: ${data.officer.full_name} (${data.officer.competency_cert_no})`);
    loadUsers();
  };

  const handleLogout = () => {
    localStorage.removeItem("phoenix_sdb_token");
    localStorage.removeItem("phoenix_sdb_officer");
    setOfficer(null);
    setEditingUserId(null);
    notify("התנתקת מהמערכת. מצב צפייה חופשי פעיל.");
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/auth/me`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileForm)
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה בעדכון הפרופיל", true);

    if (data.token) localStorage.setItem("phoenix_sdb_token", data.token);
    if (data.officer) {
      localStorage.setItem("phoenix_sdb_officer", JSON.stringify(data.officer));
      setOfficer(data.officer);
    }
    setProfileForm((prev) => ({ ...prev, current_password: "", new_password: "" }));
    notify("הפרטים האישיים והסיסמה עודכנו בהצלחה!");
    loadUsers();
  };

  const handleRegisterUser = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/users/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUserForm)
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה בהרשמת משתמש חדש", true);

    notify(`משתמש חדש (${data.username}) נוצר בהצלחה!`);
    setNewUserForm({
      username: "",
      password: "",
      full_name: "",
      role_title: "ממונה / נאמן בטיחות",
      email: "",
      competency_cert_no: ""
    });
    loadUsers();
  };

  const startEditUser = (u) => {
    setEditingUserId(u.id);
    setEditUserForm({
      full_name: u.full_name,
      role_title: u.role_title || "ממונה בטיחות",
      email: u.email || "",
      competency_cert_no: u.competency_cert_no,
      new_password: ""
    });
  };

  const saveEditUser = async (userId) => {
    const res = await fetch(`${API}/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editUserForm)
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה בעדכון המשתמש", true);

    setEditingUserId(null);
    notify("פרטי המשתמש עודכנו במערכת.");
    loadUsers();
  };

  const deleteUser = async (userId) => {
    const res = await fetch(`${API}/users/${userId}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה במחיקת משתמש", true);
    notify("המשתמש נמחק.");
    loadUsers();
  };

  const handleAddStudyMaterial = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/study-materials`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(studyForm)
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה בשמירת חומר הלימוד", true);
    notify("חומר הלימוד נשמר וקוטלג לפי נושא וקטגוריה!");
    setStudyForm({
      title: "",
      category: "חומרי לימוד והכשרה",
      theme: selectedTheme !== "הכל" ? selectedTheme : STUDY_THEMES[0],
      source_file_type: "PDF / Word",
      legal_reference: "נבו 74793 / נבו 98546 / ISMB",
      summary: "",
      key_points: ""
    });
    loadData();
  };

  const submitEmployee = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/employees`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(empForm)
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה בשמירת עובד", true);
    notify("העובד נשמר בהצלחה בפנקס ההדרכות!");
    setEmpForm({
      full_name: "", id_number: "", department: "", role: "", phone: "",
      start_date: todayStr, last_training_date: todayStr,
      certifications: "", ppe_issued: "", signed_risk_summary: false
    });
    loadData();
  };

  const submitHazard = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/hazards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(hazardForm)
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה בתיעוד מפגע", true);
    notify("מפגע הבטיחות תועד ביומן המעקב.");
    setHazardForm({
      title: "", location: "", severity: "בינונית",
      legal_clause: "פקודת הבטיחות בעבודה (74793) / תקנה 10 (98546)",
      reported_date: todayStr, notes: ""
    });
    loadData();
  };

  const submitIncident = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/incidents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(incidentForm)
    });
    const data = await res.json();
    if (!res.ok) return notify("שגיאה בשמירת תחקיר", true);
    if (data.requires_ministry_report) {
      notify("שים לב: האירוע כולל מעל 3 ימי אי-כושר — חלה חובת דיווח למפקח עבודה אזורי!", true);
    } else {
      notify("תחקיר האירוע נשמר במערכת.");
    }
    setIncidentForm({
      employee_name: "", incident_date: todayStr, incident_type: "כמעט ונפגע",
      location: "", days_lost: 0, description: "", corrective_action: ""
    });
    loadData();
  };

  const handleSignOnboarding = async () => {
    if (!selectedOnboardingEmp || !onboardingChecked) return;
    const res = await fetch(`${API}/employees/${selectedOnboardingEmp}/sign-onboarding`, { method: "PATCH" });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "שגיאה בחתימה", true);
    notify("חתימת העובד על תמצית המידע בכתב והדרכת קליטה תועדה בהצלחה!");
    setOnboardingChecked(false);
    setSelectedOnboardingEmp("");
    loadData();
  };

  const q = globalSearch.trim().toLowerCase();

  const matchingLaws = useMemo(() => {
    return LAW_CATEGORIES.map((cat) => ({
      ...cat,
      laws: cat.laws.filter(
        (l) =>
          !q ||
          [cat.categoryTitle, l.code, l.summary, ...l.keyRequirements].join(" ").toLowerCase().includes(q)
      )
    })).filter((cat) => cat.laws.length > 0);
  }, [q]);

  const matchingGuides = useMemo(() => {
    return WORKPLACE_SAFETY_GUIDES.filter(
      (g) => !q || [g.title, g.badge, ...g.rules].join(" ").toLowerCase().includes(q)
    );
  }, [q]);

  const matchingStudies = useMemo(() => {
    return studyMaterials.filter((item) => {
      const themeMatch = selectedTheme === "הכל" || item.theme === selectedTheme;
      const queryMatch =
        !q ||
        [item.title, item.category, item.theme, item.legal_reference, item.summary, item.key_points]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return themeMatch && queryMatch;
    });
  }, [studyMaterials, selectedTheme, q]);

  const navigateTo = (targetPage, targetSub = "all") => {
    setPage(targetPage);
    setSubSection(targetSub);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="app-container" dir="rtl">
      <header className="top-header no-print">
        <div className="header-top-row">
          <div className="brand-block">
            <h1>Phoenix SDB</h1>
            <span>ניהול בטיחות וגיהות בעבודה — ממונה בטיחות</span>
          </div>

          <div className="search-box-wrap">
            <input
              className="global-search-input"
              placeholder="🔍 חיפוש מהיר בחוקים, נהלים, סיכונים וחומרי לימוד..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
            />
            {globalSearch && (
              <button className="clear-search-btn" onClick={() => setGlobalSearch("")}>✕</button>
            )}
          </div>

          <div className="auth-controls-row">
            {officer ? (
              <>
                <button className="user-pill-btn" onClick={() => navigateTo("admin-users", "profile")}>
                  🛡️ {officer.full_name} ({officer.username})
                </button>
                <button className="btn-small danger" onClick={handleLogout}>התנתק</button>
              </>
            ) : (
              <form className="compact-login-form" onSubmit={handleLogin}>
                <input
                  placeholder="משתמש"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                />
                <input
                  type="password"
                  placeholder="סיסמה"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                />
                <button type="submit" className="btn-small">כניסה</button>
              </form>
            )}
            <button className="print-btn" onClick={() => window.print()}>🖨️ הדפסה</button>
          </div>
        </div>

        <nav className="clean-nav" aria-label="ניווט ראשי">
          <button className={page === "home" ? "nav-pill active" : "nav-pill"} onClick={() => navigateTo("home")}>
            דף הבית וחיפוש
          </button>
          <button className={page === "laws-study" ? "nav-pill active" : "nav-pill"} onClick={() => navigateTo("laws-study")}>
            חוקים, נהלים וחומרי לימוד
          </button>
          <button className={page === "operations" ? "nav-pill active" : "nav-pill"} onClick={() => navigateTo("operations")}>
            עובדים, קליטה, ציוד והיתרים
          </button>
          <button className={page === "admin-users" ? "nav-pill active" : "nav-pill"} onClick={() => navigateTo("admin-users")}>
            ניהול משתמשים, תכנית וחומ״ס
          </button>
        </nav>
      </header>

      <main className="content-area">
        {errorMsg && <div className="alert-banner error">{errorMsg}</div>}
        {successMsg && <div className="alert-banner success">{successMsg}</div>}

        {stats.criticalStopWork?.length > 0 && (
          <div className="stop-work-banner">
            <strong>⛔ התראת סכנה מיידית — דרישת עצירת עבודה (תקנה 10):</strong>
            <ul>
              {stats.criticalStopWork.map((c) => (
                <li key={c.id}>{c.title} — מיקום: <strong>{c.location}</strong> ({c.reported_date})</li>
              ))}
            </ul>
          </div>
        )}

        {/* Live cross-site search results banner when user types in global search */}
        {q && (
          <div className="panel search-results-panel">
            <div className="law-header">
              <h3>תוצאות חיפוש עבור: "{globalSearch}"</h3>
              <button className="btn-small" onClick={() => setGlobalSearch("")}>נקה חיפוש</button>
            </div>
            <p className="muted-note">
              נמצאו {matchingLaws.reduce((acc, c) => acc + c.laws.length, 0)} חוקים/תקנות,{" "}
              {matchingGuides.length} מדריכי בטיחות ו-{matchingStudies.length} חומרי לימוד.
            </p>
            <div className="quick-grid">
              <div>
                <h4>חוקים ותקנות תואמים</h4>
                {matchingLaws.length === 0 ? <p>אין התאמות בחקיקה.</p> : matchingLaws.flatMap((c) =>
                  c.laws.map((l, i) => (
                    <div key={`${c.id}-${i}`} className="mini-result">
                      <strong>{l.code}</strong> — {l.summary}
                    </div>
                  ))
                )}
              </div>
              <div>
                <h4>מדריכים וחומרי לימוד תואמים</h4>
                {matchingGuides.map((g) => (
                  <div key={g.id} className="mini-result">
                    <strong>{g.title}</strong> ({g.badge})
                  </div>
                ))}
                {matchingStudies.map((s) => (
                  <div key={s.id} className="mini-result">
                    <strong>{s.title}</strong> — נושא: {s.theme}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PAGE 1: HOME & CATEGORY HUB */}
        {page === "home" && (
          <section>
            <div className="page-intro">
              <h2>מרכז ניהול הבטיחות — Phoenix SDB</h2>
              <p>בחרו קטגוריה או נושא לעבודה מהירה, צפייה בחקיקה (ISMB, נבו 74793, נבו 98546) או ניהול שוטף.</p>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card">
                <h3>עובדים רשומים</h3>
                <span className="kpi-num">{stats.totalEmployees}</span>
              </div>
              <div className={`kpi-card ${stats.expiredTraining > 0 ? "danger" : ""}`}>
                <h3>הדרכה שנתית פגת תוקף</h3>
                <span className="kpi-num">{stats.expiredTraining}</span>
              </div>
              <div className={`kpi-card ${stats.unsignedOnboarding > 0 ? "warning" : ""}`}>
                <h3>ממתינים לחתימת עובד חדש</h3>
                <span className="kpi-num">{stats.unsignedOnboarding}</span>
              </div>
              <div className={`kpi-card ${stats.openHazards > 0 ? "warning" : ""}`}>
                <h3>מפגעי בטיחות פתוחים</h3>
                <span className="kpi-num">{stats.openHazards}</span>
              </div>
              <div className={`kpi-card ${stats.ministryReportIncidents > 0 ? "danger" : ""}`}>
                <h3>דיווחי מפקח עבודה</h3>
                <span className="kpi-num">{stats.ministryReportIncidents}</span>
              </div>
            </div>

            <div className="category-cards-grid">
              <div className="category-card" onClick={() => navigateTo("laws-study", "laws")}>
                <h3>⚖️ חוקים ותקנות לפי קטגוריות</h3>
                <p>פקודת הבטיחות (74793), תקנות ממוני בטיחות (98546) וחקיקת ISMB מסודרות לפי נושאים.</p>
              </div>
              <div className="category-card" onClick={() => navigateTo("laws-study", "guides")}>
                <h3>📘 כללי ברזל ומדריכי עבודה</h3>
                <p>עבודה בגובה, LOTO וחשמל, חומרים מסוכנים, מקום מוקף ונהלי חירום ופינוי.</p>
              </div>
              <div className="category-card" onClick={() => navigateTo("laws-study", "study")}>
                <h3>🎓 מאגר חומרי לימוד (PDF / Word)</h3>
                <p>אזור ייעודי ומסודר לקליטת חומרי הלימוד שלך לפי נושאים ותקנות.</p>
              </div>
              <div className="category-card" onClick={() => navigateTo("operations", "employees")}>
                <h3>👷 עובדים, קליטה וטפסים</h3>
                <p>פנקס הדרכות שנתי, חתימת עובד חדש על סיכונים, דיווח מפגעים ותחקירי אירועים.</p>
              </div>
              <div className="category-card" onClick={() => navigateTo("operations", "compliance")}>
                <h3>🔧 בדיקות ציוד, היתרים וועדת בטיחות</h3>
                <p>תסקירי בודק מוסמך (6/12/14/26 חודשים), היתרי עבודה/קבלנים ופרוטוקולי ועדה.</p>
              </div>
              <div className="category-card" onClick={() => navigateTo("admin-users", "users")}>
                <h3>👤 משתמשים, סיסמאות ותכנית שנתית</h3>
                <p>הרשמת משתמשים, עריכת פרטים, שינוי סיסמה, מטריצת סיכונים 5×5 ומרשם חומ״ס.</p>
              </div>
            </div>
          </section>
        )}

        {/* PAGE 2: LAWS, GUIDES, ONBOARDING & STUDY MATERIALS */}
        {page === "laws-study" && (
          <section>
            <div className="sub-tabs-bar no-print">
              <button className={subSection === "all" || subSection === "laws" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("laws")}>
                חקיקה לפי קטגוריות
              </button>
              <button className={subSection === "guides" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("guides")}>
                מדריכי וכללי בטיחות
              </button>
              <button className={subSection === "onboarding" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("onboarding")}>
                קליטת עובד חדש וחתימה
              </button>
              <button className={subSection === "study" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("study")}>
                חומרי לימוד (PDF / Word)
              </button>
            </div>

            {(subSection === "all" || subSection === "laws") && (
              <div className="panel">
                <h2>חוקים ותקנות בטיחות בעבודה לפי קטגוריות</h2>
                {matchingLaws.map((cat) => (
                  <div key={cat.id} className="law-box">
                    <h3>{cat.categoryTitle}</h3>
                    {cat.laws.map((law, idx) => (
                      <div key={idx} className="law-inner-item">
                        <div className="law-header">
                          <strong>{law.code}</strong>
                          <a href={law.sourceUrl} target="_blank" rel="noreferrer">למקור הרשמי ({law.authority}) ↗</a>
                        </div>
                        <p>{law.summary}</p>
                        <ul>
                          {law.keyRequirements.map((reqItem, rIdx) => (
                            <li key={rIdx}>{reqItem}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {(subSection === "all" || subSection === "guides") && (
              <div className="panel">
                <h2>מדריכי בטיחות וכללי עבודה מחייבים במקום העבודה</h2>
                {matchingGuides.map((g) => (
                  <div key={g.id} className="law-box">
                    <div className="law-header">
                      <h3>{g.title}</h3>
                      <span className="badge">{g.badge}</span>
                    </div>
                    <ol>
                      {g.rules.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            )}

            {(subSection === "all" || subSection === "onboarding") && (
              <div className="panel">
                <h2>{NEW_EMPLOYEE_GUIDE.title}</h2>
                <p><strong>בסיס חוקי:</strong> {NEW_EMPLOYEE_GUIDE.legalBasis}</p>
                {NEW_EMPLOYEE_GUIDE.steps.map((s) => (
                  <div key={s.step} className="law-box">
                    <strong>שלב {s.step}: {s.title}</strong>
                    <p>{s.details}</p>
                  </div>
                ))}

                <div className="signature-card">
                  <h3>תמצית מידע בכתב בדבר סיכונים בעבודה — הצהרת וחתימת עובד חדש</h3>
                  <ul>
                    {NEW_EMPLOYEE_GUIDE.writtenRiskSummary.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                  <div className="sign-controls no-print">
                    <select value={selectedOnboardingEmp} onChange={(e) => setSelectedOnboardingEmp(e.target.value)}>
                      <option value="">-- בחר עובד לאישור וחתימת קליטה --</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.full_name} (ת.ז. {emp.id_number}) {emp.signed_risk_summary ? "— חתום" : "— ממתין לחתימה"}
                        </option>
                      ))}
                    </select>
                    <label className="checkbox-row">
                      <input type="checkbox" checked={onboardingChecked} onChange={(e) => setOnboardingChecked(e.target.checked)} />
                      אני מצהיר/ה כי קיבלתי ביום תחילת עבודתי תמצית מידע בכתב בדבר הסיכונים, הדרכת בטיחות וצמ״א.
                    </label>
                    <button disabled={!selectedOnboardingEmp || !onboardingChecked} onClick={handleSignOnboarding}>
                      אישור וחתימה דיגיטלית בתיק העובד
                    </button>
                  </div>
                </div>
              </div>
            )}

            {(subSection === "all" || subSection === "study") && (
              <div className="panel">
                <div className="law-header">
                  <div>
                    <h2>מאגר חומרי לימוד והדרכה (מוכן לקליטת PDF ו-Word)</h2>
                    <p className="muted-note">
                      ניתן להוסיף כאן סיכומים מתוך קבצי ה-PDF וה-Word שלך לפי נושא וקטגוריה, ולהיעזר בהם ללימוד ולבדיקות.
                    </p>
                  </div>
                  <select
                    className="theme-filter-select no-print"
                    value={selectedTheme}
                    onChange={(e) => setSelectedTheme(e.target.value)}
                  >
                    <option value="הכל">כל הנושאים ({studyMaterials.length})</option>
                    {STUDY_THEMES.map((th) => (
                      <option key={th} value={th}>{th}</option>
                    ))}
                  </select>
                </div>

                <form className="panel form-box no-print" onSubmit={handleAddStudyMaterial}>
                  <h3>הוספת חומר לימוד / סיכום מסמך (PDF / Word)</h3>
                  <div className="two-col-grid">
                    <input
                      required
                      placeholder="כותרת החומר או שם מסמך הלימוד"
                      value={studyForm.title}
                      onChange={(e) => setStudyForm({ ...studyForm, title: e.target.value })}
                    />
                    <input
                      required
                      placeholder="קטגוריה (למשל: חומרי לימוד, תקנות, נהלים)"
                      value={studyForm.category}
                      onChange={(e) => setStudyForm({ ...studyForm, category: e.target.value })}
                    />
                    <select
                      value={studyForm.theme}
                      onChange={(e) => setStudyForm({ ...studyForm, theme: e.target.value })}
                    >
                      {STUDY_THEMES.map((th) => (
                        <option key={th} value={th}>{th}</option>
                      ))}
                    </select>
                    <input
                      placeholder="סוג קובץ מקור (למשל: PDF, Word / DOCX, מצגת)"
                      value={studyForm.source_file_type}
                      onChange={(e) => setStudyForm({ ...studyForm, source_file_type: e.target.value })}
                    />
                  </div>
                  <input
                    placeholder="אסמכתא חוקית רלוונטית (לדוגמה: פקודת הבטיחות 74793 / תקנה 10 ב-98546)"
                    value={studyForm.legal_reference}
                    onChange={(e) => setStudyForm({ ...studyForm, legal_reference: e.target.value })}
                  />
                  <textarea
                    required
                    placeholder="תקציר החומר / נושאים מרכזיים מהמסמך"
                    value={studyForm.summary}
                    onChange={(e) => setStudyForm({ ...studyForm, summary: e.target.value })}
                  />
                  <textarea
                    required
                    placeholder="נקודות מפתח, כללים או דרישות חשובות ליישום (מופרדות ב-| או בשורות)"
                    value={studyForm.key_points}
                    onChange={(e) => setStudyForm({ ...studyForm, key_points: e.target.value })}
                  />
                  <button type="submit">שמירה במאגר חומרי הלימוד</button>
                </form>

                {matchingStudies.length === 0 ? (
                  <p>אין חומרי לימוד תואמים לסינון הנבחר.</p>
                ) : (
                  matchingStudies.map((item) => (
                    <div key={item.id} className="law-box">
                      <div className="law-header">
                        <div>
                          <strong>{item.title}</strong>{" "}
                          <span className="badge">{item.theme}</span>{" "}
                          <span className="badge">{item.source_file_type}</span>
                        </div>
                        <button
                          className="btn-small danger no-print"
                          onClick={async () => {
                            const res = await fetch(`${API}/study-materials/${item.id}`, { method: "DELETE" });
                            const d = await res.json();
                            if (!res.ok) return notify(d.error || "שגיאה במחיקה", true);
                            notify("חומר הלימוד נמחק.");
                            loadData();
                          }}
                        >
                          מחיקה
                        </button>
                      </div>
                      <p className="muted-note">
                        <strong>קטגוריה:</strong> {item.category} | <strong>אסמכתא:</strong> {item.legal_reference || "כללי"} | <strong>תאריך:</strong> {item.created_at}
                      </p>
                      <p>{item.summary}</p>
                      <p><strong>נקודות מפתח:</strong> {item.key_points}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        )}

        {/* PAGE 3: EMPLOYEES, FORMS, EQUIPMENT, PERMITS & COMMITTEE */}
        {page === "operations" && (
          <section>
            <div className="sub-tabs-bar no-print">
              <button className={subSection === "all" || subSection === "employees" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("employees")}>
                עובדים, מפגעים ותחקירים
              </button>
              <button className={subSection === "compliance" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("compliance")}>
                בדיקות ציוד, היתרים וועדת בטיחות
              </button>
            </div>

            {(subSection === "all" || subSection === "employees") && (
              <>
                <h2>ניהול עובדים, פנקס הדרכות וטפסי ממונה בטיחות</h2>
                <div className="forms-grid no-print">
                  <form className="panel form-box" onSubmit={submitEmployee}>
                    <h3>1. קליטת עובד, פנקס הדרכה וצמ"א</h3>
                    <input required placeholder="שם מלא" value={empForm.full_name} onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })} />
                    <input required placeholder="ת.ז. (9 ספרות כולל ספרת ביקורת)" value={empForm.id_number} onChange={(e) => setEmpForm({ ...empForm, id_number: e.target.value })} />
                    <input required placeholder="מחלקה" value={empForm.department} onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })} />
                    <input required placeholder="תפקיד" value={empForm.role} onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })} />
                    <input placeholder="טלפון נייד" value={empForm.phone} onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })} />
                    <label>תאריך תחילת עבודה:</label>
                    <input required type="date" value={empForm.start_date} onChange={(e) => setEmpForm({ ...empForm, start_date: e.target.value })} />
                    <label>תאריך הדרכת בטיחות אחרונה:</label>
                    <input required type="date" value={empForm.last_training_date} onChange={(e) => setEmpForm({ ...empForm, last_training_date: e.target.value })} />
                    <input placeholder="הסמכות (עבודה בגובה / מלגזה / חשמל / מקום מוקף)" value={empForm.certifications} onChange={(e) => setEmpForm({ ...empForm, certifications: e.target.value })} />
                    <input placeholder="ציוד מגן אישי שנופק" value={empForm.ppe_issued} onChange={(e) => setEmpForm({ ...empForm, ppe_issued: e.target.value })} />
                    <label className="checkbox-row">
                      <input type="checkbox" checked={empForm.signed_risk_summary} onChange={(e) => setEmpForm({ ...empForm, signed_risk_summary: e.target.checked })} />
                      חתם על תמצית מידע בכתב בדבר סיכונים
                    </label>
                    <button type="submit">רישום עובד במערכת</button>
                  </form>

                  <form className="panel form-box" onSubmit={submitHazard}>
                    <h3>2. טופס סקר סיכונים ודיווח מפגע</h3>
                    <input required placeholder="תיאור המפגע שאותר" value={hazardForm.title} onChange={(e) => setHazardForm({ ...hazardForm, title: e.target.value })} />
                    <input required placeholder="מחלקה / עמדה מדויקת" value={hazardForm.location} onChange={(e) => setHazardForm({ ...hazardForm, location: e.target.value })} />
                    <label>רמת סיכון:</label>
                    <select value={hazardForm.severity} onChange={(e) => setHazardForm({ ...hazardForm, severity: e.target.value })}>
                      <option value="נמוכה">נמוכה (מעקב שוטף)</option>
                      <option value="בינונית">בינונית (בקרה הנדסית נדרשת)</option>
                      <option value="גבוהה">גבוהה (טיפול דחוף)</option>
                      <option value="קריטית - עצירת עבודה">קריטית - עצירת עבודה מיידית (צבע אדום)</option>
                    </select>
                    <input placeholder="סעיף חוק רלוונטי" value={hazardForm.legal_clause} onChange={(e) => setHazardForm({ ...hazardForm, legal_clause: e.target.value })} />
                    <label>תאריך איתור:</label>
                    <input required type="date" value={hazardForm.reported_date} onChange={(e) => setHazardForm({ ...hazardForm, reported_date: e.target.value })} />
                    <textarea placeholder="הנחיית ממונה הבטיחות לתיקון" value={hazardForm.notes} onChange={(e) => setHazardForm({ ...hazardForm, notes: e.target.value })} />
                    <button type="submit">פתיחת דרישת תיקון מפגע</button>
                  </form>

                  <form className="panel form-box" onSubmit={submitIncident}>
                    <h3>3. תחקיר תאונת עבודה / כמעט ונפגע</h3>
                    <input required placeholder="שם העובד המעורב" value={incidentForm.employee_name} onChange={(e) => setIncidentForm({ ...incidentForm, employee_name: e.target.value })} />
                    <label>תאריך האירוע:</label>
                    <input required type="date" value={incidentForm.incident_date} onChange={(e) => setIncidentForm({ ...incidentForm, incident_date: e.target.value })} />
                    <select value={incidentForm.incident_type} onChange={(e) => setIncidentForm({ ...incidentForm, incident_type: e.target.value })}>
                      <option value="כמעט ונפגע">כמעט ונפגע (Near Miss)</option>
                      <option value="פציעה קלה - עזרה ראשונה">פציעה קלה - עזרה ראשונה</option>
                      <option value="תאונת עבודה (חובת דיווח למפקח עבודה)">תאונת עבודה / מקרה מסוכן (חובת דיווח)</option>
                    </select>
                    <input required placeholder="זירת האירוע" value={incidentForm.location} onChange={(e) => setIncidentForm({ ...incidentForm, location: e.target.value })} />
                    <label>ימי אי-כושר (מעל 3 ימים מחייב דיווח למפקח עבודה):</label>
                    <input type="number" min="0" value={incidentForm.days_lost} onChange={(e) => setIncidentForm({ ...incidentForm, days_lost: e.target.value })} />
                    <textarea required placeholder="פירוט סיבות ונסיבות האירוע (תקנה 10(א)(7))" value={incidentForm.description} onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })} />
                    <textarea placeholder="לקחים ופעולות מתקנות למניעת הישנות" value={incidentForm.corrective_action} onChange={(e) => setIncidentForm({ ...incidentForm, corrective_action: e.target.value })} />
                    <button type="submit">תיעוד תחקיר בתיק הבטיחות</button>
                  </form>
                </div>

                <div className="panel">
                  <h3>פנקס הדרכות, כשירות עובדים ותמצית סיכונים</h3>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>שם מלא</th>
                        <th>ת.ז.</th>
                        <th>מחלקה / תפקיד</th>
                        <th>סטטוס הדרכה שנתית</th>
                        <th>תמצית סיכונים</th>
                        <th>הסמכות וצמ"א</th>
                        <th className="no-print">פעולות</th>
                      </tr>
                    </thead>
                    <tbody>
                      {employees.map((emp) => (
                        <tr key={emp.id}>
                          <td>{emp.full_name}</td>
                          <td>{emp.id_number}</td>
                          <td>{emp.department} — {emp.role}</td>
                          <td>
                            <span className={emp.training_days_left <= 0 ? "tag-red" : emp.training_days_left <= 30 ? "tag-yellow" : "tag-green"}>
                              {emp.training_status} ({emp.last_training_date})
                            </span>
                          </td>
                          <td>{emp.signed_risk_summary ? `✅ נחתם (${emp.signed_at})` : "⚠️ טרם נחתם"}</td>
                          <td>{emp.certifications || "ללא"} | צמ"א: {emp.ppe_issued || "לא רשום"}</td>
                          <td className="no-print">
                            <button className="btn-small danger" onClick={async () => {
                              const res = await fetch(`${API}/employees/${emp.id}`, { method: "DELETE" });
                              const d = await res.json();
                              if (!res.ok) return notify(d.error || "שגיאה במחיקה", true);
                              loadData();
                            }}>מחק</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="panel">
                  <h3>יומן מפגעים וסקר סיכונים</h3>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>תיאור המפגע</th>
                        <th>מיקום</th>
                        <th>חומרה</th>
                        <th>סעיף חוק</th>
                        <th>סטטוס</th>
                        <th className="no-print">אישור סגירה</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hazards.map((h) => (
                        <tr key={h.id}>
                          <td>{h.title}</td>
                          <td>{h.location}</td>
                          <td><strong>{h.severity}</strong></td>
                          <td>{h.legal_clause}</td>
                          <td>{h.status}</td>
                          <td className="no-print">
                            {h.status === "פתוח" && (
                              <button className="btn-small" onClick={async () => {
                                const res = await fetch(`${API}/hazards/${h.id}/close`, { method: "PATCH" });
                                const d = await res.json();
                                if (!res.ok) return notify(d.error || "שגיאה בסגירה", true);
                                loadData();
                              }}>אשר תיקון וסגירה</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="panel">
                  <h3>יומן תחקירי תאונות וכמעט ונפגע</h3>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>עובד</th>
                        <th>תאריך ומיקום</th>
                        <th>סוג אירוע</th>
                        <th>ימי היעדרות</th>
                        <th>דיווח מפקח עבודה</th>
                        <th>תיאור ופעולה מתקנת</th>
                      </tr>
                    </thead>
                    <tbody>
                      {incidents.map((inc) => (
                        <tr key={inc.id}>
                          <td>{inc.employee_name}</td>
                          <td>{inc.incident_date} — {inc.location}</td>
                          <td>{inc.incident_type}</td>
                          <td>{inc.days_lost}</td>
                          <td>{inc.requires_ministry_report ? "⚠️ חובה" : "רגיל"}</td>
                          <td>{inc.description} {inc.corrective_action ? `| תיקון: ${inc.corrective_action}` : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {(subSection === "all" || subSection === "compliance") && (
              <ComplianceModules apiBase={API} />
            )}
          </section>
        )}

        {/* PAGE 4: USER MANAGEMENT, SELF PASSWORD/PROFILE, ANNUAL PLAN & HAZMAT */}
        {page === "admin-users" && (
          <section>
            <div className="sub-tabs-bar no-print">
              <button className={subSection === "all" || subSection === "users" || subSection === "profile" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("users")}>
                ניהול משתמשים ושינוי סיסמה
              </button>
              <button className={subSection === "plan" ? "sub-pill active" : "sub-pill"} onClick={() => setSubSection("plan")}>
                תכנית שנתית, סיכונים 5×5 וחומ״ס
              </button>
            </div>

            {(subSection === "all" || subSection === "users" || subSection === "profile") && (
              <>
                <h2>ניהול משתמשים, פרופיל אישי ושינוי סיסמה</h2>
                {!officer && (
                  <div className="alert-banner error">
                    לביצוע רישום משתמש חדש, עדכון פרטים, שינוי סיסמה או מחיקה — יש להתחבר תחילה בראש העמוד (ברירת מחדל: משתמש <strong>admin</strong>).
                  </div>
                )}

                <div className="forms-grid no-print">
                  <form className="panel form-box" onSubmit={handleUpdateProfile}>
                    <h3>1. הפרופיל שלי — עדכון פרטים ושינוי סיסמה</h3>
                    <input
                      required
                      placeholder="שם מלא"
                      value={profileForm.full_name}
                      onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                    />
                    <input
                      placeholder="תפקיד (למשל: ממונה בטיחות ראשי)"
                      value={profileForm.role_title}
                      onChange={(e) => setProfileForm({ ...profileForm, role_title: e.target.value })}
                    />
                    <input
                      placeholder="אימייל ליצירת קשר"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    />
                    <input
                      required
                      placeholder="מספר אישור כשירות / תעודה"
                      value={profileForm.competency_cert_no}
                      onChange={(e) => setProfileForm({ ...profileForm, competency_cert_no: e.target.value })}
                    />
                    <label>סיסמה נוכחית (נדרש רק בעת שינוי סיסמה):</label>
                    <input
                      type="password"
                      placeholder="סיסמה נוכחית"
                      value={profileForm.current_password}
                      onChange={(e) => setProfileForm({ ...profileForm, current_password: e.target.value })}
                    />
                    <label>סיסמה חדשה (לפחות 8 תווים):</label>
                    <input
                      type="password"
                      placeholder="סיסמה חדשה"
                      value={profileForm.new_password}
                      onChange={(e) => setProfileForm({ ...profileForm, new_password: e.target.value })}
                    />
                    <button type="submit">שמירת פרטים / שינוי סיסמה</button>
                  </form>

                  <form className="panel form-box" onSubmit={handleRegisterUser}>
                    <h3>2. רישום משתמש חדש למערכת</h3>
                    <input
                      required
                      placeholder="שם משתמש באנגלית (למשל: yossi.safety)"
                      value={newUserForm.username}
                      onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                    />
                    <input
                      required
                      type="password"
                      placeholder="סיסמה ראשונית (לפחות 8 תווים)"
                      value={newUserForm.password}
                      onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                    />
                    <input
                      required
                      placeholder="שם מלא של המשתמש"
                      value={newUserForm.full_name}
                      onChange={(e) => setNewUserForm({ ...newUserForm, full_name: e.target.value })}
                    />
                    <input
                      placeholder="תפקיד (ממונה בטיחות / נאמן בטיחות / עוזר בטיחות)"
                      value={newUserForm.role_title}
                      onChange={(e) => setNewUserForm({ ...newUserForm, role_title: e.target.value })}
                    />
                    <input
                      placeholder="אימייל"
                      value={newUserForm.email}
                      onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    />
                    <input
                      placeholder="מספר אישור כשירות / הערה"
                      value={newUserForm.competency_cert_no}
                      onChange={(e) => setNewUserForm({ ...newUserForm, competency_cert_no: e.target.value })}
                    />
                    <button type="submit">יצירת משתמש חדש</button>
                  </form>
                </div>

                <div className="panel">
                  <h3>רשימת משתמשים קיימים ועריכת נתונים</h3>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>שם משתמש</th>
                        <th>שם מלא</th>
                        <th>תפקיד</th>
                        <th>אימייל</th>
                        <th>אישור כשירות</th>
                        <th className="no-print">ניהול</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usersList.map((u) => {
                        const isEditing = editingUserId === u.id;
                        return (
                          <tr key={u.id}>
                            <td><strong>{u.username}</strong></td>
                            <td>
                              {isEditing ? (
                                <input value={editUserForm.full_name} onChange={(e) => setEditUserForm({ ...editUserForm, full_name: e.target.value })} />
                              ) : (
                                u.full_name
                              )}
                            </td>
                            <td>
                              {isEditing ? (
                                <input value={editUserForm.role_title} onChange={(e) => setEditUserForm({ ...editUserForm, role_title: e.target.value })} />
                              ) : (
                                u.role_title || "ממונה בטיחות"
                              )}
                            </td>
                            <td>
                              {isEditing ? (
                                <input value={editUserForm.email} onChange={(e) => setEditUserForm({ ...editUserForm, email: e.target.value })} />
                              ) : (
                                u.email || "-"
                              )}
                            </td>
                            <td>
                              {isEditing ? (
                                <>
                                  <input
                                    placeholder="אישור כשירות"
                                    value={editUserForm.competency_cert_no}
                                    onChange={(e) => setEditUserForm({ ...editUserForm, competency_cert_no: e.target.value })}
                                  />
                                  <input
                                    type="password"
                                    placeholder="איפוס סיסמה (אופציונלי)"
                                    style={{ marginTop: "6px" }}
                                    value={editUserForm.new_password}
                                    onChange={(e) => setEditUserForm({ ...editUserForm, new_password: e.target.value })}
                                  />
                                </>
                              ) : (
                                u.competency_cert_no
                              )}
                            </td>
                            <td className="no-print">
                              {isEditing ? (
                                <div className="action-stack">
                                  <button className="btn-small" onClick={() => saveEditUser(u.id)}>שמור</button>
                                  <button className="btn-small secondary" onClick={() => setEditingUserId(null)}>ביטול</button>
                                </div>
                              ) : (
                                <div className="action-stack">
                                  <button className="btn-small" onClick={() => startEditUser(u)}>ערוך</button>
                                  <button className="btn-small danger" onClick={() => deleteUser(u.id)}>מחק</button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {(subSection === "all" || subSection === "plan") && (
              <SafetyPlanAndHazmat apiBase={API} />
            )}
          </section>
        )}
      </main>
    </div>
  );
}