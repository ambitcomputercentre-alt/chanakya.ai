import { db, localISODate } from './db.js';
import { buildQuestionBank, formatQuestionBank, parseModuleRange, detectModule } from './question-bank.js';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const FULL_DAY_MAP = {
  sun: 'Sun', sunday: 'Sun',
  mon: 'Mon', monday: 'Mon',
  tue: 'Tue', tuesday: 'Tue', tues: 'Tue',
  wed: 'Wed', wednesday: 'Wed',
  thu: 'Thu', thursday: 'Thu', thurs: 'Thu',
  fri: 'Fri', friday: 'Fri',
  sat: 'Sat', saturday: 'Sat',
};

const COURSE_ABBREV = {
  os: 'operating systems',
  dbms: 'database management',
  db: 'database',
  dsa: 'data structures',
  algo: 'algorithms',
  cn: 'computer networks',
  net: 'networks',
  prob: 'probability',
  stats: 'statistics',
  math: 'probability',
};

export function getTodayDayName(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return DAY_NAMES[d.getDay()];
}

export function resolveNaturalDate(raw) {
  if (!raw) {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return localISODate(d);
  }
  const s = String(raw).trim().toLowerCase();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const now = new Date();
  if (s === 'today') return localISODate(now);
  if (s === 'tomorrow' || s === 'tmrw') {
    now.setDate(now.getDate() + 1);
    return localISODate(now);
  }
  const inDaysMatch = s.match(/in\s+(\d+)\s+days?/);
  if (inDaysMatch) {
    now.setDate(now.getDate() + Number(inDaysMatch[1]));
    return localISODate(now);
  }

  for (const [key, dayShort] of Object.entries(FULL_DAY_MAP)) {
    if (s.includes(key)) {
      const targetIdx = DAY_NAMES.indexOf(dayShort);
      let diff = (targetIdx - now.getDay() + 7) % 7;
      if (diff === 0 || s.includes('next')) diff += 7;
      now.setDate(now.getDate() + diff);
      return localISODate(now);
    }
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    if (d.getFullYear() < 2020) d.setFullYear(now.getFullYear());
    return localISODate(d);
  }

  now.setDate(now.getDate() + 3);
  return localISODate(now);
}

