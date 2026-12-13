// VERSION 2.2 (Suggested Upgrade): C:\Users\Production\Documents\Phoenix SDB\frontend\src\ComplianceModules.jsx
import { useEffect, useState } from "react";

const PERMIT_CHECKLISTS = {
  "עבודה בגובה (תקנות 2007)": [
    "אומת אישור הדרכת עבודה בגובה בתוקף (שנתיים) לכל עובד בצוות",
    "נבדקו רתמת גוף מלאה, בולם זעזועים, נקודת עיגון תקנית וקובע מגן עם רצועת סנטר",
    "גודר השטח מתחת לאזור העבודה למניעת פגיעה מחפצים נופלים"
  ],
  "כניסה למקום מוקף (סעיפים 88–93 לפקודה)": [
    "בוצע ניטור גזים מוקדם ורציף (חמצן 19.5%-23.5%, היעדר גזים דליקים ורעילים)",
    "הוצב צופה בטיחות קבוע מחוץ לחלל המוקף המחזיק אמצעי קשר וכננת חילוץ",
    "נותקו וננעלו (LOTO) כל צנרות ההזנה והחשמל לחלל המוקף"
  ],
  "עבודה חמה - ריתוך והשחזה": [
    "פונו כל החומרים הדליקים ברדיוס 10 מטר והוצב מטף כיבוי תקין בהישג יד",
    "הוגדר צופה אש למשך העבודה ועד 60 דקות לאחר סיומה"
  ],
  "תדרוך ואישור קבלן חוץ (תקנה 10(א)(16))": [
    "נמסרה לקבלן ולעובדיו תמצית מידע בכתב על סיכוני המפעל ונהלי החירום",
    "נבדקו ביטוחים, הסמכות מקצועיות ותקינות הציוד שהכניס הקבלן לחצרי המפעל"
  ]
};

