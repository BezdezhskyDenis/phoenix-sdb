// C:\Users\Production\Documents\Phoenix SDB\backend\complianceRoutes.js

const STATUTORY_INTERVAL_MONTHS = {
  LIFTING_ACCESSORY: { label: "אביזר הרמה - סעיף 71 לפקודה (כל 6 חודשים)", months: 6 },
  ELEVATOR: { label: "מעלית נוסעים/משא - סעיף 59 לפקודה (כל 6 חודשים)", months: 6 },
  LIFTING_MACHINE: { label: "מכונת הרמה / מלגזה / עגורן - סעיף 81 לפקודה (כל 14 חודשים)", months: 14 },
  STEAM_BOILER: { label: "דוד קיטור - סעיף 110 לפקודה (כל 14 חודשים)", months: 14 },
  AIR_RECEIVER: { label: "קולט אוויר / קולט קיטור - סעיפים 115, 118 לפקודה (כל 26 חודשים)", months: 26 },
  FIRE_AND_HYGIENE: { label: "מערכות כיבוי אש / ניטור סביבתי - ISMB (כל 12 חודשים)", months: 12 }
};

function calculateNextInspectionDate(lastDateStr, categoryCode) {
  const rule = STATUTORY_INTERVAL_MONTHS[categoryCode] || STATUTORY_INTERVAL_MONTHS.FIRE_AND_HYGIENE;
  const base = new Date(lastDateStr);
  if (Number.isNaN(base.getTime())) return null;
  const next = new Date(base);
  next.setMonth(next.getMonth() + rule.months);
  return next.toISOString().slice(0, 10);
}

