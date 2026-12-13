// VERSION 2 (Suggested Upgrade): C:\Users\Production\Documents\Phoenix SDB\frontend\src\App.jsx
import { useEffect, useState } from "react";
import { LAW_CATEGORIES, NEW_EMPLOYEE_GUIDE, WORKPLACE_SAFETY_GUIDES } from "./safetyData";
import "./App.css";
import ComplianceModules from "./ComplianceModules";
import SafetyPlanAndHazmat from "./SafetyPlanAndHazmat";
import { installAuthFetchInterceptor } from "./authInterceptor";

installAuthFetchInterceptor();
const API = import.meta.env.VITE_API_URL || (window.location.hostname === "localhost" ? "http://localhost:3001/api" : "/api");

export default function App() {
  const [tab, setTab] = useState("home");
  const [officer, setOfficer] = useState(() => {
  const saved = localStorage.getItem("phoenix_sdb_officer");
  return saved ? JSON.parse(saved) : null;
});
const [loginUser, setLoginUser] = useState("admin");
const [loginPass, setLoginPass] = useState("");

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
  notify(`מחובר כממונה בטיחות: ${data.officer.full_name} (${data.officer.competency_cert_no})`);
};

const handleLogout = () => {
  localStorage.removeItem("phoenix_sdb_token");
  localStorage.removeItem("phoenix_sdb_officer");
  setOfficer(null);
  notify("התנתקת ממצב עריכת ממונה בטיחות (מצב צפייה בלבד פעיל).");
};
  const [lawSearch, setLawSearch] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [selectedOnboardingEmp, setSelectedOnboardingEmp] = useState("");
  const [onboardingChecked, setOnboardingChecked] = useState(false);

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

  const loadData = async () => {
    try {
      const [s, e, h, i] = await Promise.all([
        fetch(`${API}/dashboard`).then((r) => r.json()),
        fetch(`${API}/employees`).then((r) => r.json()),
        fetch(`${API}/hazards`).then((r) => r.json()),
        fetch(`${API}/incidents`).then((r) => r.json())
      ]);
      setStats(s);
      setEmployees(e);
      setHazards(h);
      setIncidents(i);
    } catch {
      notify("לא ניתן להתחבר לשרת המקומי (פורט 3001). ודא שהרצת node server.js בתיקיית backend.", true);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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
      notify("שים לב: האירוע כולל מעל 3 ימי אי-כושר — חלה חובת דיווח למפקח עבודה אזורי לפי פקודת תאונות ומחלות משלח-יד!", true);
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
    await fetch(`${API}/employees/${selectedOnboardingEmp}/sign-onboarding`, { method: "PATCH" });
    notify("חתימת העובד על תמצית המידע בכתב והדרכת קליטה תועדה בהצלחה!");
    setOnboardingChecked(false);
    setSelectedOnboardingEmp("");
    loadData();
  };

  return (
    <div className="app-container" dir="rtl">
      <header className="top-header no-print">
        <div className="brand-row">
          <div>
            <h1>Phoenix SDB — מערכת ניהול בטיחות וגיהות בעבודה</h1>
            <p>ממשק ממונה בטיחות | מבוסס על חקיקת ISMB, פקודת הבטיחות (נבו 74793) ותקנות ממונים על הבטיחות (נבו 98546)</p>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
  {officer ? (
    <>
      <span className="badge">🛡️ {officer.full_name} ({officer.competency_cert_no})</span>
      <button className="btn-small danger" onClick={handleLogout}>התנתק</button>
    </>
  ) : (
    <form onSubmit={handleLogin} style={{ display: "flex", gap: "6px", alignItems: "center" }}>
      <input style={{ width: "110px", padding: "6px" }} placeholder="משתמש" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} />
      <input style={{ width: "130px", padding: "6px" }} type="password" placeholder="סיסמת ממונה" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} />
      <button type="submit" className="btn-small">כניסת ממונה</button>
    </form>
  )}
  <button className="print-btn" onClick={() => window.print()}>🖨️ הדפסת דו"ח רשמי לביקורת</button>
