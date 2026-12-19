import { db, withTransaction } from './db.js';
import {
  HttpError,
  cleanText,
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  isValidPhone,
  formatPhone,
  collegeKey,
  passwordProblem,
  parseSemester,
  cleanDivision,
  cleanRollNo,
} from './validate.js';
import { hashPassword, verifyPassword, burnPasswordCheck, createSession } from './auth.js';

const TRIAL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// ---------- small lookups ----------

export function findOrCreateCollege(name) {
  const clean = cleanText(name, 120);
  const key = collegeKey(clean);
  const existing = db.prepare('SELECT id FROM colleges WHERE name_key = ?').get(key);
  if (existing) return existing.id;
  const info = db.prepare('INSERT INTO colleges (name, name_key) VALUES (?, ?)').run(clean, key);
  return Number(info.lastInsertRowid);
}

export function findOrCreateClass(collegeId, programme, semester, division) {
  const existing = db.prepare(
    'SELECT id FROM classes WHERE college_id = ? AND programme = ? AND semester = ? AND division = ?'
  ).get(collegeId, programme, semester, division);
  if (existing) return existing.id;
  const info = db.prepare(
    'INSERT INTO classes (college_id, programme, semester, division) VALUES (?, ?, ?, ?)'
  ).run(collegeId, programme, semester, division);
  return Number(info.lastInsertRowid);
}

export function searchColleges(query = '') {
  const q = collegeKey(query);
  if (!q) return db.prepare('SELECT name FROM colleges ORDER BY name ASC LIMIT 20').all().map((r) => r.name);
  return db.prepare('SELECT name FROM colleges WHERE name_key LIKE ? ORDER BY name ASC LIMIT 20')
    .all(`%${q.replace(/[%_]/g, '')}%`)
    .map((r) => r.name);
}

export function trialInfo(trialEndsAt) {
  const end = new Date(trialEndsAt).getTime();
  const msLeft = end - Date.now();
  return {
    endsAt: trialEndsAt,
    active: msLeft > 0,
    daysLeft: Math.max(0, Math.ceil(msLeft / DAY_MS)),
  };
}

function classLabel(programme, semester, division) {
  return `${programme} · Semester ${semester}${division ? ` · Division ${division}` : ''}`;
}

// ---------- validation of the sign-up form ----------

function validateCommon(input) {
  const role = input.role;
  if (role !== 'student' && role !== 'staff') {
    throw new HttpError(400, 'Choose whether you are a student or a staff member.', 'role');
  }
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) throw new HttpError(400, 'Enter a valid email address.', 'email');

  const problem = passwordProblem(input.password, email);
  if (problem) throw new HttpError(400, problem, 'password');

  const fullName = cleanText(input.full_name, 80);
  if (fullName.length < 2) throw new HttpError(400, 'Enter your full name.', 'full_name');

  const phone = normalizePhone(input.phone);
  if (!isValidPhone(phone)) {
    throw new HttpError(400, 'Enter a valid WhatsApp number with country code, for example +91 98765 43210.', 'phone');
  }

  const collegeName = cleanText(input.college_name, 120);
  if (collegeName.length < 2) throw new HttpError(400, 'Enter your college name.', 'college_name');

  if (input.consent !== true) {
    throw new HttpError(400, 'Please accept the terms and privacy notice to create an account.', 'consent');
  }
  return { role, email, password: String(input.password), fullName, phone, collegeName };
}

function validateStudent(input, phone) {
  const s = input.student || {};
  const programme = cleanText(s.programme, 60);
  if (!programme) throw new HttpError(400, 'Choose your course or programme.', 'programme');
  const semester = parseSemester(s.semester);
  if (!semester) throw new HttpError(400, 'Choose your semester (1 to 12).', 'semester');
  const rollNo = cleanRollNo(s.roll_no);
  if (!rollNo) throw new HttpError(400, 'Enter your roll number or register number.', 'roll_no');

  const parentPhoneRaw = String(s.parent_phone ?? '').trim();
  let parentPhone = '';
  let parentConsent = 0;
  if (parentPhoneRaw) {
    parentPhone = normalizePhone(parentPhoneRaw);
    if (!isValidPhone(parentPhone)) {
      throw new HttpError(400, "Enter a valid number for your parent or guardian, with country code.", 'parent_phone');
    }
    if (parentPhone === phone) {
      throw new HttpError(400, "Your parent's number must be different from your own.", 'parent_phone');
    }
    if (s.parent_consent !== true) {
      throw new HttpError(400, 'Please confirm your parent or guardian agrees to receive attendance messages.', 'parent_consent');
    }
    parentConsent = 1;
  }
  return {
    programme,
    semester,
    division: cleanDivision(s.division),
    rollNo,
    branch: cleanText(s.branch, 80),
    parentName: cleanText(s.parent_name, 80),
    parentPhone,
    parentConsent,
  };
}

