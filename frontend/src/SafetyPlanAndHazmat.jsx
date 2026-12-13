// C:\Users\Production\Documents\Phoenix SDB\frontend\src\SafetyPlanAndHazmat.jsx
import { useEffect, useState } from "react";

export default function SafetyPlanAndHazmat({ apiBase }) {
  const [plan, setPlan] = useState(null);
  const [risks, setRisks] = useState([]);
  const [hazmats, setHazmats] = useState([]);
  const [notice, setNotice] = useState({ text: "", isErr: false });

  const currentYear = new Date().getFullYear();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [planForm, setPlanForm] = useState({
    plan_year: currentYear,
    employer_name: "",
    ceo_name: "",
    policy_statement: "",
    emergency_drill_date: todayStr,
    occupational_health_clinic: ""
  });

  const [riskForm, setRiskForm] = useState({
    process_or_station: "",
    hazard_description: "",
    probability: 3,
    severity: 3,
    control_hierarchy: "3. בקרה הנדסית (גידור, מיגון, אוורור, נעילת LOTO)",
    preventive_measures: "",
    responsible_person: ""
  });

  const [hazmatForm, setHazmatForm] = useState({
    chemical_name: "",
    un_or_cas_number: "",
    hazard_class: "נוזל דליק",
    storage_location: "",
    max_quantity: "",
    has_hebrew_sds: true,
    has_secondary_containment: true,
    poisons_permit_expiry: todayStr
  });

  const loadPhase3 = async () => {
    try {
      const [pl, rk, hz] = await Promise.all([
        fetch(`${apiBase}/safety-plan`).then((r) => r.json()),
        fetch(`${apiBase}/risk-matrix`).then((r) => r.json()),
        fetch(`${apiBase}/hazmat`).then((r) => r.json())
      ]);
      if (pl) {
        setPlan(pl);
        setPlanForm({
          plan_year: pl.plan_year,
          employer_name: pl.employer_name,
          ceo_name: pl.ceo_name,
          policy_statement: pl.policy_statement,
          emergency_drill_date: pl.emergency_drill_date,
          occupational_health_clinic: pl.occupational_health_clinic || ""
        });
      }
      setRisks(rk);
      setHazmats(hz);
    } catch {
      setNotice({ text: "שגיאה בטעינת תכנית הבטיחות ומרשם החומ״ס.", isErr: true });
    }
  };

  useEffect(() => {
    loadPhase3();
  }, []);

  const savePlan = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/safety-plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(planForm)
    });
    const data = await res.json();
    if (!res.ok) return setNotice({ text: data.error || "שגיאה בשמירה", isErr: true });
    setNotice({ text: "התכנית השנתית לניהול הבטיחות והצהרת המדיניות עודכנו בהצלחה!", isErr: false });
    loadPhase3();
  };

  const addRisk = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/risk-matrix`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(riskForm)
    });
    const data = await res.json();
    if (!res.ok) return setNotice({ text: data.error || "שגיאה בשמירת הערכת סיכון", isErr: true });
    setNotice({ text: `הסיכון תועד במטריצה — ציון סיכון: ${data.risk_score} (${data.risk_grade})`, isErr: false });
    setRiskForm({
      process_or_station: "", hazard_description: "", probability: 3, severity: 3,
      control_hierarchy: "3. בקרה הנדסית (גידור, מיגון, אוורור, נעילת LOTO)",
      preventive_measures: "", responsible_person: ""
    });
    loadPhase3();
  };

  const addHazmat = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/hazmat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(hazmatForm)
    });
    const data = await res.json();
    if (!res.ok) return setNotice({ text: data.error || "שגיאה ברישום חומ״ס", isErr: true });
    setNotice({ text: "החומר המסוכן נרשם במרשם החומ״ס והרעלים.", isErr: false });
    setHazmatForm({
      chemical_name: "", un_or_cas_number: "", hazard_class: "נוזל דליק",
      storage_location: "", max_quantity: "", has_hebrew_sds: true,
      has_secondary_containment: true, poisons_permit_expiry: todayStr
    });
    loadPhase3();
  };

  const liveScore = Number(riskForm.probability) * Number(riskForm.severity);

  return (
    <section>
      <h2>תכנית שנתית לניהול הבטיחות (תקנות 2013), מטריצת סיכונים 5×5 ומרשם חומ"ס (SDS)</h2>

      {notice.text && (
        <div className={`alert-banner ${notice.isErr ? "error" : "success"}`}>
          {notice.text}
        </div>
      )}

      {plan && (
        <div className="panel">
          <div className="law-header">
            <h3>הצהרת מדיניות הבטיחות השנתית לשנת {plan.plan_year} — {plan.employer_name}</h3>
            <span className="badge">עודכן: {plan.updated_at} | חתום ע"י: {plan.ceo_name}</span>
          </div>
          <p>"{plan.policy_statement}"</p>
          <p>
            <strong>מועד תרגיל חירום ופינוי שנתי מתוכנן:</strong> {plan.emergency_drill_date} |{" "}
            <strong>מרפאה תעסוקתית לבדיקות פיקוחיות:</strong> {plan.occupational_health_clinic || "טרם הוגדר"}
          </p>
        </div>
      )}

      <div className="forms-grid no-print">
        <form className="panel form-box" onSubmit={savePlan}>
          <h3>1. עדכון תכנית שנתית לניהול הבטיחות (תקנות 2013)</h3>
          <label>שנת תכנית העבודה:</label>
          <input required type="number" value={planForm.plan_year} onChange={(e) => setPlanForm({ ...planForm, plan_year: e.target.value })} />
          <input required placeholder="שם המפעל / החזקה" value={planForm.employer_name} onChange={(e) => setPlanForm({ ...planForm, employer_name: e.target.value })} />
          <input required placeholder="שם המנכ״ל / מחזיק מקום העבודה החותם" value={planForm.ceo_name} onChange={(e) => setPlanForm({ ...planForm, ceo_name: e.target.value })} />
          <textarea required placeholder="נוסח הצהרת מדיניות הבטיחות והגיהות" value={planForm.policy_statement} onChange={(e) => setPlanForm({ ...planForm, policy_statement: e.target.value })} />
          <label>תאריך תרגיל חירום שנתי:</label>
          <input required type="date" value={planForm.emergency_drill_date} onChange={(e) => setPlanForm({ ...planForm, emergency_drill_date: e.target.value })} />
          <input placeholder="מרפאה תעסוקתית מלווה (ניטור ביולוגי/רפואי)" value={planForm.occupational_health_clinic} onChange={(e) => setPlanForm({ ...planForm, occupational_health_clinic: e.target.value })} />
          <button type="submit">שמירת הצהרת מדיניות ותכנית שנתית</button>
        </form>

        <form className="panel form-box" onSubmit={addRisk}>
          <h3>2. ניהול סיכונים — מטריצת 5×5 (הסתברות × חומרה)</h3>
          <input required placeholder="תהליך / עמדת עבודה" value={riskForm.process_or_station} onChange={(e) => setRiskForm({ ...riskForm, process_or_station: e.target.value })} />
          <input required placeholder="תיאור גורם הסיכון" value={riskForm.hazard_description} onChange={(e) => setRiskForm({ ...riskForm, hazard_description: e.target.value })} />
          <label>הסתברות להתממשות (1 = נדיר מאוד, 5 = ודאי/תכוף):</label>
          <input required type="number" min="1" max="5" value={riskForm.probability} onChange={(e) => setRiskForm({ ...riskForm, probability: e.target.value })} />
          <label>חומרת פגיעה פוטנציאלית (1 = קלה, 5 = מוות/נכות קשה):</label>
          <input required type="number" min="1" max="5" value={riskForm.severity} onChange={(e) => setRiskForm({ ...riskForm, severity: e.target.value })} />
          <div className="law-box">
            <strong>ציון סיכון משוקלל בזמן אמת: {liveScore} מתוך 25</strong>
          </div>
          <label>מדרג הבקרה שנבחר:</label>
          <select value={riskForm.control_hierarchy} onChange={(e) => setRiskForm({ ...riskForm, control_hierarchy: e.target.value })}>
            <option value="1. סילוק מוחלט של גורם הסיכון">1. סילוק מוחלט של גורם הסיכון</option>
            <option value="2. החלפה בחומר/תהליך בטוח יותר">2. החלפה בחומר/תהליך בטוח יותר</option>
            <option value="3. בקרה הנדסית (גידור, מיגון, אוורור, נעילת LOTO)">3. בקרה הנדסית (גידור, מיגון, אוורור, LOTO)</option>
            <option value="4. בקרה ניהולית (שילוט, הדרכה, נהלים)">4. בקרה ניהולית (שילוט, הדרכה, נהלים)</option>
            <option value="5. ציוד מגן אישי (צמ״א)">5. ציוד מגן אישי (צמ״א)</option>
          </select>
          <textarea required placeholder="פירוט אמצעי הבקרה למזעור הסיכון" value={riskForm.preventive_measures} onChange={(e) => setRiskForm({ ...riskForm, preventive_measures: e.target.value })} />
          <input required placeholder="אחראי לביצוע ובקרה" value={riskForm.responsible_person} onChange={(e) => setRiskForm({ ...riskForm, responsible_person: e.target.value })} />
          <button type="submit">הוספה לסקר הסיכונים המפעלי</button>
        </form>

        <form className="panel form-box" onSubmit={addHazmat}>
          <h3>3. מרשם חומרים מסוכנים וגיליונות בטיחות (SDS)</h3>
          <input required placeholder="שם החומר הכימי" value={hazmatForm.chemical_name} onChange={(e) => setHazmatForm({ ...hazmatForm, chemical_name: e.target.value })} />
          <input required placeholder="מספר או״ם (UN) או CAS" value={hazmatForm.un_or_cas_number} onChange={(e) => setHazmatForm({ ...hazmatForm, un_or_cas_number: e.target.value })} />
          <select value={hazmatForm.hazard_class} onChange={(e) => setHazmatForm({ ...hazmatForm, hazard_class: e.target.value })}>
            <option value="נוזל דליק">נוזל דליק</option>
            <option value="חומר מאכל (חומצה/בסיס)">חומר מאכל (חומצה/בסיס)</option>
            <option value="חומר רעיל">חומר רעיל</option>
            <option value="גז דחוס / מחמצן">גז דחוס / מחמצן</option>
            <option value="מסוכן לסביבה / לבריאות">מסוכן לסביבה / לבריאות</option>
          </select>
          <input required placeholder="אזור אחסון במפעל" value={hazmatForm.storage_location} onChange={(e) => setHazmatForm({ ...hazmatForm, storage_location: e.target.value })} />
          <input required placeholder="כמות מרבית מאוחסנת (ליטר / ק״ג)" value={hazmatForm.max_quantity} onChange={(e) => setHazmatForm({ ...hazmatForm, max_quantity: e.target.value })} />
          <label>תוקף היתר רעלים (המשרד להגנת הסביבה):</label>
          <input required type="date" value={hazmatForm.poisons_permit_expiry} onChange={(e) => setHazmatForm({ ...hazmatForm, poisons_permit_expiry: e.target.value })} />
          <label className="checkbox-row">
            <input type="checkbox" checked={hazmatForm.has_hebrew_sds} onChange={(e) => setHazmatForm({ ...hazmatForm, has_hebrew_sds: e.target.checked })} />
            גיליון בטיחות (SDS) בעברית מוצב בעמדה
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={hazmatForm.has_secondary_containment} onChange={(e) => setHazmatForm({ ...hazmatForm, has_secondary_containment: e.target.checked })} />
            מאוחסן על גבי מאצרה תקנית (110% נפח) ובהפרדה
          </label>
          <button type="submit">רישום חומר במרשם החומ"ס</button>
        </form>
      </div>

      <div className="panel">
        <h3>טבלת סקר סיכונים מפעלי (ממוין מהסיכון הקריטי לנמוך)</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>עמדה / תהליך</th>
              <th>גורם סיכון</th>
              <th>ה×ח</th>
              <th>דרגת סיכון</th>
              <th>מדרג בקרה ופעולה מונעת</th>
              <th>אחראי</th>
              <th className="no-print">פעולה</th>
            </tr>
          </thead>
          <tbody>
            {risks.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.process_or_station}</strong></td>
                <td>{r.hazard_description}</td>
                <td>{r.probability}×{r.severity} = <strong>{r.risk_score}</strong></td>
                <td>
                  <span className={r.risk_score >= 16 ? "tag-red" : r.risk_score >= 10 ? "tag-yellow" : "tag-green"}>
                    {r.risk_grade}
                  </span>
                </td>
                <td>{r.control_hierarchy}: {r.preventive_measures}</td>
                <td>{r.responsible_person}</td>
                <td className="no-print">
                  <button className="btn-small danger" onClick={async () => {
                    await fetch(`${apiBase}/risk-matrix/${r.id}`, { method: "DELETE" });
                    loadPhase3();
                  }}>מחק</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h3>מרשם חומרים מסוכנים, גיליונות SDS והיתר רעלים (חוק החומרים המסוכנים 1993)</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>שם החומר (UN/CAS)</th>
              <th>סיווג סיכון</th>
              <th>מיקום וכמות</th>
              <th>SDS בעברית</th>
              <th>מאצרה 110%</th>
              <th>תוקף היתר רעלים</th>
              <th className="no-print">פעולה</th>
            </tr>
          </thead>
          <tbody>
            {hazmats.map((hz) => (
              <tr key={hz.id}>
                <td><strong>{hz.chemical_name}</strong> ({hz.un_or_cas_number})</td>
                <td>{hz.hazard_class}</td>
                <td>{hz.storage_location} ({hz.max_quantity})</td>
                <td><span className={hz.has_hebrew_sds ? "tag-green" : "tag-red"}>{hz.has_hebrew_sds ? "קיים בעברית" : "חסר SDS!"}</span></td>
                <td><span className={hz.has_secondary_containment ? "tag-green" : "tag-red"}>{hz.has_secondary_containment ? "תקין" : "חסרה מאצרה!"}</span></td>
                <td>
                  <span className={hz.permit_days_left < 0 ? "tag-red" : hz.permit_days_left <= 30 ? "tag-yellow" : "tag-green"}>
                    {hz.poisons_permit_expiry} ({hz.permit_days_left < 0 ? "פג תוקף!" : `עוד ${hz.permit_days_left} ימים`})
                  </span>
                </td>
                <td className="no-print">
                  <button className="btn-small danger" onClick={async () => {
                    await fetch(`${apiBase}/hazmat/${hz.id}`, { method: "DELETE" });
                    loadPhase3();
                  }}>מחק</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}