export async function findCourseByQuery(query) {
  if (!query) return null;
  const q = String(query).trim().toLowerCase();
  const courses = await db.prepare('SELECT * FROM courses').all();
  if (!courses.length) return null;

  // 1. Exact code or exact name
  let found = courses.find(
    (c) => c.code.toLowerCase() === q || c.name.toLowerCase() === q
  );
  if (found) return found;

  // 2. Abbreviation expansion
  const expanded = COURSE_ABBREV[q];
  if (expanded) {
    found = courses.find((c) => c.name.toLowerCase().includes(expanded));
    if (found) return found;
  }

  // 3. Substring match on code or name
  found = courses.find(
    (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
  );
  if (found) return found;

  // 4. Token overlap
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  for (const t of tokens) {
    const exp = COURSE_ABBREV[t] || t;
    const match = courses.find(
      (c) => c.name.toLowerCase().includes(exp) || c.code.toLowerCase().includes(t)
    );
    if (match) return match;
  }
  return null;
}

export function computeAttendanceStats(attended, total, targetPercent = 75) {
  const pct = total > 0 ? Math.round((attended / total) * 1000) / 10 : 100;
  const t = targetPercent / 100;
  let canSkip = 0;
  let classesNeeded = 0;

  if (total === 0) {
    return { percentage: 100, canSkip: 0, classesNeeded: 0, status: 'safe' };
  }

  if (attended / total >= t) {
    canSkip = Math.max(0, Math.floor((attended - t * total) / t));
  } else {
    classesNeeded = Math.max(0, Math.ceil((t * total - attended) / (1 - t)));
  }

  const status = pct >= targetPercent ? (canSkip === 0 ? 'borderline' : 'safe') : 'low';
  return { percentage: pct, canSkip, classesNeeded, status };
}

/**
 * Exams due within `days` whose course has no study material (notes) saved.
 * This is what triggers "you don't have notes for X — send them and I'll arrange a question bank".
 */
export async function getMaterialAlerts(days = 7) {
  const today = localISODate();
  const end = new Date();
  end.setDate(end.getDate() + days);
  const exams = await db.prepare(`
    SELECT a.id, a.title, a.due_date, a.course_id, c.code AS course_code, c.name AS course_name
    FROM assignments a
    JOIN courses c ON a.course_id = c.id
    WHERE a.type = 'exam' AND a.status != 'completed' AND a.due_date >= ? AND a.due_date <= ?
    ORDER BY a.due_date ASC
  `).all(today, localISODate(end));

  const alerts = [];
  for (const e of exams) {
    const noteCount = (await db.prepare('SELECT COUNT(*) AS n FROM notes WHERE course_id = ?').get(e.course_id)).n;
    if (noteCount === 0) {
      const daysLeft = Math.round((new Date(e.due_date) - new Date(today)) / 86400000);
      alerts.push({ ...e, daysLeft });
    }
  }
  return alerts;
}

export async function getAttendanceToday() {
  return await db.prepare(`
    SELECT l.course_id, l.attended, l.source, l.created_at, c.code AS course_code, c.name AS course_name
    FROM attendance_log l
    JOIN courses c ON l.course_id = c.id
    WHERE l.log_date = ?
    ORDER BY l.id ASC
  `).all(localISODate());
}

export async function getMarksForStudent(studentId = 1) {
  return await db.prepare(`
    SELECT m.*, a.title, a.type, a.course_id, c.code AS course_code, c.name AS course_name, c.color AS course_color
    FROM marks m
    JOIN assignments a ON m.assignment_id = a.id
    LEFT JOIN courses c ON a.course_id = c.id
    WHERE m.student_id = ?
    ORDER BY m.graded_at DESC, m.id DESC
  `).all(studentId);
}

export const TOOL_DECLARATIONS = [
  {
    name: 'get_student_overview',
    description: 'Get complete academic overview: student profile, today classes, pending assignments/exams, low attendance alerts, and upcoming campus events.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'list_courses',
    description: 'List all enrolled courses with attendance percentage, safe skips or required classes, credits, and professor.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'add_course',
    description: 'Add a new college course/subject.',
    parameters: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Course code e.g. CS305' },
        name: { type: 'string', description: 'Course title e.g. Machine Learning' },
        professor: { type: 'string', description: 'Professor name' },
        credits: { type: 'number', description: 'Course credits (default 3)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'mark_attendance',
    description: 'Record attended or missed classes for a course and recalculate attendance.',
    parameters: {
      type: 'object',
      properties: {
        course_query: { type: 'string', description: 'Course name, code, or abbreviation like OS, DBMS, DSA, CN' },
        attended: { type: 'boolean', description: 'True if student attended the class, false if missed/bunked' },
        count: { type: 'number', description: 'Number of classes (default 1)' },
      },
      required: ['course_query', 'attended'],
    },
  },
  {
    name: 'list_assignments',
    description: 'List assignments, labs, projects, or exams, optionally filtered by status or course.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['all', 'pending', 'in_progress', 'completed'] },
        course_query: { type: 'string', description: 'Optional course filter' },
      },
      required: [],
    },
  },
  {
    name: 'add_assignment',
    description: 'Create a new assignment, exam, lab, or project with a due date and priority.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Title of the assignment or exam' },
        course_query: { type: 'string', description: 'Course name or code e.g. OS, DBMS, CS301' },
        due_date: { type: 'string', description: 'Due date like YYYY-MM-DD, tomorrow, Friday, next Monday' },
        type: { type: 'string', enum: ['assignment', 'exam', 'project', 'lab'] },
        priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        notes: { type: 'string', description: 'Extra details' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_assignment_status',
    description: 'Mark an assignment/task as completed, in_progress, or pending by title or ID.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Assignment title keywords or numeric ID' },
        status: { type: 'string', enum: ['pending', 'in_progress', 'completed'] },
      },
      required: ['query', 'status'],
    },
  },
  {
    name: 'get_timetable',
    description: 'Get class schedule for today, tomorrow, a specific weekday (Mon-Sat), or the full week.',
    parameters: {
      type: 'object',
      properties: {
        day: { type: 'string', description: 'today, tomorrow, all, or weekday like Mon, Tue, Wed, Thu, Fri, Sat' },
      },
      required: [],
    },
  },
  {
    name: 'add_timetable_slot',
    description: 'Add a class session to the weekly timetable.',
    parameters: {
      type: 'object',
      properties: {
        course_query: { type: 'string', description: 'Course name or code' },
        day_of_week: { type: 'string', description: 'Mon, Tue, Wed, Thu, Fri, Sat' },
        start_time: { type: 'string', description: '24h time like 14:00' },
        end_time: { type: 'string', description: '24h time like 15:00' },
        room: { type: 'string', description: 'Classroom or lab name' },
        session_type: { type: 'string', enum: ['Lecture', 'Lab', 'Tutorial'] },
      },
      required: ['course_query', 'day_of_week', 'start_time'],
    },
  },
  {
    name: 'list_events',
    description: 'List upcoming college club meetings, hackathons, workshops, and campus events.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'add_event',
    description: 'Add a college event, hackathon, club meetup, or workshop.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        category: { type: 'string', enum: ['club', 'hackathon', 'workshop', 'exam', 'personal'] },
        event_date: { type: 'string', description: 'Date like YYYY-MM-DD, tomorrow, Friday' },
        event_time: { type: 'string', description: 'Time e.g. 17:00' },
        location: { type: 'string' },
        description: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'list_notes',
    description: 'Search or list saved study notes across courses.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term or course name' },
      },
      required: [],
    },
  },
  {
    name: 'create_note',
    description: 'Save a study note into the student Notes Vault with an automatic takeaway summary.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        course_query: { type: 'string' },
        tags: { type: 'string' },
        module: { type: 'number', description: 'Syllabus module/unit number this material belongs to (1-5)' },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'generate_study_plan',
    description: 'Generate a prioritized study plan based on urgent assignments, upcoming exams, and low-attendance subjects.',
    parameters: {
      type: 'object',
      properties: {
        hours_available: { type: 'number', description: 'Study hours available today (default 4)' },
      },
      required: [],
    },
  },
  {
    name: 'calculate_gpa',
    description: 'Calculate current estimated GPA/CGPA across enrolled courses.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'check_exam_readiness',
    description: 'Check upcoming exams (default next 7 days) and report which subjects have NO saved study material. If any are missing, tell the student plainly and ask them to send the notes/material.',
    parameters: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Look-ahead window in days (default 7)' } },
      required: [],
    },
  },
  {
    name: 'generate_question_bank',
    description: 'Analyse the student\'s saved study material for a course, module by module, and produce an exam question bank. Returns the raw module material in data.modules[].raw and a draft in data.bank; write the final bank grouped by module with 2/5/10 mark questions. If no material exists, ask the student to send it.',
    parameters: {
      type: 'object',
      properties: {
        course_query: { type: 'string', description: 'Course name, code or abbreviation like DSA' },
        modules: { type: 'string', description: 'Module range such as "1-5", "2,3" or "all"' },
      },
      required: ['course_query'],
    },
  },
  {
    name: 'list_marks',
    description: 'List marks the staff has uploaded for the student, optionally for one course.',
    parameters: {
      type: 'object',
      properties: { course_query: { type: 'string', description: 'Optional course filter' } },
      required: [],
    },
  },
];