function validateStaff(input) {
  const s = input.staff || {};
  const teaching = Array.isArray(s.teaching) ? s.teaching.slice(0, 20) : [];
  if (!teaching.length) {
    throw new HttpError(400, 'Add at least one class you teach.', 'teaching');
  }
  const rows = [];
  const seen = new Set();
  for (const t of teaching) {
    const programme = cleanText(t?.programme, 60);
    const semester = parseSemester(t?.semester);
    if (!programme || !semester) {
      throw new HttpError(400, 'Each class needs a course (for example BCA) and a semester.', 'teaching');
    }
    const division = cleanDivision(t?.division);
    const subject = cleanText(t?.subject, 80);
    const key = `${programme.toLowerCase()}|${semester}|${division}|${subject.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ programme, semester, division, subject });
  }
  return {
    designation: cleanText(s.designation, 60),
    department: cleanText(s.department, 80),
    teaching: rows,
  };
}

// ---------- create an account ----------

function mapUniqueError(err) {
  const msg = String(err?.message || '');
  if (/UNIQUE constraint failed: users\.email/.test(msg)) {
    return new HttpError(409, 'An account with this email already exists. Try logging in.', 'email');
  }
  if (/UNIQUE constraint failed: users\.phone/.test(msg)) {
    return new HttpError(409, 'An account with this WhatsApp number already exists.', 'phone');
  }
  if (/UNIQUE constraint failed: students\.class_id, students\.roll_no/.test(msg)) {
    return new HttpError(409, 'This roll number is already registered in that class.', 'roll_no');
  }
  return err;
}

export async function createAccount(input) {
  const base = validateCommon(input || {});
  const details = base.role === 'student' ? validateStudent(input, base.phone) : validateStaff(input);

  if (db.prepare('SELECT 1 AS x FROM users WHERE email = ?').get(base.email)) {
    throw new HttpError(409, 'An account with this email already exists. Try logging in.', 'email');
  }
  if (db.prepare('SELECT 1 AS x FROM users WHERE phone = ?').get(base.phone)) {
    throw new HttpError(409, 'An account with this WhatsApp number already exists.', 'phone');
  }

  const passwordHash = await hashPassword(base.password);
  const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * DAY_MS).toISOString();

  let userId;
  try {
    userId = withTransaction(() => {
      const collegeId = findOrCreateCollege(base.collegeName);
      const info = db.prepare(`
        INSERT INTO users (role, email, password_hash, full_name, phone, college_id, trial_ends_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(base.role, base.email, passwordHash, base.fullName, base.phone, collegeId, trialEndsAt);
      const id = Number(info.lastInsertRowid);

      if (base.role === 'student') {
        attachStudent(id, collegeId, base, details);
        seedWelcomeMessages(id, base.fullName);
      } else {
        db.prepare('INSERT INTO staff_profiles (user_id, designation, department) VALUES (?, ?, ?)')
          .run(id, details.designation, details.department);
        const insertTeaching = db.prepare(
          'INSERT OR IGNORE INTO staff_teaching (staff_user_id, class_id, subject) VALUES (?, ?, ?)'
        );
        for (const t of details.teaching) {
          const classId = findOrCreateClass(collegeId, t.programme, t.semester, t.division);
          insertTeaching.run(id, classId, t.subject);
        }
      }
      return id;
    });
  } catch (err) {
    throw mapUniqueError(err);
  }
  return { userId, role: base.role };
}

