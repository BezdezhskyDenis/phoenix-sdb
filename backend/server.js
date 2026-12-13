// C:\Users\Production\Documents\Phoenix SDB\backend\server.js
const express = require("express");
const cors = require("cors");
const { createDbAdapter } = require("./dbAdapter");
const registerSafetyPlanAndAuthRoutes = require("./safetyPlanAndAuthRoutes");
const registerComplianceRoutes = require("./complianceRoutes");

const db = createDbAdapter();
const app = express();

app.use(cors({ origin: process.env.ALLOWED_ORIGIN || "*" }));
app.use(express.json({ limit: "250kb" }));

function isValidIsraeliId(id) {
  const clean = String(id || "").trim();
  if (!/^\d{5,9}$/.test(clean)) return false;
  const padded = clean.padStart(9, "0");
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let num = Number(padded[i]) * ((i % 2) + 1);
    if (num > 9) num -= 9;
    sum += num;
  }
  return sum % 10 === 0;
}

function computeTrainingStatus(lastDateStr) {
  const last = new Date(lastDateStr);
  if (Number.isNaN(last.getTime())) return { status: "לא תקין", daysLeft: -999 };
  const expiry = new Date(last);
  expiry.setFullYear(expiry.getFullYear() + 1);
  const diffDays = Math.ceil((expiry - new Date()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { status: "פג תוקף (חובת רענון מיידי)", daysLeft: diffDays };
  if (diffDays <= 30) return { status: "לקראת פקיעה (פחות מ-30 יום)", daysLeft: diffDays };
  return { status: "בתוקף", daysLeft: diffDays };
}

async function initAndStart() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      id_number TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      role TEXT NOT NULL,
      phone TEXT,
      start_date TEXT NOT NULL,
      last_training_date TEXT NOT NULL,
      certifications TEXT,
      ppe_issued TEXT,
      signed_risk_summary INTEGER DEFAULT 0,
      signed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS hazards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      location TEXT NOT NULL,
      severity TEXT NOT NULL,
      legal_clause TEXT,
      status TEXT DEFAULT 'פתוח',
      reported_date TEXT NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_name TEXT NOT NULL,
      incident_date TEXT NOT NULL,
      incident_type TEXT NOT NULL,
      location TEXT NOT NULL,
      days_lost INTEGER DEFAULT 0,
      requires_ministry_report INTEGER DEFAULT 0,
      description TEXT NOT NULL,
      corrective_action TEXT
    );
  `);

  const empCountRow = await db.prepare("SELECT COUNT(*) as count FROM employees").get();
  if (Number(empCountRow?.count || 0) === 0) {
    await db.prepare(`
      INSERT INTO employees (full_name, id_number, department, role, phone, start_date, last_training_date, certifications, ppe_issued, signed_risk_summary, signed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "דניאל כהן",
      "000000018",
      "ייצור ואחזקה",
      "חשמלאי מוסמך",
      "050-1234567",
      "2025-02-01",
      "2026-04-15",
      "חשמלאי מוסמך, עבודה בגובה",
      "קסדה, נעלי בטיחות S3, משקפי מגן",
      1,
      "2025-02-01"
    );
  }

  // Register auth + safety plan first so /api write protection runs on all endpoints
  await registerSafetyPlanAndAuthRoutes(app, db);
  await registerComplianceRoutes(app, db);

  app.get("/api/employees", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM employees ORDER BY id DESC").all();
      const enriched = rows.map((emp) => {
        const training = computeTrainingStatus(emp.last_training_date);
        return { ...emp, training_status: training.status, training_days_left: training.daysLeft };
      });
      res.json(enriched);
    } catch (err) {
      console.error("GET /api/employees error:", err);
      res.status(500).json({ error: "שגיאה בטעינת מצבת העובדים." });
    }
  });

  app.post("/api/employees", async (req, res) => {
    try {
      const {
        full_name, id_number, department, role, phone,
        start_date, last_training_date, certifications, ppe_issued, signed_risk_summary
      } = req.body;

      if (!full_name || !department || !role || !start_date || !last_training_date) {
        return res.status(400).json({ error: "יש למלא את כל שדות החובה." });
      }
      if (!isValidIsraeliId(id_number)) {
        return res.status(400).json({ error: "מספר תעודת הזהות אינו תקין (בדיקת ספרת ביקורת נכשלה)." });
      }

      const paddedId = String(id_number).trim().padStart(9, "0");
      const isSigned = signed_risk_summary ? 1 : 0;
      const signedAt = isSigned ? new Date().toISOString().slice(0, 10) : null;
      const result = await db.prepare(`
        INSERT INTO employees (full_name, id_number, department, role, phone, start_date, last_training_date, certifications, ppe_issued, signed_risk_summary, signed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        full_name.trim(), paddedId, department.trim(), role.trim(), (phone || "").trim(),
        start_date, last_training_date, (certifications || "").trim(), (ppe_issued || "").trim(),
        isSigned, signedAt
      );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(409).json({ error: "עובד עם תעודת זהות זו כבר קיים במערכת." });
      }
      console.error("POST /api/employees error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת עובד." });
    }
  });

  app.patch("/api/employees/:id/sign-onboarding", async (req, res) => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      await db.prepare(`
        UPDATE employees
        SET signed_risk_summary = 1, signed_at = ?, last_training_date = ?
        WHERE id = ?
      `).run(today, today, req.params.id);
      res.json({ signed: true, signed_at: today });
    } catch (err) {
      console.error("PATCH /api/employees/:id/sign-onboarding error:", err);
      res.status(500).json({ error: "שגיאה בתיעוד חתימת העובד." });
    }
  });

  app.delete("/api/employees/:id", async (req, res) => {
    try {
      await db.prepare("DELETE FROM employees WHERE id = ?").run(req.params.id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("DELETE /api/employees/:id error:", err);
      res.status(500).json({ error: "שגיאה במחיקת עובד." });
    }
  });

  app.get("/api/hazards", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM hazards ORDER BY id DESC").all();
      res.json(rows);
    } catch (err) {
      console.error("GET /api/hazards error:", err);
      res.status(500).json({ error: "שגיאה בטעינת מפגעי הבטיחות." });
    }
  });

  app.post("/api/hazards", async (req, res) => {
    try {
      const { title, location, severity, legal_clause, reported_date, notes } = req.body;
      if (!title || !location || !severity || !reported_date) {
        return res.status(400).json({ error: "חסרים שדות חובה בדיווח מפגע." });
      }
      const result = await db.prepare(`
        INSERT INTO hazards (title, location, severity, legal_clause, status, reported_date, notes)
        VALUES (?, ?, ?, ?, 'פתוח', ?, ?)
      `).run(title.trim(), location.trim(), severity, (legal_clause || "תקנה 10(א)(1) - נבו 98546").trim(), reported_date, (notes || "").trim());
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      console.error("POST /api/hazards error:", err);
      res.status(500).json({ error: "שגיאת שרת בתיעוד מפגע." });
    }
  });

  app.patch("/api/hazards/:id/close", async (req, res) => {
    try {
      await db.prepare("UPDATE hazards SET status = 'טופל ונסגר' WHERE id = ?").run(req.params.id);
      res.json({ updated: true });
    } catch (err) {
      console.error("PATCH /api/hazards/:id/close error:", err);
      res.status(500).json({ error: "שגיאה בסגירת מפגע." });
    }
  });

  app.get("/api/incidents", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM incidents ORDER BY id DESC").all();
      res.json(rows);
    } catch (err) {
      console.error("GET /api/incidents error:", err);
      res.status(500).json({ error: "שגיאה בטעינת תחקירי האירועים." });
    }
  });

  app.post("/api/incidents", async (req, res) => {
    try {
      const { employee_name, incident_date, incident_type, location, days_lost, description, corrective_action } = req.body;
      const lost = Number(days_lost || 0);
      const mandatoryReport = lost > 3 || String(incident_type).includes("חובת דיווח") ? 1 : 0;
      const result = await db.prepare(`
        INSERT INTO incidents (employee_name, incident_date, incident_type, location, days_lost, requires_ministry_report, description, corrective_action)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(employee_name.trim(), incident_date, incident_type, location.trim(), lost, mandatoryReport, description.trim(), (corrective_action || "").trim());
      res.status(201).json({ id: result.lastInsertRowid, requires_ministry_report: mandatoryReport });
    } catch (err) {
      console.error("POST /api/incidents error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת תחקיר." });
    }
  });

  app.get("/api/dashboard", async (req, res) => {
    try {
      const emps = await db.prepare("SELECT * FROM employees").all();
      const expiredTraining = emps.filter((e) => computeTrainingStatus(e.last_training_date).daysLeft <= 0).length;
      const unsignedOnboarding = emps.filter((e) => !e.signed_risk_summary).length;
      const openHazardsRow = await db.prepare("SELECT COUNT(*) as count FROM hazards WHERE status = 'פתוח'").get();
      const criticalStopWork = await db.prepare("SELECT * FROM hazards WHERE status = 'פתוח' AND severity LIKE '%קריטית%'").all();
      const ministryReportRow = await db.prepare("SELECT COUNT(*) as count FROM incidents WHERE requires_ministry_report = 1").get();

      res.json({
        totalEmployees: emps.length,
        expiredTraining,
        unsignedOnboarding,
        openHazards: Number(openHazardsRow?.count || 0),
        criticalStopWork,
        ministryReportIncidents: Number(ministryReportRow?.count || 0)
      });
    } catch (err) {
      console.error("GET /api/dashboard error:", err);
      res.status(500).json({ error: "שגיאה בטעינת נתוני לוח הבקרה." });
    }
  });

  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`Phoenix SDB Backend running at http://localhost:${PORT} (Remote DB: ${db.isRemote ? "Turso" : "Local SQLite"})`);
  });
}

initAndStart().catch((err) => {
  console.error("Failed to initialize Phoenix SDB backend:", err);
  process.exit(1);
});