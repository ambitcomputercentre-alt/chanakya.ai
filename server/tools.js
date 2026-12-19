import { db } from './db.js';
import { getStudentProfile } from './accounts.js';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_DAY_MAP = {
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
    return d.toISOString().slice(0, 10);
  }
  const s = String(raw).trim().toLowerCase();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const now = new Date();
  if (s === 'today') return now.toISOString().slice(0, 10);
  if (s === 'tomorrow' || s === 'tmrw') {
    now.setDate(now.getDate() + 1);
    return now.toISOString().slice(0, 10);
  }
  const inDaysMatch = s.match(/in\s+(\d+)\s+days?/);
  if (inDaysMatch) {
    now.setDate(now.getDate() + Number(inDaysMatch[1]));
    return now.toISOString().slice(0, 10);
  }

  for (const [key, dayShort] of Object.entries(FULL_DAY_MAP)) {
    if (s.includes(key)) {
      const targetIdx = DAY_NAMES.indexOf(dayShort);
      let diff = (targetIdx - now.getDay() + 7) % 7;
      if (diff === 0 || s.includes('next')) diff += 7;
      now.setDate(now.getDate() + diff);
      return now.toISOString().slice(0, 10);
    }
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    if (d.getFullYear() < 2020) d.setFullYear(now.getFullYear());
    return d.toISOString().slice(0, 10);
  }

  now.setDate(now.getDate() + 3);
  return now.toISOString().slice(0, 10);
}

export function findCourseByQuery(query, userId) {
  if (!query || !userId) return null;
  const q = String(query).trim().toLowerCase();
  const courses = db.prepare('SELECT * FROM courses WHERE owner_id = ?').all(userId);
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
];