function attachStudent(userId, collegeId, base, d) {
  const classId = findOrCreateClass(collegeId, d.programme, d.semester, d.division);
  const existing = db.prepare('SELECT * FROM students WHERE class_id = ? AND roll_no = ?').get(classId, d.rollNo);

  if (existing) {
    if (existing.user_id) {
      throw new HttpError(409, 'This roll number is already registered in that class. If this is a mistake, contact your teacher.', 'roll_no');
    }
    // A teacher uploaded this roll number before the student signed up.
    // Only let the student claim it when the email or phone matches what the teacher entered.
    const matches = (existing.email && existing.email === base.email) || (existing.phone && existing.phone === base.phone);
    if (!matches) {
      throw new HttpError(409, 'Your teacher has already added this roll number with different contact details. Use the email or phone your teacher has on file, or ask them to update it.', 'roll_no');
    }
    db.prepare(`
      UPDATE students
      SET user_id = ?, full_name = ?, email = ?, phone = ?, branch = ?, parent_name = ?, parent_phone = ?, parent_consent = ?
      WHERE id = ?
    `).run(userId, base.fullName, base.email, base.phone, d.branch, d.parentName, d.parentPhone, d.parentConsent, existing.id);
    return;
  }

  db.prepare(`
    INSERT INTO students (user_id, college_id, class_id, roll_no, full_name, email, phone, branch, parent_name, parent_phone, parent_consent)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, collegeId, classId, d.rollNo, base.fullName, base.email, base.phone, d.branch, d.parentName, d.parentPhone, d.parentConsent);
}

function seedWelcomeMessages(userId, fullName) {
  const first = fullName.split(' ')[0];
  const insert = db.prepare(`
    INSERT INTO chat_messages (owner_id, channel, sender_phone, role, content, actions_taken)
    VALUES (?, ?, NULL, 'assistant', ?, '[]')
  `);
  insert.run(userId, 'web', `Welcome to Chanakya, ${first}! I can manage your courses, attendance, assignments, timetable, notes and events. Try: "Add DBMS assignment due Friday".`);
  insert.run(userId, 'whatsapp', `Hi ${first}! I'm Chanakya. Message me here to update attendance, add deadlines or save notes.`);
}

// ---------- login ----------

export async function loginWithPassword(emailInput, password) {
  const email = normalizeEmail(emailInput);
  const row = isValidEmail(email)
    ? db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    : null;

  if (!row) {
    await burnPasswordCheck(password);
    throw new HttpError(401, 'Email or password is incorrect.');
  }
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) throw new HttpError(401, 'Email or password is incorrect.');

  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(row.id);
  return { userId: row.id, ...createSession(row.id) };
}

// ---------- profiles ----------

export function getStudentProfile(userId) {
  const r = db.prepare(`
    SELECT u.full_name AS name, u.phone, u.email,
           col.name AS college,
           cl.programme, cl.semester, cl.division,
           s.id AS student_id, s.branch, s.roll_no, s.attendance_target, s.ai_persona, s.whatsapp_linked,
           s.parent_name, s.parent_phone, s.parent_consent
    FROM users u
    JOIN students s ON s.user_id = u.id
    JOIN classes cl ON cl.id = s.class_id
    JOIN colleges col ON col.id = u.college_id
    WHERE u.id = ?
  `).get(userId);
  if (!r) return null;
  return {
    student_id: r.student_id,
    name: r.name,
    email: r.email,
    college: r.college,
    programme: r.programme,
    branch: r.branch,
    major: [r.programme, r.branch].filter(Boolean).join(' – '),
    semester: `Semester ${r.semester}`,
    semester_number: r.semester,
    division: r.division,
    roll_no: r.roll_no,
    whatsapp_number: formatPhone(r.phone),
    whatsapp_linked: r.whatsapp_linked,
    attendance_target: r.attendance_target,
    ai_persona: r.ai_persona,
    parent_name: r.parent_name,
    parent_phone: formatPhone(r.parent_phone),
    parent_consent: Boolean(r.parent_consent),
  };
}

