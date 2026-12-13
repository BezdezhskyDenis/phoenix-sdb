// C:\Users\Production\Documents\Phoenix SDB\backend\safetyPlanAndAuthRoutes.js
const crypto = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");
const express = require("express");

const TOKEN_SECRET = process.env.AUTH_SECRET || "phoenix-sdb-local-secret-change-in-prod-2026";

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function signToken(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(data).digest("base64url");
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function computeRiskLevel(prob, sev) {
  const score = Number(prob) * Number(sev);
  if (score >= 16) return { score, grade: "קריטי (16-25) — עצירת עבודה מיידית" };
  if (score >= 10) return { score, grade: "גבוה (10-15) — נדרשת בקרה הנדסית מיידית" };
  if (score >= 5) return { score, grade: "בינוני (5-9) — נדרשת הפחתת סיכון ותכנית בקרה" };
  return { score, grade: "נמוך (1-4) — מעקב שוטף" };
}

module.exports = async function registerSafetyPlanAndAuthRoutes(app, db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS safety_officers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role_title TEXT DEFAULT 'ממונה בטיחות',
      email TEXT DEFAULT '',
      competency_cert_no TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS annual_safety_plan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_year INTEGER NOT NULL,
      employer_name TEXT NOT NULL,
      ceo_name TEXT NOT NULL,
      policy_statement TEXT NOT NULL,
      emergency_drill_date TEXT NOT NULL,
      occupational_health_clinic TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS risk_matrix (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      process_or_station TEXT NOT NULL,
      hazard_description TEXT NOT NULL,
      probability INTEGER NOT NULL,
      severity INTEGER NOT NULL,
      risk_score INTEGER NOT NULL,
      risk_grade TEXT NOT NULL,
      control_hierarchy TEXT NOT NULL,
      preventive_measures TEXT NOT NULL,
      responsible_person TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hazmat_register (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chemical_name TEXT NOT NULL,
      un_or_cas_number TEXT NOT NULL,
      hazard_class TEXT NOT NULL,
      storage_location TEXT NOT NULL,
      max_quantity TEXT NOT NULL,
      has_hebrew_sds INTEGER DEFAULT 0,
      has_secondary_containment INTEGER DEFAULT 0,
      poisons_permit_expiry TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      theme TEXT NOT NULL,
      source_file_type TEXT DEFAULT 'מסמך לימוד',
      legal_reference TEXT DEFAULT '',
      summary TEXT NOT NULL,
      key_points TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe column check if safety_officers existed from an earlier version
  try {
    await db.exec(`ALTER TABLE safety_officers ADD COLUMN role_title TEXT DEFAULT 'ממונה בטיחות'`);
  } catch (_) {}
  try {
    await db.exec(`ALTER TABLE safety_officers ADD COLUMN email TEXT DEFAULT ''`);
  } catch (_) {}

  // Seed default Safety Officer login if empty (admin / Phoenix2026!)
  const officerRow = await db.prepare("SELECT COUNT(*) as count FROM safety_officers").get();
  if (Number(officerRow?.count || 0) === 0) {
    const defaultPass = process.env.ADMIN_INITIAL_PASSWORD || "Phoenix2026!";
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = hashPassword(defaultPass, salt);
    await db.prepare(`
      INSERT INTO safety_officers (username, full_name, role_title, email, competency_cert_no, password_salt, password_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run("admin", "ממונה בטיחות ראשי", "ממונה בטיחות מוסמך", "", "אישור כשירות מס׳ 50921", salt, hash);
  }

  // Seed initial Annual Plan if empty
  const planRow = await db.prepare("SELECT COUNT(*) as count FROM annual_safety_plan").get();
  if (Number(planRow?.count || 0) === 0) {
    await db.prepare(`
      INSERT INTO annual_safety_plan
      (plan_year, employer_name, ceo_name, policy_statement, emergency_drill_date, occupational_health_clinic, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      new Date().getFullYear(),
      "Phoenix Industrial Ltd",
      "מנכ״ל החברה",
      "הנהלת הארגון מחויבת לשמירה על חיי אדם, שלמותם ובריאותם של כלל העובדים, הקבלנים והמבקרים, ומקצה את כל המשאבים הנדרשים לעמידה מלאה בפקודת הבטיחות בעבודה ובתקנותיה.",
      "2026-12-28",
      "מרפאה תעסוקתית אזורית",
      new Date().toISOString().slice(0, 10)
    );
  }

  // Seed starter study material placeholder ready for your PDF/Word materials
  const studyRow = await db.prepare("SELECT COUNT(*) as count FROM study_materials").get();
  if (Number(studyRow?.count || 0) === 0) {
    await db.prepare(`
      INSERT INTO study_materials
      (title, category, theme, source_file_type, legal_reference, summary, key_points, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "תשתית חומרי לימוד קורס ממוני בטיחות — הכנה לקליטת PDF ו-Word",
      "חומרי לימוד והכשרה",
      "תפקידי ממונה בטיחות וחקיקה",
      "הכנה לקבצי PDF/DOCX",
      "נבו 74793 | נבו 98546 | ISMB",
      "קטגוריה ייעודית לקליטת סיכומי לימוד, מצגות, קבצי PDF ומסמכי Word לפי נושאים ותקנות.",
      "מיון לפי קטגוריה ונושא | חיפוש מהיר | הצגה מסודרת לעובדים ולממונה הבטיחות",
      new Date().toISOString().slice(0, 10)
    );
  }

  // Protect write operations across ALL /api/* routes (POST, PATCH, PUT, DELETE)
  app.use("/api", (req, res, next) => {
    if (req.method === "GET" || req.path === "/auth/login") {
      return next();
    }
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const verified = verifyToken(token);
    if (!verified) {
      return res.status(401).json({
        error: "פעולה זו מחייבת התחברות של ממונה בטיחות או משתמש מורשה (לחץ על 'התחברות / הרשמה' בראש העמוד)."
      });
    }
    req.officer = verified;
    next();
  });

  // Auth Login
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ error: "יש להזין שם משתמש וסיסמה." });
      }
      const officer = await db.prepare("SELECT * FROM safety_officers WHERE username = ?").get(String(username).trim().toLowerCase());
      if (!officer) {
        return res.status(401).json({ error: "שם משתמש או סיסמה שגויים." });
      }
      const candidateHash = hashPassword(String(password), officer.password_salt);
      if (candidateHash !== officer.password_hash) {
        return res.status(401).json({ error: "שם משתמש או סיסמה שגויים." });
      }

      const token = signToken({
        id: officer.id,
        username: officer.username,
        full_name: officer.full_name,
        role_title: officer.role_title || "ממונה בטיחות",
        email: officer.email || "",
        competency_cert_no: officer.competency_cert_no,
        exp: Date.now() + 1000 * 60 * 60 * 12
      });

      res.json({
        token,
        officer: {
          id: officer.id,
          username: officer.username,
          full_name: officer.full_name,
          role_title: officer.role_title || "ממונה בטיחות",
          email: officer.email || "",
          competency_cert_no: officer.competency_cert_no
        }
      });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ error: "שגיאת שרת בהתחברות." });
    }
  });

  // Self profile update + self password change
  app.patch("/api/auth/me", async (req, res) => {
    try {
      const { full_name, role_title, email, competency_cert_no, current_password, new_password } = req.body;
      const existing = await db.prepare("SELECT * FROM safety_officers WHERE id = ?").get(req.officer.id);
      if (!existing) {
        return res.status(404).json({ error: "משתמש לא נמצא." });
      }

      let nextSalt = existing.password_salt;
      let nextHash = existing.password_hash;

      if (new_password && String(new_password).trim().length > 0) {
        if (!current_password) {
          return res.status(400).json({ error: "יש להזין סיסמה נוכחית כדי לשנות סיסמה." });
        }
        const checkCurrent = hashPassword(String(current_password), existing.password_salt);
        if (checkCurrent !== existing.password_hash) {
          return res.status(401).json({ error: "הסיסמה הנוכחית שגויה." });
        }
        if (String(new_password).length < 8) {
          return res.status(400).json({ error: "הסיסמה החדשה חייבת להכיל לפחות 8 תווים." });
        }
        nextSalt = crypto.randomBytes(16).toString("hex");
        nextHash = hashPassword(String(new_password), nextSalt);
      }

      const updatedFullName = (full_name || existing.full_name).trim();
      const updatedRoleTitle = (role_title || existing.role_title || "ממונה בטיחות").trim();
      const updatedEmail = email !== undefined ? String(email).trim() : (existing.email || "");
      const updatedCert = (competency_cert_no || existing.competency_cert_no).trim();

      await db.prepare(`
        UPDATE safety_officers
        SET full_name = ?, role_title = ?, email = ?, competency_cert_no = ?, password_salt = ?, password_hash = ?
        WHERE id = ?
      `).run(updatedFullName, updatedRoleTitle, updatedEmail, updatedCert, nextSalt, nextHash, existing.id);

      const updatedOfficer = {
        id: existing.id,
        username: existing.username,
        full_name: updatedFullName,
        role_title: updatedRoleTitle,
        email: updatedEmail,
        competency_cert_no: updatedCert
      };

      const freshToken = signToken({
        ...updatedOfficer,
        exp: Date.now() + 1000 * 60 * 60 * 12
      });

      res.json({ updated: true, token: freshToken, officer: updatedOfficer });
    } catch (err) {
      console.error("PATCH /api/auth/me error:", err);
      res.status(500).json({ error: "שגיאת שרת בעדכון הפרופיל האישי." });
    }
  });

  // Backward-compatible password endpoint
  app.post("/api/auth/change-password", async (req, res) => {
    try {
      const { new_password, full_name, competency_cert_no } = req.body;
      if (!new_password || String(new_password).length < 8) {
        return res.status(400).json({ error: "הסיסמה החדשה חייבת להכיל לפחות 8 תווים." });
      }
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = hashPassword(String(new_password), salt);
      await db.prepare(`
        UPDATE safety_officers
        SET password_salt = ?, password_hash = ?, full_name = COALESCE(NULLIF(?, ''), full_name), competency_cert_no = COALESCE(NULLIF(?, ''), competency_cert_no)
        WHERE id = ?
      `).run(salt, hash, (full_name || "").trim(), (competency_cert_no || "").trim(), req.officer.id);
      res.json({ updated: true });
    } catch (err) {
      console.error("Change password error:", err);
      res.status(500).json({ error: "שגיאת שרת בעדכון סיסמה." });
    }
  });

  // Users Management Endpoints (list, register new user, update existing user, delete user)
  app.get("/api/users", async (req, res) => {
    try {
      const rows = await db.prepare(`
        SELECT id, username, full_name, role_title, email, competency_cert_no
        FROM safety_officers
        ORDER BY id ASC
      `).all();
      res.json(rows);
    } catch (err) {
      console.error("GET /api/users error:", err);
      res.status(500).json({ error: "שגיאה בטעינת רשימת המשתמשים." });
    }
  });

  app.post("/api/users/register", async (req, res) => {
    try {
      const { username, password, full_name, role_title, email, competency_cert_no } = req.body;
      const cleanUser = String(username || "").trim().toLowerCase();
      if (!cleanUser || !/^[a-z0-9._-]{3,30}$/.test(cleanUser)) {
        return res.status(400).json({ error: "שם משתמש חייב להכיל 3-30 תווים באנגלית/מספרים (ללא רווחים)." });
      }
      if (!password || String(password).length < 8) {
        return res.status(400).json({ error: "סיסמה חייבת להכיל לפחות 8 תווים." });
      }
      if (!full_name) {
        return res.status(400).json({ error: "יש להזין שם מלא למשתמש החדש." });
      }

      const salt = crypto.randomBytes(16).toString("hex");
      const hash = hashPassword(String(password), salt);

      const result = await db.prepare(`
        INSERT INTO safety_officers (username, full_name, role_title, email, competency_cert_no, password_salt, password_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        cleanUser,
        String(full_name).trim(),
        String(role_title || "נאמן / ממונה בטיחות").trim(),
        String(email || "").trim(),
        String(competency_cert_no || "בהכשרה / בתוקף").trim(),
        salt,
        hash
      );

      res.status(201).json({ id: result.lastInsertRowid, username: cleanUser });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(409).json({ error: "שם המשתמש כבר קיים במערכת." });
      }
      console.error("POST /api/users/register error:", err);
      res.status(500).json({ error: "שגיאת שרת ביצירת משתמש חדש." });
    }
  });

  app.patch("/api/users/:id", async (req, res) => {
    try {
      const userId = Number(req.params.id);
      const target = await db.prepare("SELECT * FROM safety_officers WHERE id = ?").get(userId);
      if (!target) {
        return res.status(404).json({ error: "משתמש לא נמצא." });
      }

      const { full_name, role_title, email, competency_cert_no, new_password } = req.body;
      let nextSalt = target.password_salt;
      let nextHash = target.password_hash;

      if (new_password && String(new_password).trim().length > 0) {
        if (String(new_password).length < 8) {
          return res.status(400).json({ error: "סיסמה חדשה חייבת להכיל לפחות 8 תווים." });
        }
        nextSalt = crypto.randomBytes(16).toString("hex");
        nextHash = hashPassword(String(new_password), nextSalt);
      }

      await db.prepare(`
        UPDATE safety_officers
        SET full_name = ?, role_title = ?, email = ?, competency_cert_no = ?, password_salt = ?, password_hash = ?
        WHERE id = ?
      `).run(
        String(full_name || target.full_name).trim(),
        String(role_title || target.role_title || "ממונה בטיחות").trim(),
        email !== undefined ? String(email).trim() : (target.email || ""),
        String(competency_cert_no || target.competency_cert_no).trim(),
        nextSalt,
        nextHash,
        userId
      );

      res.json({ updated: true });
    } catch (err) {
      console.error("PATCH /api/users/:id error:", err);
      res.status(500).json({ error: "שגיאת שרת בעדכון פרטי משתמש." });
    }
  });

  app.delete("/api/users/:id", async (req, res) => {
    try {
      const userId = Number(req.params.id);
      if (userId === Number(req.officer.id)) {
        return res.status(400).json({ error: "לא ניתן למחוק את המשתמש המחובר כעת." });
      }
      const totalRow = await db.prepare("SELECT COUNT(*) as count FROM safety_officers").get();
      if (Number(totalRow?.count || 0) <= 1) {
        return res.status(400).json({ error: "חייב להישאר לפחות משתמש ניהול אחד במערכת." });
      }
      await db.prepare("DELETE FROM safety_officers WHERE id = ?").run(userId);
      res.json({ deleted: true });
    } catch (err) {
      console.error("DELETE /api/users/:id error:", err);
      res.status(500).json({ error: "שגיאה במחיקת משתמש." });
    }
  });

  // Study Materials Vault (Preparation for PDF / Word study materials)
  app.get("/api/study-materials", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM study_materials ORDER BY id DESC").all();
      res.json(rows);
    } catch (err) {
      console.error("GET /api/study-materials error:", err);
      res.status(500).json({ error: "שגיאה בטעינת חומרי הלימוד." });
    }
  });

  app.post("/api/study-materials", async (req, res) => {
    try {
      const { title, category, theme, source_file_type, legal_reference, summary, key_points } = req.body;
      if (!title || !category || !theme || !summary || !key_points) {
        return res.status(400).json({ error: "יש למלא כותרת, קטגוריה, נושא, תקציר ונקודות מפתח." });
      }
      const createdAt = new Date().toISOString().slice(0, 10);
      const result = await db.prepare(`
        INSERT INTO study_materials
        (title, category, theme, source_file_type, legal_reference, summary, key_points, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(title).trim(),
        String(category).trim(),
        String(theme).trim(),
        String(source_file_type || "PDF / Word").trim(),
        String(legal_reference || "").trim(),
        String(summary).trim(),
        String(key_points).trim(),
        createdAt
      );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      console.error("POST /api/study-materials error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת חומר הלימוד." });
    }
  });

  app.delete("/api/study-materials/:id", async (req, res) => {
    try {
      await db.prepare("DELETE FROM study_materials WHERE id = ?").run(req.params.id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("DELETE /api/study-materials/:id error:", err);
      res.status(500).json({ error: "שגיאה במחיקת חומר הלימוד." });
    }
  });

  // Annual Safety Management Plan (2013 Regulations)
  app.get("/api/safety-plan", async (req, res) => {
    try {
      const plan = await db.prepare("SELECT * FROM annual_safety_plan ORDER BY id DESC LIMIT 1").get();
      res.json(plan || null);
    } catch (err) {
      console.error("GET /api/safety-plan error:", err);
      res.status(500).json({ error: "שגיאה בטעינת תכנית הבטיחות השנתית." });
    }
  });

  app.post("/api/safety-plan", async (req, res) => {
    try {
      const { plan_year, employer_name, ceo_name, policy_statement, emergency_drill_date, occupational_health_clinic } = req.body;
      if (!plan_year || !employer_name || !ceo_name || !policy_statement || !emergency_drill_date) {
        return res.status(400).json({ error: "יש למלא את כל שדות החובה בתכנית ניהול הבטיחות השנתית." });
      }
      const today = new Date().toISOString().slice(0, 10);
      const result = await db.prepare(`
        INSERT INTO annual_safety_plan
        (plan_year, employer_name, ceo_name, policy_statement, emergency_drill_date, occupational_health_clinic, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        Number(plan_year),
        employer_name.trim(),
        ceo_name.trim(),
        policy_statement.trim(),
        emergency_drill_date,
        (occupational_health_clinic || "").trim(),
        today
      );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      console.error("POST /api/safety-plan error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת תכנית הבטיחות." });
    }
  });

  // 5x5 Risk Matrix Endpoints
  app.get("/api/risk-matrix", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM risk_matrix ORDER BY risk_score DESC, id DESC").all();
      res.json(rows);
    } catch (err) {
      console.error("GET /api/risk-matrix error:", err);
      res.status(500).json({ error: "שגיאה בטעינת מטריצת הסיכונים." });
    }
  });

  app.post("/api/risk-matrix", async (req, res) => {
    try {
      const { process_or_station, hazard_description, probability, severity, control_hierarchy, preventive_measures, responsible_person } = req.body;
      const p = Number(probability);
      const s = Number(severity);
      if (!process_or_station || !hazard_description || !control_hierarchy || !preventive_measures || !responsible_person || p < 1 || p > 5 || s < 1 || s > 5) {
        return res.status(400).json({ error: "יש למלא את כל שדות סקר הסיכונים ולוודא הסתברות וחומרה בין 1 ל-5." });
      }
      const { score, grade } = computeRiskLevel(p, s);
      const result = await db.prepare(`
        INSERT INTO risk_matrix
        (process_or_station, hazard_description, probability, severity, risk_score, risk_grade, control_hierarchy, preventive_measures, responsible_person)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        process_or_station.trim(),
        hazard_description.trim(),
        p,
        s,
        score,
        grade,
        control_hierarchy,
        preventive_measures.trim(),
        responsible_person.trim()
      );
      res.status(201).json({ id: result.lastInsertRowid, risk_score: score, risk_grade: grade });
    } catch (err) {
      console.error("POST /api/risk-matrix error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת הסיכון." });
    }
  });

  app.delete("/api/risk-matrix/:id", async (req, res) => {
    try {
      await db.prepare("DELETE FROM risk_matrix WHERE id = ?").run(req.params.id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("DELETE /api/risk-matrix/:id error:", err);
      res.status(500).json({ error: "שגיאה במחיקת רשומת סיכון." });
    }
  });

  // Hazardous Materials (HazMat) & SDS Register (1993 Law)
  app.get("/api/hazmat", async (req, res) => {
    try {
      const rows = await db.prepare("SELECT * FROM hazmat_register ORDER BY poisons_permit_expiry ASC").all();
      const enriched = rows.map((h) => {
        const daysLeft = Math.ceil((new Date(h.poisons_permit_expiry) - new Date()) / (1000 * 60 * 60 * 24));
        const complianceIssue = !h.has_hebrew_sds || !h.has_secondary_containment || daysLeft < 0;
        return { ...h, permit_days_left: daysLeft, has_compliance_gap: complianceIssue };
      });
      res.json(enriched);
    } catch (err) {
      console.error("GET /api/hazmat error:", err);
      res.status(500).json({ error: "שגיאה בטעינת מרשם החומרים המסוכנים." });
    }
  });

  app.post("/api/hazmat", async (req, res) => {
    try {
      const {
        chemical_name, un_or_cas_number, hazard_class, storage_location,
        max_quantity, has_hebrew_sds, has_secondary_containment, poisons_permit_expiry
      } = req.body;

      if (!chemical_name || !un_or_cas_number || !hazard_class || !storage_location || !max_quantity || !poisons_permit_expiry) {
        return res.status(400).json({ error: "יש למלא את כל שדות החובה במרשם החומרים המסוכנים." });
      }
      const result = await db.prepare(`
        INSERT INTO hazmat_register
        (chemical_name, un_or_cas_number, hazard_class, storage_location, max_quantity, has_hebrew_sds, has_secondary_containment, poisons_permit_expiry)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        chemical_name.trim(),
        un_or_cas_number.trim(),
        hazard_class,
        storage_location.trim(),
        max_quantity.trim(),
        has_hebrew_sds ? 1 : 0,
        has_secondary_containment ? 1 : 0,
        poisons_permit_expiry
      );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      console.error("POST /api/hazmat error:", err);
      res.status(500).json({ error: "שגיאת שרת בשמירת חומר מסוכן." });
    }
  });

  app.delete("/api/hazmat/:id", async (req, res) => {
    try {
      await db.prepare("DELETE FROM hazmat_register WHERE id = ?").run(req.params.id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("DELETE /api/hazmat/:id error:", err);
      res.status(500).json({ error: "שגיאה במחיקת חומר מסוכן." });
    }
  });

  // Production Static Hosting: Serve compiled React frontend when deployed online
  const distPath = path.join(__dirname, "../frontend/dist");
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get(/^(?!\/api).*/, (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
};