export function executeTool(name, args = {}, context = { channel: 'web' }) {
  const uid = context.userId;
  if (!uid) return { ok: false, error: 'No signed-in student for this request.' };
  const source = context.channel === 'whatsapp' ? 'whatsapp' : 'ai';
  const profile = getStudentProfile(uid);
  if (!profile) return { ok: false, error: 'This account has no student profile.' };
  const targetPct = profile.attendance_target ?? 75;

  switch (name) {
    case 'get_student_overview': {
      const todayDay = getTodayDayName(0);
      const todayClasses = db.prepare(`
        SELECT t.*, c.code, c.name as course_name
        FROM timetable t
        JOIN courses c ON t.course_id = c.id
        WHERE t.owner_id = ? AND t.day_of_week = ?
        ORDER BY t.start_time ASC
      `).all(uid, todayDay);

      const pendingAssignments = db.prepare(`
        SELECT a.*, c.code as course_code, c.name as course_name
        FROM assignments a
        LEFT JOIN courses c ON a.course_id = c.id
        WHERE a.owner_id = ? AND a.status != 'completed'
        ORDER BY a.due_date ASC
      `).all(uid);

      const courses = db.prepare('SELECT * FROM courses WHERE owner_id = ?').all(uid).map((c) => ({
        ...c,
        ...computeAttendanceStats(c.attended_classes, c.total_classes, targetPct),
      }));
      const lowAttendance = courses.filter((c) => c.percentage < targetPct);
      const events = db.prepare('SELECT * FROM events WHERE owner_id = ? ORDER BY event_date ASC LIMIT 5').all(uid);

      return {
        ok: true,
        summary: `Overview fetched (${todayClasses.length} classes today, ${pendingAssignments.length} pending tasks)`,
        data: { profile, todayDay, todayClasses, pendingAssignments, lowAttendance, courses, events },
      };
    }

    case 'list_courses': {
      const courses = db.prepare('SELECT * FROM courses WHERE owner_id = ? ORDER BY code ASC').all(uid).map((c) => ({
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
      const info = db.prepare(`
        INSERT INTO courses (owner_id, code, name, professor, credits, color, attended_classes, total_classes, syllabus_summary)
        VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)
      `).run(uid, code, args.name, args.professor || 'TBA', Number(args.credits) || 3, color, args.syllabus_summary || '');
      return {
        ok: true,
        summary: `Added course ${code} — ${args.name}`,
        actionBadge: `Added course ${code}`,
        data: { id: Number(info.lastInsertRowid), code, name: args.name },
      };
    }

    case 'mark_attendance': {
      const course = findCourseByQuery(args.course_query, uid);
      if (!course) {
        return { ok: false, error: `Could not find a course matching "${args.course_query}".` };
      }
      const count = Math.max(1, Number(args.count) || 1);
      const attendedInc = args.attended ? count : 0;
      const newAttended = course.attended_classes + attendedInc;
      const newTotal = course.total_classes + count;

      db.prepare('UPDATE courses SET attended_classes = ?, total_classes = ? WHERE id = ? AND owner_id = ?')
        .run(newAttended, newTotal, course.id, uid);

      const stats = computeAttendanceStats(newAttended, newTotal, targetPct);
      const verb = args.attended ? 'Attended' : 'Missed';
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
        WHERE a.owner_id = ?
      `;
      const params = [uid];
      if (args.status && args.status !== 'all') {
        sql += ' AND a.status = ?';
        params.push(args.status);
      }
      if (args.course_query) {
        const course = findCourseByQuery(args.course_query, uid);
        if (course) {
          sql += ' AND a.course_id = ?';
          params.push(course.id);
        }
      }
      sql += ' ORDER BY a.due_date ASC';
      const items = db.prepare(sql).all(...params);
      return {
        ok: true,
        summary: `Found ${items.length} assignment(s)`,
        data: items,
      };
    }

    case 'add_assignment': {
      const course = args.course_query ? findCourseByQuery(args.course_query, uid) : null;
      const dueDate = resolveNaturalDate(args.due_date);
      const type = ['assignment', 'exam', 'project', 'lab'].includes(args.type) ? args.type : 'assignment';
      const priority = ['high', 'medium', 'low'].includes(args.priority) ? args.priority : 'medium';

      const info = db.prepare(`
        INSERT INTO assignments (owner_id, course_id, title, type, due_date, priority, status, notes, created_via)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(uid, course?.id ?? null, args.title, type, dueDate, priority, args.notes || '', source);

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
        row = db.prepare('SELECT * FROM assignments WHERE id = ? AND owner_id = ?').get(Number(q), uid);
      }
      if (!row) {
        row = db.prepare('SELECT * FROM assignments WHERE owner_id = ? AND lower(title) LIKE ? ORDER BY id DESC LIMIT 1')
          .get(uid, `%${q.toLowerCase()}%`);
      }
      if (!row) {
        const course = findCourseByQuery(q, uid);
        if (course) {
          row = db.prepare("SELECT * FROM assignments WHERE owner_id = ? AND course_id = ? AND status != 'completed' ORDER BY due_date ASC LIMIT 1")
            .get(uid, course.id);
        }
      }
      if (!row) {
        return { ok: false, error: `No assignment matching "${q}" was found.` };
      }
      db.prepare('UPDATE assignments SET status = ? WHERE id = ? AND owner_id = ?').run(args.status, row.id, uid);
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
        rows = db.prepare(`
          SELECT t.*, c.code, c.name as course_name, c.color
          FROM timetable t
          JOIN courses c ON t.course_id = c.id
          WHERE t.owner_id = ? AND t.day_of_week = ?
          ORDER BY t.start_time ASC
        `).all(uid, filterDay);
      } else {
        rows = db.prepare(`
          SELECT t.*, c.code, c.name as course_name, c.color
          FROM timetable t
          JOIN courses c ON t.course_id = c.id
          WHERE t.owner_id = ?
          ORDER BY CASE t.day_of_week
            WHEN 'Mon' THEN 1 WHEN 'Tue' THEN 2 WHEN 'Wed' THEN 3
            WHEN 'Thu' THEN 4 WHEN 'Fri' THEN 5 WHEN 'Sat' THEN 6 ELSE 7 END,
            t.start_time ASC
        `).all(uid);
      }
      return {
        ok: true,
        summary: `Fetched ${rows.length} class slot(s)${filterDay ? ` for ${filterDay}` : ''}`,
        data: { day: filterDay || 'All Week', slots: rows },
      };
    }

    case 'add_timetable_slot': {
      const course = findCourseByQuery(args.course_query, uid);
      if (!course) return { ok: false, error: `Course "${args.course_query}" not found.` };
      const day = FULL_DAY_MAP[String(args.day_of_week).toLowerCase()] || 'Mon';
      const start = args.start_time || '10:00';
      const end = args.end_time || `${String(Number(start.split(':')[0]) + 1).padStart(2, '0')}:${start.split(':')[1] || '00'}`;
      const info = db.prepare(`
        INSERT INTO timetable (owner_id, course_id, day_of_week, start_time, end_time, room, session_type)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(uid, course.id, day, start, end, args.room || 'TBA', args.session_type || 'Lecture');
      return {
        ok: true,
        summary: `Added ${course.code} on ${day} at ${start}`,
        actionBadge: `Added ${course.code} (${day} ${start})`,
        data: { id: Number(info.lastInsertRowid), course: course.code, day, start, end },
      };
    }

    case 'list_events': {
      const events = db.prepare('SELECT * FROM events WHERE owner_id = ? ORDER BY event_date ASC').all(uid);
      return { ok: true, summary: `Found ${events.length} campus event(s)`, data: events };
    }

    case 'add_event': {
      const eventDate = resolveNaturalDate(args.event_date);
      const category = ['club', 'hackathon', 'workshop', 'exam', 'personal'].includes(args.category)
        ? args.category
        : 'club';
      const info = db.prepare(`
        INSERT INTO events (owner_id, title, category, event_date, event_time, location, rsvp_status, description, created_via)
        VALUES (?, ?, ?, ?, ?, ?, 'going', ?, ?)
      `).run(uid, args.title, category, eventDate, args.event_time || '17:00', args.location || 'Main Campus', args.description || '', source);
      return {
        ok: true,
        summary: `Added event "${args.title}" on ${eventDate}`,
        actionBadge: `Added event: ${args.title}`,
        data: { id: Number(info.lastInsertRowid), title: args.title, event_date: eventDate, category },
      };
    }

    case 'list_notes': {
      const q = (args.query || '').trim().toLowerCase();
      let notes = db.prepare(`
        SELECT n.*, c.code as course_code, c.name as course_name
        FROM notes n
        LEFT JOIN courses c ON n.course_id = c.id
        WHERE n.owner_id = ?
        ORDER BY n.updated_at DESC
      `).all(uid);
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
      const course = args.course_query ? findCourseByQuery(args.course_query, uid) : null;
      const summary = args.content.length > 140 ? `${args.content.slice(0, 137)}...` : args.content;
      const info = db.prepare(`
        INSERT INTO notes (owner_id, course_id, title, content, tags, ai_summary, created_via)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(uid, course?.id ?? null, args.title, args.content, args.tags || '', summary, source);
      return {
        ok: true,
        summary: `Saved note "${args.title}"`,
        actionBadge: `Saved note: ${args.title}`,
        data: { id: Number(info.lastInsertRowid), title: args.title, course: course?.code || 'General' },
      };
    }

    case 'generate_study_plan': {
      const hours = Math.max(1, Number(args.hours_available) || 4);
      const pending = db.prepare(`
        SELECT a.*, c.code as course_code, c.name as course_name
        FROM assignments a
        LEFT JOIN courses c ON a.course_id = c.id
        WHERE a.owner_id = ? AND a.status != 'completed'
        ORDER BY CASE a.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, a.due_date ASC
        LIMIT 4
      `).all(uid);
      const courses = db.prepare('SELECT * FROM courses WHERE owner_id = ?').all(uid).map((c) => ({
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
      const courses = db.prepare('SELECT * FROM courses WHERE owner_id = ? AND grade_points IS NOT NULL').all(uid);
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

    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}