export function updateStudentProfile(userId, body = {}) {
  const current = db.prepare(`
    SELECT u.*, s.id AS student_id, s.class_id, s.roll_no, s.branch, s.attendance_target, s.parent_name, s.parent_phone, s.parent_consent,
           cl.programme, cl.semester, cl.division
    FROM users u
    JOIN students s ON s.user_id = u.id
    JOIN classes cl ON cl.id = s.class_id
    WHERE u.id = ?
  `).get(userId);
  if (!current) throw new HttpError(404, 'Student profile not found.');

  const name = body.name !== undefined ? cleanText(body.name, 80) : current.full_name;
  if (name.length < 2) throw new HttpError(400, 'Enter your full name.', 'name');

  let phone = current.phone;
  if (body.whatsapp_number !== undefined) {
    phone = normalizePhone(body.whatsapp_number);
    if (!isValidPhone(phone)) throw new HttpError(400, 'Enter a valid WhatsApp number with country code.', 'whatsapp_number');
    const taken = db.prepare('SELECT 1 AS x FROM users WHERE phone = ? AND id != ?').get(phone, userId);
    if (taken) throw new HttpError(409, 'Another account already uses this WhatsApp number.', 'whatsapp_number');
  }

  let semester = current.semester;
  if (body.semester_number !== undefined || body.semester !== undefined) {
    const raw = body.semester_number ?? String(body.semester).replace(/\D/g, '');
    semester = parseSemester(raw);
    if (!semester) throw new HttpError(400, 'Semester must be between 1 and 12.', 'semester');
  }
  const division = body.division !== undefined ? cleanDivision(body.division) : current.division;
  const branch = body.branch !== undefined ? cleanText(body.branch, 80) : current.branch;

  let target = current.attendance_target;
  if (body.attendance_target !== undefined) {
    target = Number(body.attendance_target);
    if (!Number.isFinite(target) || target < 50 || target > 100) {
      throw new HttpError(400, 'Attendance target must be between 50 and 100.', 'attendance_target');
    }
    target = Math.round(target);
  }

  let parentName = current.parent_name;
  let parentPhone = current.parent_phone;
  let parentConsent = current.parent_consent;
  if (body.parent_name !== undefined) parentName = cleanText(body.parent_name, 80);
  if (body.parent_phone !== undefined) {
    const raw = String(body.parent_phone).trim();
    if (!raw) {
      parentPhone = '';
      parentConsent = 0;
    } else {
      parentPhone = normalizePhone(raw);
      if (!isValidPhone(parentPhone)) throw new HttpError(400, 'Enter a valid parent or guardian number with country code.', 'parent_phone');
      if (parentPhone === phone) throw new HttpError(400, "Your parent's number must be different from your own.", 'parent_phone');
      if (body.parent_consent !== true && !(parentPhone === current.parent_phone && current.parent_consent)) {
        throw new HttpError(400, 'Please confirm your parent or guardian agrees to receive attendance messages.', 'parent_consent');
      }
      parentConsent = 1;
    }
  }

  const persona = body.ai_persona !== undefined ? cleanText(body.ai_persona, 30) || 'friendly' : undefined;

  try {
    withTransaction(() => {
      db.prepare('UPDATE users SET full_name = ?, phone = ? WHERE id = ?').run(name, phone, userId);
      let classId = current.class_id;
      if (semester !== current.semester || division !== current.division) {
        classId = findOrCreateClass(current.college_id, current.programme, semester, division);
      }
      db.prepare(`
        UPDATE students
        SET class_id = ?, full_name = ?, phone = ?, branch = ?, attendance_target = ?,
            parent_name = ?, parent_phone = ?, parent_consent = ?,
            ai_persona = COALESCE(?, ai_persona), whatsapp_linked = COALESCE(?, whatsapp_linked)
        WHERE id = ?
      `).run(
        classId, name, phone, branch, target, parentName, parentPhone, parentConsent,
        persona ?? null,
        body.whatsapp_linked !== undefined ? (body.whatsapp_linked ? 1 : 0) : null,
        current.student_id
      );
    });
  } catch (err) {
    throw mapUniqueError(err);
  }
  return getStudentProfile(userId);
}

export function getStaffOverview(userId) {
  const profile = db.prepare('SELECT designation, department FROM staff_profiles WHERE user_id = ?').get(userId) || {};
  const teaching = db.prepare(`
    SELECT t.id, t.subject, cl.id AS class_id, cl.programme, cl.semester, cl.division,
           (SELECT COUNT(*) FROM students s WHERE s.class_id = cl.id) AS student_count
    FROM staff_teaching t
    JOIN classes cl ON cl.id = t.class_id
    WHERE t.staff_user_id = ?
    ORDER BY cl.programme ASC, cl.semester ASC, cl.division ASC, t.subject ASC
  `).all(userId).map((r) => ({ ...r, label: classLabel(r.programme, r.semester, r.division) }));
  return { designation: profile.designation || '', department: profile.department || '', teaching };
}

// What the browser receives from /api/auth/me and after login/sign-up.
export function getPublicUser(userRow) {
  const college = db.prepare('SELECT name FROM colleges WHERE id = ?').get(userRow.college_id);
  const user = {
    id: userRow.id,
    role: userRow.role,
    email: userRow.email,
    name: userRow.full_name,
    phone: formatPhone(userRow.phone),
    college: college?.name || '',
    trial: trialInfo(userRow.trial_ends_at),
  };
  if (userRow.role === 'student') user.profile = getStudentProfile(userRow.id);
  else user.staff = getStaffOverview(userRow.id);
  return user;
}

export function findUserByPhone(phoneInput) {
  const phone = normalizePhone(phoneInput);
  if (!phone) return null;
  return db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) || null;
}
