// VERSION 2 (Suggested Upgrade): C:\Users\Production\Documents\Phoenix SDB\backend\server.js
const express = require("express");
const cors = require("cors");
const path = require("path");
const sqlite = require("node:sqlite");

const Database = sqlite.Database || sqlite.DatabaseSync;
const dbPath = process.env.SQLITE_PATH || path.join(__dirname, "phoenix_sdb.db");
const db = new Database(dbPath);

const app = express();
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || "*" }));
app.use(express.json({ limit: "250kb" }));

// Israeli 9-digit ID validation (Luhn Mod-10)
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

// Compute statutory 365-day annual safety training compliance (1999 Regulations)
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

db.exec(`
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

// Seed valid sample record if DB is empty
const count = db.prepare("SELECT COUNT(*) as count FROM employees").get().count;
if (count === 0) {
  db.prepare(`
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

app.get("/api/employees", (req, res) => {
  const rows = db.prepare("SELECT * FROM employees ORDER BY id DESC").all();
  const enriched = rows.map((emp) => {
    const training = computeTrainingStatus(emp.last_training_date);
    return { ...emp, training_status: training.status, training_days_left: training.daysLeft };
  });
  res.json(enriched);
});

app.post("/api/employees", (req, res) => {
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

  try {
    const paddedId = String(id_number).trim().padStart(9, "0");
    const isSigned = signed_risk_summary ? 1 : 0;
    const signedAt = isSigned ? new Date().toISOString().slice(0, 10) : null;
    const result = db.prepare(`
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
    res.status(500).json({ error: "שגיאת שרת בשמירת עובד." });
  }
});

// Digital signature endpoint for New Employee Onboarding Guide
app.patch("/api/employees/:id/sign-onboarding", (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(`
    UPDATE employees
    SET signed_risk_summary = 1, signed_at = ?, last_training_date = ?
    WHERE id = ?
  `).run(today, today, req.params.id);
  res.json({ signed: true, signed_at: today });
});

app.delete("/api/employees/:id", (req, res) => {
  db.prepare("DELETE FROM employees WHERE id = ?").run(req.params.id);
  res.json({ deleted: true });
});

app.get("/api/hazards", (req, res) => {
  res.json(db.prepare("SELECT * FROM hazards ORDER BY id DESC").all());
});

app.post("/api/hazards", (req, res) => {
  const { title, location, severity, legal_clause, reported_date, notes } = req.body;
  if (!title || !location || !severity || !reported_date) {
    return res.status(400).json({ error: "חסרים שדות חובה בדיווח מפגע." });
  }
  const result = db.prepare(`
    INSERT INTO hazards (title, location, severity, legal_clause, status, reported_date, notes)
    VALUES (?, ?, ?, ?, 'פתוח', ?, ?)
  `).run(title.trim(), location.trim(), severity, (legal_clause || "תקנה 10(א)(1) - נבו 98546").trim(), reported_date, (notes || "").trim());
  res.status(201).json({ id: result.lastInsertRowid });
});

app.patch("/api/hazards/:id/close", (req, res) => {
  db.prepare("UPDATE hazards SET status = 'טופל ונסגר' WHERE id = ?").run(req.params.id);
  res.json({ updated: true });
});

app.get("/api/incidents", (req, res) => {
  res.json(db.prepare("SELECT * FROM incidents ORDER BY id DESC").all());
});

app.post("/api/incidents", (req, res) => {
  const { employee_name, incident_date, incident_type, location, days_lost, description, corrective_action } = req.body;
  const lost = Number(days_lost || 0);
  // Per Accidents Ordinance 1945: >3 days incapacity requires official report to Regional Labor Inspector
  const mandatoryReport = lost > 3 || String(incident_type).includes("חובת דיווח") ? 1 : 0;
  const result = db.prepare(`
    INSERT INTO incidents (employee_name, incident_date, incident_type, location, days_lost, requires_ministry_report, description, corrective_action)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(employee_name.trim(), incident_date, incident_type, location.trim(), lost, mandatoryReport, description.trim(), (corrective_action || "").trim());
  res.status(201).json({ id: result.lastInsertRowid, requires_ministry_report: mandatoryReport });
});

app.get("/api/dashboard", (req, res) => {
  const emps = db.prepare("SELECT * FROM employees").all();
  const expiredTraining = emps.filter((e) => computeTrainingStatus(e.last_training_date).daysLeft <= 0).length;
  const unsignedOnboarding = emps.filter((e) => !e.signed_risk_summary).length;
  const openHazards = db.prepare("SELECT COUNT(*) as count FROM hazards WHERE status = 'פתוח'").get().count;
  const criticalStopWork = db.prepare("SELECT * FROM hazards WHERE status = 'פתוח' AND severity LIKE '%קריטית%'").all();
  const ministryReportIncidents = db.prepare("SELECT COUNT(*) as count FROM incidents WHERE requires_ministry_report = 1").get().count;

  res.json({
    totalEmployees: emps.length,
    expiredTraining,
    unsignedOnboarding,
    openHazards,
    criticalStopWork,
    ministryReportIncidents
  });
});

const registerSafetyPlanAndAuthRoutes = require("./safetyPlanAndAuthRoutes");
const registerComplianceRoutes = require("./complianceRoutes");

registerSafetyPlanAndAuthRoutes(app, db);
registerComplianceRoutes(app, db);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Phoenix SDB Backend (Version 2 Enhanced) running at http://localhost:${PORT}`);
});