export default function ComplianceModules({ apiBase }) {
  const [equipment, setEquipment] = useState([]);
  const [permits, setPermits] = useState([]);
  const [protocols, setProtocols] = useState([]);
  const [feedback, setFeedback] = useState({ msg: "", isError: false });

  const todayStr = new Date().toISOString().slice(0, 10);

  const [eqForm, setEqForm] = useState({
    equipment_name: "",
    serial_number: "",
    category_code: "LIFTING_ACCESSORY",
    location: "",
    inspector_name: "",
    inspector_license: "",
    last_inspection_date: todayStr,
    findings: ""
  });

  const defaultPermitType = "עבודה בגובה (תקנות 2007)";
  const [permitForm, setPermitForm] = useState({
    permit_type: defaultPermitType,
    contractor_or_team: "",
    contractor_id_or_company: "",
    location: "",
    valid_date: todayStr,
    supervisor_name: "",
    safety_conditions: ""
  });
  const [checkedItems, setCheckedItems] = useState({});

  const [commForm, setCommForm] = useState({
    meeting_date: todayStr,
    employer_reps: 2,
    worker_reps: 2,
    topics: "",
    decisions: ""
  });

  const loadAll = async () => {
    try {
      const [eq, pe, co] = await Promise.all([
        fetch(`${apiBase}/equipment`).then((r) => r.json()),
        fetch(`${apiBase}/permits`).then((r) => r.json()),
        fetch(`${apiBase}/committee`).then((r) => r.json())
      ]);
      setEquipment(eq);
      setPermits(pe);
      setProtocols(co);
    } catch {
      setFeedback({ msg: "שגיאה בטעינת נתוני בדיקות והיתרים מהשרת.", isError: true });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const currentChecklist = PERMIT_CHECKLISTS[permitForm.permit_type] || [];
  const allChecklistVerified =
    currentChecklist.length > 0 && currentChecklist.every((_, idx) => Boolean(checkedItems[idx]));

  const submitEquipment = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/equipment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(eqForm)
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ msg: data.error || "שגיאה בשמירת תסקיר", isError: true });

    setFeedback({
      msg: `תסקיר הבדיקה נשמר! מועד הבדיקה החוקית הבאה חושב אוטומטית ל-${data.next_inspection_date}.`,
      isError: false
    });
    setEqForm({
      equipment_name: "", serial_number: "", category_code: "LIFTING_ACCESSORY",
      location: "", inspector_name: "", inspector_license: "", last_inspection_date: todayStr, findings: ""
    });
    loadAll();
  };

  const submitPermit = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/permits`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...permitForm,
        checklist_verified: allChecklistVerified,
        checklist_summary: currentChecklist.join(" | ")
      })
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ msg: data.error || "שגיאה בהנפקת היתר", isError: true });

    setFeedback({ msg: "היתר העבודה הונפק ונרשם ביומן הפיקוח.", isError: false });
    setPermitForm({
      permit_type: defaultPermitType, contractor_or_team: "", contractor_id_or_company: "",
      location: "", valid_date: todayStr, supervisor_name: "", safety_conditions: ""
    });
    setCheckedItems({});
    loadAll();
  };

  const submitCommittee = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/committee`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(commForm)
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ msg: data.error || "שגיאה בשמירת פרוטוקול", isError: true });

    if (!data.is_parity_compliant) {
      setFeedback({
        msg: "הפרוטוקול נשמר, אך שים לב: מספר נציגי העובדים אינו שווה למספר נציגי המעסיק (נדרש איזון פריטטי לפי סעיף 10 לחוק ארגון הפיקוח על העבודה!).",
        isError: true
      });
    } else {
      setFeedback({ msg: "פרוטוקול ועדת הבטיחות נשמר בהרכב פריטטי תקין.", isError: false });
    }
    setCommForm({ meeting_date: todayStr, employer_reps: 2, worker_reps: 2, topics: "", decisions: "" });
    loadAll();
  };

  const expiredEquipment = equipment.filter((e) => e.compliance_code === "EXPIRED");

  return (
    <section>
      <h2>פנקס תסקירי ציוד (נבו 74793), היתרי עבודה/קבלנים וועדת בטיחות</h2>

      {feedback.msg && (
        <div className={`alert-banner ${feedback.isError ? "error" : "success"}`}>
          {feedback.msg}
        </div>
      )}

      {expiredEquipment.length > 0 && (
        <div className="stop-work-banner">
          <strong>⛔ איסור הפעלת ציוד — פג תוקף תסקיר בודק מוסמך (פקודת הבטיחות בעבודה 74793):</strong>
          <ul>
            {expiredEquipment.map((eq) => (
              <li key={eq.id}>
                {eq.equipment_name} (סידורי: {eq.serial_number}) במיקום <strong>{eq.location}</strong> — תוקף פג ב-{eq.next_inspection_date}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="forms-grid no-print">
        <form className="panel form-box" onSubmit={submitEquipment}>
          <h3>1. רישום תסקיר בודק מוסמך (חישוב תוקף אוטומטי)</h3>
          <input required placeholder="תיאור הציוד (לדוגמה: מלגזה / כננת / קולט אוויר)" value={eqForm.equipment_name} onChange={(e) => setEqForm({ ...eqForm, equipment_name: e.target.value })} />
          <input required placeholder="מספר סידורי / רישוי ייחודי" value={eqForm.serial_number} onChange={(e) => setEqForm({ ...eqForm, serial_number: e.target.value })} />
          <label>סיווג סטטוטורי לפי פקודת הבטיחות (74793):</label>
          <select value={eqForm.category_code} onChange={(e) => setEqForm({ ...eqForm, category_code: e.target.value })}>
            <option value="LIFTING_ACCESSORY">אביזר הרמה — תוקף 6 חודשים (סעיף 71)</option>
            <option value="ELEVATOR">מעלית נוסעים/משא — תוקף 6 חודשים (סעיף 59)</option>
            <option value="LIFTING_MACHINE">מכונת הרמה / מלגזה / עגורן — תוקף 14 חודשים (סעיף 81)</option>
            <option value="STEAM_BOILER">דוד קיטור — תוקף 14 חודשים (סעיף 110)</option>
            <option value="AIR_RECEIVER">קולט אוויר / קולט קיטור — תוקף 26 חודשים (סעיפים 115, 118)</option>
            <option value="FIRE_AND_HYGIENE">מערכות כיבוי אש / ניטור סביבתי — תוקף 12 חודשים</option>
          </select>
          <input required placeholder="מיקום מדויק במפעל" value={eqForm.location} onChange={(e) => setEqForm({ ...eqForm, location: e.target.value })} />
          <input required placeholder="שם הבודק המוסמך" value={eqForm.inspector_name} onChange={(e) => setEqForm({ ...eqForm, inspector_name: e.target.value })} />
          <input placeholder="מספר רישיון בודק מוסמך" value={eqForm.inspector_license} onChange={(e) => setEqForm({ ...eqForm, inspector_license: e.target.value })} />
          <label>תאריך ביצוע הבדיקה בפועל (תאריך הבדיקה הבאה יחושב אוטומטית):</label>
          <input required type="date" value={eqForm.last_inspection_date} onChange={(e) => setEqForm({ ...eqForm, last_inspection_date: e.target.value })} />
          <textarea placeholder="ממצאים והתניות בתסקיר הבדיקה" value={eqForm.findings} onChange={(e) => setEqForm({ ...eqForm, findings: e.target.value })} />
          <button type="submit">שמירת תסקיר וחישוב מועד הבדיקה הבאה</button>
        </form>

        <form className="panel form-box" onSubmit={submitPermit}>
          <h3>2. הנפקת היתר עבודה מיוחד / אישור קבלן חוץ</h3>
          <label>סוג היתר העבודה:</label>
          <select
            value={permitForm.permit_type}
            onChange={(e) => {
              setPermitForm({ ...permitForm, permit_type: e.target.value });
              setCheckedItems({});
            }}
          >
            {Object.keys(PERMIT_CHECKLISTS).map((typeKey) => (
              <option key={typeKey} value={typeKey}>{typeKey}</option>
            ))}
          </select>
          <input required placeholder="שם הקבלן / ראש הצוות המבצע" value={permitForm.contractor_or_team} onChange={(e) => setPermitForm({ ...permitForm, contractor_or_team: e.target.value })} />
          <input placeholder="ח.פ. חברה קבלנית / ת.ז. מבצע" value={permitForm.contractor_id_or_company} onChange={(e) => setPermitForm({ ...permitForm, contractor_id_or_company: e.target.value })} />
          <input required placeholder="אזור / מתקן עבודה מדויק" value={permitForm.location} onChange={(e) => setPermitForm({ ...permitForm, location: e.target.value })} />
          <label>תאריך תוקף ההיתר:</label>
          <input required type="date" value={permitForm.valid_date} onChange={(e) => setPermitForm({ ...permitForm, valid_date: e.target.value })} />
          <input required placeholder="שם ממונה הבטיחות / מנהל העבודה המאשר" value={permitForm.supervisor_name} onChange={(e) => setPermitForm({ ...permitForm, supervisor_name: e.target.value })} />

          <div className="law-box">
            <strong>בדיקות סף סטטוטוריות חובה לפני אישור ההיתר:</strong>
            {currentChecklist.map((itemText, idx) => (
              <label key={idx} className="checkbox-row" style={{ marginTop: "8px" }}>
                <input
                  type="checkbox"
                  checked={Boolean(checkedItems[idx])}
                  onChange={(e) => setCheckedItems({ ...checkedItems, [idx]: e.target.checked })}
                />
                {itemText}
              </label>
            ))}
          </div>

          <textarea placeholder="דגשים נוספים ואמצעי חירום מיוחדים" value={permitForm.safety_conditions} onChange={(e) => setPermitForm({ ...permitForm, safety_conditions: e.target.value })} />
          <button type="submit" disabled={!allChecklistVerified}>
            {allChecklistVerified ? "אישור והנפקת היתר עבודה חתום" : "סמן את כל בדיקות הסף כדי להנפיק היתר"}
          </button>
        </form>

        <form className="panel form-box" onSubmit={submitCommittee}>
          <h3>3. פרוטוקול ועדת בטיחות (חוק ארגון הפיקוח 1954)</h3>
          <label>תאריך כינוס הוועדה:</label>
          <input required type="date" value={commForm.meeting_date} onChange={(e) => setCommForm({ ...commForm, meeting_date: e.target.value })} />
          <label>מספר נציגי הנהלה/מעסיק שנכחו:</label>
          <input required type="number" min="1" value={commForm.employer_reps} onChange={(e) => setCommForm({ ...commForm, employer_reps: e.target.value })} />
          <label>מספר נציגי עובדים (נאמני בטיחות) שנכחו:</label>
          <input required type="number" min="1" value={commForm.worker_reps} onChange={(e) => setCommForm({ ...commForm, worker_reps: e.target.value })} />
          <textarea required placeholder="סקירת תאונות, מפגעים ונושאים שעלו בישיבה" value={commForm.topics} onChange={(e) => setCommForm({ ...commForm, topics: e.target.value })} />
          <textarea required placeholder="המלצות ממונה הבטיחות והחלטות לביצוע (תקנה 10(א)(14))" value={commForm.decisions} onChange={(e) => setCommForm({ ...commForm, decisions: e.target.value })} />
          <button type="submit">תיעוד פרוטוקול ועדת בטיחות</button>
        </form>
      </div>

      <div className="panel">
        <h3>פנקס בדיקות תקופתיות לציוד הרמה, לחץ וכיבוי אש</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>ציוד ומס׳ רישוי/סידורי</th>
              <th>סיווג חוקי</th>
              <th>מיקום</th>
              <th>בודק מוסמך</th>
              <th>בדיקה הבאה וסטטוס</th>
              <th className="no-print">פעולות</th>
            </tr>
          </thead>
          <tbody>
            {equipment.map((item) => (
              <tr key={item.id}>
                <td><strong>{item.equipment_name}</strong> ({item.serial_number})</td>
                <td>{item.category_label}</td>
                <td>{item.location}</td>
                <td>{item.inspector_name} {item.inspector_license ? `(${item.inspector_license})` : ""}</td>
                <td>
                  <span className={item.compliance_code === "EXPIRED" ? "tag-red" : item.compliance_code === "WARNING" ? "tag-yellow" : "tag-green"}>
                    {item.next_inspection_date} — {item.compliance_status}
                  </span>
                </td>
                <td className="no-print">
                  <button className="btn-small danger" onClick={async () => {
                    await fetch(`${apiBase}/equipment/${item.id}`, { method: "DELETE" });
                    loadAll();
                  }}>מחק</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h3>יומן היתרי עבודה מיוחדים וקבלני חוץ פעילים</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>סוג היתר</th>
              <th>קבלן / צוות</th>
              <th>מיקום</th>
              <th>תוקף</th>
              <th>מאשר ההיתר</th>
              <th>סטטוס</th>
              <th className="no-print">סגירה</th>
            </tr>
          </thead>
          <tbody>
            {permits.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.permit_type}</strong></td>
                <td>{p.contractor_or_team} {p.contractor_id_or_company ? `(${p.contractor_id_or_company})` : ""}</td>
                <td>{p.location}</td>
                <td>{p.valid_date}</td>
                <td>{p.supervisor_name}</td>
                <td>{p.status}</td>
                <td className="no-print">
                  {p.status === "פעיל" && (
                    <button className="btn-small" onClick={async () => {
                      await fetch(`${apiBase}/permits/${p.id}/close`, { method: "PATCH" });
                      loadAll();
                    }}>סיום וסגירת היתר</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h3>ארכיון פרוטוקולים והחלטות ועדת הבטיחות</h3>
        {protocols.length === 0 ? <p>טרם תועדו פרוטוקולים.</p> : protocols.map((pr) => (
          <div key={pr.id} className="law-box">
            <div className="law-header">
              <strong>תאריך ישיבה: {pr.meeting_date} | נציגי מעסיק: {pr.employer_reps} | נציגי עובדים: {pr.worker_reps}</strong>
              <span className={pr.is_parity_compliant ? "tag-green" : "tag-yellow"}>
                {pr.is_parity_compliant ? "הרכב פריטטי תקין" : "חוסר איזון פריטטי"} | {pr.action_status}
              </span>
            </div>
            <p><strong>נושאים שנדונו:</strong> {pr.topics}</p>
            <p><strong>החלטות והמלצות ממונה:</strong> {pr.decisions}</p>
            {pr.action_status !== "בוצע ואושר ע״י הממונה" && (
              <button className="btn-small no-print" onClick={async () => {
                await fetch(`${apiBase}/committee/${pr.id}/complete`, { method: "PATCH" });
                loadAll();
              }}>סמן החלטות כבוצעו</button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}