</div>
          <button className="print-btn" onClick={() => window.print()}>🖨️ הדפסת דו"ח רשמי לביקורת</button>
        </div>

        <nav className="main-nav">
          <button className={tab === "home" ? "active" : ""} onClick={() => setTab("home")}>דף הבית ולוח בקרה</button>
          <button className={tab === "laws" ? "active" : ""} onClick={() => setTab("laws")}>חוקים ותקנות לפי קטגוריות</button>
          <button className={tab === "employees" ? "active" : ""} onClick={() => setTab("employees")}>ניהול עובדים וטפסים</button>
          <button className={tab === "onboarding" ? "active" : ""} onClick={() => setTab("onboarding")}>קליטת עובד חדש + חתימה</button>
          <button className={tab === "guides" ? "active" : ""} onClick={() => setTab("guides")}>מדריכי וכללי בטיחות</button>
          <button className={tab === "compliance" ? "active" : ""} onClick={() => setTab("compliance")}>בדיקות ציוד, היתרים וועדת בטיחות</button>
          <button className={tab === "plan" ? "active" : ""} onClick={() => setTab("plan")}>תכנית בטיחות שנתית וחומ"ס</button>
        </nav>
      </header>

      <main className="content-area">
        {errorMsg && <div className="alert-banner error">{errorMsg}</div>}
        {successMsg && <div className="alert-banner success">{successMsg}</div>}

        {stats.criticalStopWork?.length > 0 && (
          <div className="stop-work-banner">
            <strong>⛔ התראת סכנה מיידית — דרישת עצירת עבודה (תקנה 10 לתקנות ממונים על הבטיחות):</strong>
            <ul>
              {stats.criticalStopWork.map((c) => (
                <li key={c.id}>{c.title} — מיקום: <strong>{c.location}</strong> (דווח ב-{c.reported_date})</li>
              ))}
            </ul>
          </div>
        )}

        {tab === "home" && (
          <section>
            <h2>לוח בקרה רגולטורי לממונה הבטיחות</h2>
            <div className="kpi-grid">
              <div className="kpi-card">
                <h3>סה"כ עובדים במצבת</h3>
                <span className="kpi-num">{stats.totalEmployees}</span>
              </div>
              <div className={`kpi-card ${stats.expiredTraining > 0 ? "danger" : ""}`}>
                <h3>עובדים שהדרכתם השנתית פגה</h3>
                <span className="kpi-num">{stats.expiredTraining}</span>
              </div>
              <div className={`kpi-card ${stats.unsignedOnboarding > 0 ? "warning" : ""}`}>
                <h3>ממתינים לחתימת תמצית סיכונים</h3>
                <span className="kpi-num">{stats.unsignedOnboarding}</span>
              </div>
              <div className={`kpi-card ${stats.openHazards > 0 ? "warning" : ""}`}>
                <h3>מפגעי בטיחות פתוחים</h3>
                <span className="kpi-num">{stats.openHazards}</span>
              </div>
              <div className={`kpi-card ${stats.ministryReportIncidents > 0 ? "danger" : ""}`}>
                <h3>תאונות החייבות בדיווח למפקח עבודה</h3>
                <span className="kpi-num">{stats.ministryReportIncidents}</span>
              </div>
            </div>

            <div className="quick-grid">
              <div className="panel">
                <h3>בקרת חובות סטטוטוריות (נבו 74793 + נבו 98546)</h3>
                <ul>
                  <li><strong>בדיקות תקופתיות (פקודת הבטיחות 74793):</strong> אביזרי הרמה (6 חודשים), מכונות הרמה ומלגזות (14 חודשים), קולטי אוויר ודודי קיטור.</li>
                  <li><strong>ועדת בטיחות (חוק ארגון הפיקוח 1954):</strong> חובה החל מ-25 עובדים בהרכב פריטטי (שווה עובדים-הנהלה).</li>
                  <li><strong>מינוי ממונה בטיחות (תקנה 4 - נבו 98546):</strong> חובה במפעל מ-50 עובדים או מבצע בנייה מ-100 עובדים.</li>
                  <li><strong>מסירת מידע והדרכה (תקנות 1999):</strong> תמצית מידע בכתב ביום הראשון ורענון שנתי כל 365 יום.</li>
                </ul>
                <div className="btn-row no-print">
                  <button onClick={() => setTab("laws")}>עיון במאגר החוקים המלא</button>
                  <button onClick={() => setTab("onboarding")}>החתמת עובד חדש</button>
                  <button onClick={() => setTab("guides")}>מדריכי וכללי ברזל</button>
                </div>
              </div>

              <div className="panel">
                <h3>סטטוס מפגעים פתוחים אחרונים</h3>
                {hazards.filter((h) => h.status === "פתוח").length === 0 ? (
                  <p>אין מפגעים פתוחים כעת.</p>
                ) : (
                  <ul>
                    {hazards.filter((h) => h.status === "פתוח").slice(0, 6).map((h) => (
                      <li key={h.id}>
                        <strong>{h.title}</strong> | {h.location} | חומרה: <strong>{h.severity}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}

        {tab === "laws" && (
          <section>
            <div className="header-with-filter">
              <h2>חוקים ותקנות בטיחות לפי קטגוריות (ISMB + נבו 74793 + נבו 98546)</h2>
              <input
                className="search-input no-print"
                placeholder="חיפוש חוק, תקנה, עבודה בגובה, מקום מוקף, צמ״א..."
                value={lawSearch}
                onChange={(e) => setLawSearch(e.target.value)}
              />
            </div>

            {LAW_CATEGORIES.map((cat) => {
              const filteredLaws = cat.laws.filter((l) =>
                [l.code, l.summary, ...l.keyRequirements].join(" ").includes(lawSearch)
              );
              if (filteredLaws.length === 0) return null;
              return (
                <div key={cat.id} className="panel">
                  <h3>{cat.categoryTitle}</h3>
                  {filteredLaws.map((law, idx) => (
                    <div key={idx} className="law-box">
                      <div className="law-header">
                        <strong>{law.code}</strong>
                        <a href={law.sourceUrl} target="_blank" rel="noreferrer">לנוסח הרשמי ({law.authority}) ↗</a>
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
              );
            })}
          </section>
        )}

        {tab === "employees" && (
          <section>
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
                    <th>סטטוס הדרכה שנתית (365 יום)</th>
                    <th>תמצית סיכונים בכתב</th>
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
                      <td>
                        {emp.signed_risk_summary ? `✅ נחתם (${emp.signed_at})` : "⚠️ טרם נחתם"}
                      </td>
                      <td>{emp.certifications || "ללא"} | צמ"א: {emp.ppe_issued || "לא רשום"}</td>
                      <td className="no-print">
                        <button className="btn-small danger" onClick={async () => {
                          await fetch(`${API}/employees/${emp.id}`, { method: "DELETE" });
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
                            await fetch(`${API}/hazards/${h.id}/close`, { method: "PATCH" });
                            loadData();
                          }}>אשר תיקון וסגירה</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "onboarding" && (
          <section>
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
                    אני מצהיר/ה כי קיבלתי ביום תחילת עבודתי תמצית מידע בכתב בדבר הסיכונים בעמדת העבודה, הדרכת בטיחות וציוד מגן אישי, ואני מתחייב/ת לפעול לפי כללי הבטיחות.
                  </label>

                  <button disabled={!selectedOnboardingEmp || !onboardingChecked} onClick={handleSignOnboarding}>
                    אישור וחתימה דיגיטלית בתיק העובד
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === "guides" && (
          <section>
            <h2>מדריכי בטיחות וכללי עבודה מחייבים בארגון</h2>
            {WORKPLACE_SAFETY_GUIDES.map((g) => (
              <div key={g.id} className="panel">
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
          </section>
        )}

        {tab === "compliance" && <ComplianceModules apiBase={API} />}
        {tab === "plan" && <SafetyPlanAndHazmat apiBase={API} />}
      </main>
    </div>
  );
}