export async function executeTool(name, args = {}, context = { channel: 'web' }) {
  const source = context.channel === 'whatsapp' ? 'whatsapp' : 'ai';
  const profile = await db.prepare('SELECT * FROM student_profile WHERE id = 1').get();
  const targetPct = profile?.attendance_target ?? 75;

  switch (name) {
    case 'get_student_overview': {
      const todayDay = getTodayDayName(0);
      const todayClasses = await db.prepare(`
        SELECT t.*, c.code, c.name as course_name
        FROM timetable t
        JOIN courses c ON t.course_id = c.id
        WHERE t.day_of_week = ?
        ORDER BY t.start_time ASC
      `).all(todayDay);

      const pendingAssignments = await db.prepare(`
        SELECT a.*, c.code as course_code, c.name as course_name
        FROM assignments a
        LEFT JOIN courses c ON a.course_id = c.id
        WHERE a.status != 'completed'
        ORDER BY a.due_date ASC
      `).all();

      const courses = (await db.prepare('SELECT * FROM courses').all()).map((c) => ({
        ...c,
        ...computeAttendanceStats(c.attended_classes, c.total_classes, targetPct),
      }));
      const lowAttendance = courses.filter((c) => c.percentage < targetPct);
      const events = await db.prepare('SELECT * FROM events ORDER BY event_date ASC LIMIT 5').all();

      return {
        ok: true,
        summary: `Overview fetched (${todayClasses.length} classes today, ${pendingAssignments.length} pending tasks)`,
        data: { profile, todayDay, todayClasses, pendingAssignments, lowAttendance, courses, events, materialAlerts: await getMaterialAlerts(7) },
      };
    }

    case 'list_courses': {
      const courses = (await db.prepare('SELECT * FROM courses ORDER BY code ASC').all()).map((c) => ({
        ...c,
        ...computeAttendanceStats(c.attended_classes, c.total_classes, targetPct),
      }));
      return {
        ok: true,
        summary: `Listed ${courses.length} courses`,
        data: { target_attendance: targetPct, courses },
      };
    }

    case 'add_course': {
      const code = (args.code || `CS${Math.floor(310 + Math.random() * 80)}`).toUpperCase();
      const colors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
      const color = colors[Math.floor(Math.random() * colors.length)];
      const info = await db.prepare(`
        INSERT INTO courses (code, name, professor, credits, color, attended_classes, total_classes, syllabus_summary)
        VALUES (?, ?, ?, ?, ?, 0, 0, ?)
      `).run(code, args.name, args.professor || 'TBA', Number(args.credits) || 3, color, args.syllabus_summary || '');
      return {
        ok: true,
        summary: `Added course ${code} — ${args.name}`,
        actionBadge: `Added course ${code}`,
        data: { id: Number(info.lastInsertRowid), code, name: args.name },
      };
    }

    case 'mark_attendance': {
      const course = await findCourseByQuery(args.course_query);
      if (!course) {
        return { ok: false, error: `Could not find a course matching \"${args.course_query}\".` };
      }
      const count = Math.max(1, Number(args.count) || 1);
      const attended = Boolean(args.attended);
      const today = localISODate();

      // Guard against double-counting: a student texting "attended DSA" twice for a one-slot day
      if (count === 1) {
        const slotsToday = (await db.prepare('SELECT COUNT(*) AS n FROM timetable WHERE course_id = ? AND day_of_week = ?')
          .get(course.id, getTodayDayName(0))).n;
        const loggedToday = (await db.prepare('SELECT COUNT(*) AS n FROM attendance_log WHERE course_id = ? AND log_date = ?')
          .get(course.id, today)).n;
        if (loggedToday >= Math.max(1, slotsToday)) {
          const stats = computeAttendanceStats(course.attended_classes, course.total_classes, targetPct);
          return {
            ok: true,
            alreadyLogged: true,
            summary: `${course.code} attendance for today was already recorded`,
            data: { course: course.name, code: course.code, attended: course.attended_classes, total: course.total_classes, alreadyLogged: true, ...stats },
          };
        }
      }

      const newAttended = course.attended_classes + (attended ? count : 0);
      const newTotal = course.total_classes + count;
      await db.prepare('UPDATE courses SET attended_classes = ?, total_classes = ? WHERE id = ?')
        .run(newAttended, newTotal, course.id);

      const logStmt = db.prepare('INSERT INTO attendance_log (course_id, log_date, attended, source) VALUES (?, ?, ?, ?)');
      for (let i = 0; i < count; i++) await logStmt.run(course.id, today, attended ? 1 : 0, source);

      const stats = computeAttendanceStats(newAttended, newTotal, targetPct);
      const verb = attended ? 'Attended' : 'Missed';
      return {
        ok: true,
        summary: `${verb} ${count} ${course.code} class(es) -> ${stats.percentage}% (${newAttended}/${newTotal})`,
        actionBadge: `${verb} ${course.code} (${stats.percentage}%)`,
        data: { course: course.name, code: course.code, attended: newAttended, total: newTotal, ...stats },
      };
    }

    case 'list_assignments': {
      let sql = `
        SELECT a.*, c.code as course_code, c.name as course_name
        FROM assignments a
        LEFT JOIN courses c ON a.course_id = c.id
        WHERE 1=1
      `;
      const params = [];
      if (args.status && args.status !== 'all') {
        sql += ' AND a.status = ?';
        params.push(args.status);
      }
      if (args.course_query) {
        const course = await findCourseByQuery(args.course_query);
        if (course) {
          sql += ' AND a.course_id = ?';
          params.push(course.id);
        }
      }
      sql += ' ORDER BY a.due_date ASC';
      const items = await db.prepare(sql).all(...params);
      return {
        ok: true,
        summary: `Found ${items.length} assignment(s)`,
        data: items,
      };
    }

    case 'add_assignment': {
      const course = args.course_query ? await findCourseByQuery(args.course_query) : null;
      const dueDate = resolveNaturalDate(args.due_date);
      const type = ['assignment', 'exam', 'project', 'lab'].includes(args.type) ? args.type : 'assignment';
      const priority = ['high', 'medium', 'low'].includes(args.priority) ? args.priority : 'medium';

      const info = await db.prepare(`
        INSERT INTO assignments (course_id, title, type, due_date, priority, status, notes, created_via)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(course?.id ?? null, args.title, type, dueDate, priority, args.notes || '', source);

      return {
        ok: true,
        summary: `Added ${type} "${args.title}" due ${dueDate}`,
        actionBadge: `Added ${type}: ${args.title}`,
        data: {
          id: Number(info.lastInsertRowid),
          title: args.title,
          course: course ? `${course.code} ${course.name}` : 'General',
          due_date: dueDate,
          priority,
          type,
          created_via: source,
        },
      };
    }

    case 'update_assignment_status': {
      const q = String(args.query || '').trim();
      let row = null;
      if (/^\d+$/.test(q)) {
        row = await db.prepare('SELECT * FROM assignments WHERE id = ?').get(Number(q));
      }
      if (!row) {
        row = await db.prepare('SELECT * FROM assignments WHERE lower(title) LIKE ? ORDER BY id DESC LIMIT 1')
          .get(`%${q.toLowerCase()}%`);
      }
      if (!row) {
        const course = await findCourseByQuery(q);
        if (course) {
          row = await db.prepare("SELECT * FROM assignments WHERE course_id = ? AND status != 'completed' ORDER BY due_date ASC LIMIT 1")
            .get(course.id);
        }
      }
      if (!row) {
        return { ok: false, error: `No assignment matching "${q}" was found.` };
      }
      await db.prepare('UPDATE assignments SET status = ? WHERE id = ?').run(args.status, row.id);
      return {
        ok: true,
        summary: `Updated "${row.title}" to ${args.status}`,
        actionBadge: `Marked "${row.title}" ${args.status}`,
        data: { id: row.id, title: row.title, status: args.status },
      };
    }

    case 'get_timetable': {
      const rawDay = (args.day || 'today').trim().toLowerCase();
      let filterDay = null;
      if (rawDay === 'today') filterDay = getTodayDayName(0);
      else if (rawDay === 'tomorrow') filterDay = getTodayDayName(1);
      else if (FULL_DAY_MAP[rawDay]) filterDay = FULL_DAY_MAP[rawDay];

      let rows;
      if (filterDay && rawDay !== 'all') {
        rows = await db.prepare(`
          SELECT t.*, c.code, c.name as course_name, c.color
          FROM timetable t
          JOIN courses c ON t.course_id = c.id
          WHERE t.day_of_week = ?
          ORDER BY t.start_time ASC
        `).all(filterDay);
      } else {
        rows = await db.prepare(`
          SELECT t.*, c.code, c.name as course_name, c.color
          FROM timetable t
          JOIN courses c ON t.course_id = c.id
          ORDER BY CASE t.day_of_week
            WHEN 'Mon' THEN 1 WHEN 'Tue' THEN 2 WHEN 'Wed' THEN 3
            WHEN 'Thu' THEN 4 WHEN 'Fri' THEN 5 WHEN 'Sat' THEN 6 ELSE 7 END,
            t.start_time ASC
        `).all();
      }
      return {
        ok: true,
        summary: `Fetched ${rows.length} class slot(s)${filterDay ? ` for ${filterDay}` : ''}`,
        data: { day: filterDay || 'All Week', slots: rows },
      };
    }

    case 'add_timetable_slot': {
      const course = await findCourseByQuery(args.course_query);
      if (!course) return { ok: false, error: `Course "${args.course_query}" not found.` };
      const day = FULL_DAY_MAP[String(args.day_of_week).toLowerCase()] || 'Mon';
      const start = args.start_time || '10:00';
      const end = args.end_time || `${String(Number(start.split(':')[0]) + 1).padStart(2, '0')}:${start.split(':')[1] || '00'}`;
      const info = await db.prepare(`
        INSERT INTO timetable (course_id, day_of_week, start_time, end_time, room, session_type)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(course.id, day, start, end, args.room || 'TBA', args.session_type || 'Lecture');
      return {
        ok: true,
        summary: `Added ${course.code} on ${day} at ${start}`,
        actionBadge: `Added ${course.code} (${day} ${start})`,
        data: { id: Number(info.lastInsertRowid), course: course.code, day, start, end },
      };
    }

    case 'list_events': {
      const events = await db.prepare('SELECT * FROM events ORDER BY event_date ASC').all();
      return { ok: true, summary: `Found ${events.length} campus event(s)`, data: events };
    }

    case 'add_event': {
      const eventDate = resolveNaturalDate(args.event_date);
      const category = ['club', 'hackathon', 'workshop', 'exam', 'personal'].includes(args.category)
        ? args.category
        : 'club';
      const info = await db.prepare(`
        INSERT INTO events (title, category, event_date, event_time, location, rsvp_status, description, created_via)
        VALUES (?, ?, ?, ?, ?, 'going', ?, ?)
      `).run(args.title, category, eventDate, args.event_time || '17:00', args.location || 'Main Campus', args.description || '', source);
      return {
        ok: true,
        summary: `Added event "${args.title}" on ${eventDate}`,
        actionBadge: `Added event: ${args.title}`,
        data: { id: Number(info.lastInsertRowid), title: args.title, event_date: eventDate, category },
      };
    }

    case 'list_notes': {
      const q = (args.query || '').trim().toLowerCase();
      let notes = await db.prepare(`
        SELECT n.*, c.code as course_code, c.name as course_name
        FROM notes n
        LEFT JOIN courses c ON n.course_id = c.id
        ORDER BY n.updated_at DESC
      `).all();
      if (q) {
        notes = notes.filter((n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          (n.course_name || '').toLowerCase().includes(q) ||
          (n.course_code || '').toLowerCase().includes(q) ||
          n.tags.toLowerCase().includes(q)
        );
      }
      return { ok: true, summary: `Found ${notes.length} note(s)`, data: notes };
    }

    case 'create_note': {
      const course = args.course_query ? await findCourseByQuery(args.course_query) : null;
      const summary = args.content.length > 140 ? `${args.content.slice(0, 137)}...` : args.content;
      const moduleNo = Number(args.module) > 0 ? Number(args.module) : null;
      const info = await db.prepare(`
        INSERT INTO notes (course_id, title, content, tags, ai_summary, created_via, module)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(course?.id ?? null, args.title, args.content, args.tags || '', summary, source, moduleNo);
      return {
        ok: true,
        summary: `Saved note "${args.title}"`,
        actionBadge: `Saved note: ${args.title}`,
        data: { id: Number(info.lastInsertRowid), title: args.title, course: course?.code || 'General', module: moduleNo },
      };
    }

    case 'generate_study_plan': {
      const hours = Math.max(1, Number(args.hours_available) || 4);
      const pending = await db.prepare(`
        SELECT a.*, c.code as course_code, c.name as course_name
        FROM assignments a
        LEFT JOIN courses c ON a.course_id = c.id
        WHERE a.status != 'completed'
        ORDER BY CASE a.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, a.due_date ASC
        LIMIT 4
      `).all();
      const courses = (await db.prepare('SELECT * FROM courses').all()).map((c) => ({
        ...c,
        ...computeAttendanceStats(c.attended_classes, c.total_classes, targetPct),
      }));
      const lowCourses = courses.filter((c) => c.percentage < targetPct);

      const blocks = [];
      let remaining = hours;
      for (const task of pending) {
        if (remaining <= 0) break;
        const alloc = remaining >= 1.5 ? 1.5 : remaining;
        blocks.push({
          duration_hours: alloc,
          focus: `${task.course_code || 'General'}: ${task.title}`,
          reason: `${task.priority.toUpperCase()} priority • due ${task.due_date}`,
        });
        remaining -= alloc;
      }
      if (remaining > 0 && lowCourses.length > 0) {
        blocks.push({
          duration_hours: remaining,
          focus: `Catch up on ${lowCourses.map((c) => c.code).join(', ')} notes`,
          reason: `Attendance below ${targetPct}%`,
        });
      }
      return {
        ok: true,
        summary: `Built ${hours}h study plan with ${blocks.length} focus blocks`,
        actionBadge: `Generated ${hours}h study plan`,
        data: { hours_available: hours, blocks, lowCourses },
      };
    }

    case 'calculate_gpa': {
      const courses = await db.prepare('SELECT * FROM courses WHERE grade_points IS NOT NULL').all();
      let totalCredits = 0;
      let weighted = 0;
      for (const c of courses) {
        totalCredits += c.credits;
        weighted += c.credits * c.grade_points;
      }
      const gpa = totalCredits > 0 ? Math.round((weighted / totalCredits) * 100) / 100 : 0;
      return {
        ok: true,
        summary: `Calculated GPA: ${gpa} / 10.0 across ${totalCredits} credits`,
        data: { gpa, totalCredits, courses: courses.map((c) => ({ code: c.code, name: c.name, credits: c.credits, grade_points: c.grade_points })) },
      };
    }

    case 'check_exam_readiness': {
      const days = Math.max(1, Number(args.days) || 7);
      const alerts = await getMaterialAlerts(days);
      const upcoming = await db.prepare(`
        SELECT a.title, a.due_date, c.code AS course_code, c.name AS course_name
        FROM assignments a LEFT JOIN courses c ON a.course_id = c.id
        WHERE a.type = 'exam' AND a.status != 'completed' AND a.due_date >= ? AND a.due_date <= to_char(?::date + ?::int, 'YYYY-MM-DD')
        ORDER BY a.due_date ASC
      `).all(localISODate(), localISODate(), days);
      return {
        ok: true,
        summary: alerts.length ? `${alerts.length} upcoming exam(s) have no study material` : 'All upcoming exams have study material',
        data: { days, upcomingExams: upcoming, missingMaterial: alerts },
      };
    }

    case 'generate_question_bank': {
      const course = await findCourseByQuery(args.course_query);
      if (!course) return { ok: false, error: `Could not find a course matching \"${args.course_query}\".` };
      const notes = await db.prepare('SELECT * FROM notes WHERE course_id = ? ORDER BY id ASC').all(course.id);
      if (!notes.length) {
        return {
          ok: false,
          noMaterial: true,
          error: `No study material saved for ${course.code} ${course.name}. Ask the student to send the notes (e.g. \"DSA Module 1: ...\").`,
          data: { course: `${course.code} ${course.name}` },
        };
      }
      const available = [...new Set(notes.map(detectModule).filter(Boolean))].sort((a, b) => a - b);
      const wanted = parseModuleRange(args.modules, available);
      const bank = buildQuestionBank(course, notes, wanted);
      if (!bank.modules.length) {
        return {
          ok: false,
          noMaterial: true,
          error: `No material found for the requested module(s) of ${course.code}. Modules with notes: ${available.join(', ') || 'none numbered'}.`,
          data: { course: `${course.code} ${course.name}`, availableModules: available },
        };
      }
      return {
        ok: true,
        summary: `Built question bank for ${course.code} (${bank.modules.length} module(s))`,
        actionBadge: `Question bank: ${course.code} (${bank.modules.length} modules)`,
        data: { ...bank, formatted: formatQuestionBank(bank, { whatsapp: context.channel === 'whatsapp' }) },
      };
    }

    case 'list_marks': {
      let marks = await getMarksForStudent(1);
      if (args.course_query) {
        const course = await findCourseByQuery(args.course_query);
        if (course) marks = marks.filter((m) => m.course_id === course.id);
      }
      return { ok: true, summary: `Found ${marks.length} graded item(s)`, data: marks };
    }

    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}