function getInspectionCompliance(nextDateStr) {
  const next = new Date(nextDateStr);
  const diffDays = Math.ceil((next - new Date()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { status: "אסור בשימוש — פג תוקף תסקיר!", daysLeft: diffDays, code: "EXPIRED" };
  if (diffDays <= 30) return { status: "נדרש זימון בודק מוסמך (פחות מ-30 יום)", daysLeft: diffDays, code: "WARNING" };
  return { status: "תסקיר בתוקף", daysLeft: diffDays, code: "VALID" };
}

module.exports = async function registerComplianceRoutes(app, db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS equipment_inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_name TEXT NOT NULL,
      serial_number TEXT NOT NULL UNIQUE,
      category_code TEXT NOT NULL,
      category_label TEXT NOT NULL,
      location TEXT NOT NULL,
      inspector_name TEXT NOT NULL,
      inspector_license TEXT,
      last_inspection_date TEXT NOT NULL,
      next_inspection_date TEXT NOT NULL,
      findings TEXT
    );

    CREATE TABLE IF NOT EXISTS work_permits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      permit_type TEXT NOT NULL,
      contractor_or_team TEXT NOT NULL,
      contractor_id_or_company TEXT,
      location TEXT NOT NULL,
      valid_date TEXT NOT NULL,
      supervisor_name TEXT NOT NULL,
      checklist_verified INTEGER DEFAULT 0,
      checklist_summary TEXT,
      status TEXT DEFAULT 'פעיל',
      safety_conditions TEXT
    );

    CREATE TABLE IF NOT EXISTS committee_protocols (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_date TEXT NOT NULL,
      employer_reps INTEGER NOT NULL,
      worker_reps INTEGER NOT NULL,
      is_parity_compliant INTEGER NOT NULL,
      topics TEXT NOT NULL,
      decisions TEXT NOT NULL,
      action_status TEXT DEFAULT 'במעקב ביצוע'
    );
  `);

  const eqRow = await db.prepare("SELECT COUNT(*) as count FROM equipment_inspections").get();
  if (Number(eqRow?.count || 0) === 0) {
    await db.prepare(`
      INSERT INTO equipment_inspections
      (equipment_name, serial_number, category_code, category_label, location, inspector_name, inspector_license, last_inspection_date, next_inspection_date, findings)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "מלגזה חשמלית טויוטה 2.5 טון",
      "FL-2049",
      "LIFTING_MACHINE",
      STATUTORY_INTERVAL_MONTHS.LIFTING_MACHINE.label,
      "מחסן לוגיסטי ראשי",
      "אינג׳ יוסי לוי",
      "בודק מוסמך מס׳ 1184",
      "2026-02-10",
      "2027-04-10",
      "תקין להפעלה ללא הערות"
    );
  }

  // Equipment Inspections Endpoints
  app.get("/api/equipment", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM equipment_inspections ORDER BY next_inspection_date ASC").all();
      const enriched = rows.map((r) => {
        const comp = getInspectionCompliance(r.next_inspection_date);
        return { ...r, compliance_status: comp.status, days_left: comp.daysLeft, compliance_code: comp.code };
      });
      res.json(enriched);
    } catch (err) {
      console.error("GET /api/equipment error:", err);
      res.status(500).json({ error: "שגיאה בטעינת פנקס הציוד." });
    }
  });

  app.post("/api/equipment", async (req, res) => {
    try {
      const {
        equipment_name, serial_number, category_code, location,
        inspector_name, inspector_license, last_inspection_date, findings
      } = req.body;

      if (!equipment_name || !serial_number || !category_code || !location || !inspector_name || !last_inspection_date) {
        return res.status(400).json({ error: "יש למלא את כל שדות החובה של תסקיר הבדיקה." });
      }

      const rule = STATUTORY_INTERVAL_MONTHS[category_code];
      if (!rule) {
        return res.status(400).json({ error: "קטגוריית ציוד לא חוקית." });
      }

      const nextDate = calculateNextInspectionDate(last_inspection_date, category_code);
      if (!nextDate) {
        return res.status(400).json({ error: "תאריך בדיקה אחרונה אינו תקין." });
      }

      const result = await db.prepare(`
        INSERT INTO equipment_inspections
        (equipment_name, serial_number, category_code, category_label, location, inspector_name, inspector_license, last_inspection_date, next_inspection_date, findings)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        equipment_name.trim(),
        serial_number.trim(),
        category_code,
        rule.label,
        location.trim(),
        inspector_name.trim(),
        (inspector_license || "").trim(),
        last_inspection_date,
        nextDate,
        (findings || "").trim()
      );
      res.status(201).json({ id: result.lastInsertRowid, next_inspection_date: nextDate });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(409).json({ error: "ציוד עם מספר סידורי/רישוי זה כבר רשום בפנקס." });
      }
      console.error("POST /api/equipment error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת תסקיר ציוד." });
    }
  });

  app.delete("/api/equipment/:id", async (req, res) => {
    try {
      await db.prepare("DELETE FROM equipment_inspections WHERE id = ?").run(req.params.id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("DELETE /api/equipment/:id error:", err);
      res.status(500).json({ error: "שגיאה במחיקת תסקיר ציוד." });
    }
  });

  // Work Permits & External Contractors Endpoints
  app.get("/api/permits", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM work_permits ORDER BY id DESC").all();
      res.json(rows);
    } catch (err) {
      console.error("GET /api/permits error:", err);
      res.status(500).json({ error: "שגיאה בטעינת יומן ההיתרים." });
    }
  });

  app.post("/api/permits", async (req, res) => {
    try {
      const {
        permit_type, contractor_or_team, contractor_id_or_company,
        location, valid_date, supervisor_name, checklist_verified, checklist_summary, safety_conditions
      } = req.body;

      if (!permit_type || !contractor_or_team || !location || !valid_date || !supervisor_name) {
        return res.status(400).json({ error: "יש למלא את כל שדות החובה בהיתר העבודה." });
      }
      if (!checklist_verified) {
        return res.status(400).json({ error: "חובה לאמת ולסמן את כל תנאי הסף הסטטוטוריים לפני הנפקת היתר עבודה!" });
      }

      const result = await db.prepare(`
        INSERT INTO work_permits
        (permit_type, contractor_or_team, contractor_id_or_company, location, valid_date, supervisor_name, checklist_verified, checklist_summary, status, safety_conditions)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'פעיל', ?)
      `).run(
        permit_type,
        contractor_or_team.trim(),
        (contractor_id_or_company || "").trim(),
        location.trim(),
        valid_date,
        supervisor_name.trim(),
        (checklist_summary || "").trim(),
        (safety_conditions || "").trim()
      );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      console.error("POST /api/permits error:", err);
      res.status(500).json({ error: "שגיאת שרת בהנפקת היתר עבודה." });
    }
  });

  app.patch("/api/permits/:id/close", async (req, res) => {
    try {
      await db.prepare("UPDATE work_permits SET status = 'סגור והסתיים בשלום' WHERE id = ?").run(req.params.id);
      res.json({ closed: true });
    } catch (err) {
      console.error("PATCH /api/permits/:id/close error:", err);
      res.status(500).json({ error: "שגיאה בסגירת היתר עבודה." });
    }
  });

  // Safety Committee Protocols Endpoints
  app.get("/api/committee", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM committee_protocols ORDER BY meeting_date DESC").all();
      res.json(rows);
    } catch (err) {
      console.error("GET /api/committee error:", err);
      res.status(500).json({ error: "שגיאה בטעינת פרוטוקולי ועדת הבטיחות." });
    }
  });

  app.post("/api/committee", async (req, res) => {
    try {
      const { meeting_date, employer_reps, worker_reps, topics, decisions } = req.body;
      const empCount = Number(employer_reps);
      const wrkCount = Number(worker_reps);
      if (!meeting_date || !topics || !decisions || empCount < 1 || wrkCount < 1) {
        return res.status(400).json({ error: "יש למלא תאריך, נציגים, נושאים והחלטות ועדת הבטיחות." });
      }
      const parity = empCount === wrkCount ? 1 : 0;
      const result = await db.prepare(`
        INSERT INTO committee_protocols
        (meeting_date, employer_reps, worker_reps, is_parity_compliant, topics, decisions, action_status)
        VALUES (?, ?, ?, ?, ?, ?, 'במעקב ביצוע')
      `).run(meeting_date, empCount, wrkCount, parity, topics.trim(), decisions.trim());
      res.status(201).json({ id: result.lastInsertRowid, is_parity_compliant: parity });
    } catch (err) {
      console.error("POST /api/committee error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת פרוטוקול." });
    }
  });

  app.patch("/api/committee/:id/complete", async (req, res) => {
    try {
      await db.prepare("UPDATE committee_protocols SET action_status = 'בוצע ואושר ע״י הממונה' WHERE id = ?").run(req.params.id);
      res.json({ completed: true });
    } catch (err) {
      console.error("PATCH /api/committee/:id/complete error:", err);
      res.status(500).json({ error: "שגיאה בעדכון סטטוס פרוטוקול." });
    }
  });
};