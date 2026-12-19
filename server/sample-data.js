import { db, withTransaction } from './db.js';

function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Fills one student's account with example courses, deadlines, timetable, events and notes
// so they can try the app. It only runs on an empty account, so it never overwrites real data.
export function seedSampleData(userId) {
  const hasCourses = db.prepare('SELECT 1 AS x FROM courses WHERE owner_id = ? LIMIT 1').get(userId);
  if (hasCourses) return { seeded: false };

  withTransaction(() => {
    const insertCourse = db.prepare(`
      INSERT INTO courses (owner_id, code, name, professor, credits, color, attended_classes, total_classes, grade_points, syllabus_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const course = (...args) => Number(insertCourse.run(userId, ...args).lastInsertRowid);

    const cs301 = course('CS301', 'Operating Systems', 'Dr. Priya Nair', 4, '#4f46e5', 22, 26, 9.0,
      'Process scheduling, CPU synchronization, deadlocks, virtual memory, paging, and file systems.');
    const cs302 = course('CS302', 'Database Management Systems', 'Prof. R. Kulkarni', 4, '#0ea5e9', 18, 25, 8.5,
      'ER modeling, relational algebra, SQL optimization, B+ trees, ACID transactions, and concurrency control.');
    const cs303 = course('CS303', 'Data Structures & Algorithms', 'Dr. Meera Sen', 4, '#10b981', 25, 27, 9.5,
      'Graphs, Dijkstra & Bellman-Ford, dynamic programming, greedy algorithms, segment trees, and NP-completeness.');
    const cs304 = course('CS304', 'Computer Networks', 'Prof. Vikram Rao', 3, '#f59e0b', 14, 20, 8.0,
      'OSI & TCP/IP stack, subnetting, routing protocols (OSPF, BGP), congestion control, and HTTP/DNS.');
    const ma301 = course('MA301', 'Probability & Statistics', 'Dr. Ananya Roy', 3, '#ec4899', 19, 22, 8.8,
      'Random variables, Bayes theorem, distributions, hypothesis testing, and regression analysis.');

    const insertAssign = db.prepare(`
      INSERT INTO assignments (owner_id, course_id, title, type, due_date, priority, status, notes, created_via)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAssign.run(userId, cs301, 'CPU Scheduling Simulator (Round Robin & SJF)', 'assignment', dateOffset(1), 'high', 'in_progress', 'Implement in C++ and plot turnaround vs burst time.', 'web');
    insertAssign.run(userId, cs302, 'Normalization & B+ Tree Indexing Lab', 'lab', dateOffset(2), 'high', 'pending', 'Submit ER diagram + SQL script on portal.', 'whatsapp');
    insertAssign.run(userId, cs303, 'Dynamic Programming Problem Set #4', 'assignment', dateOffset(4), 'medium', 'pending', 'Focus on knapsack variants and LCS.', 'web');
    insertAssign.run(userId, cs304, 'Mid-Semester Exam: TCP/IP & Routing', 'exam', dateOffset(6), 'high', 'pending', 'Chapters 1 to 4 + subnetting numericals.', 'web');
    insertAssign.run(userId, ma301, 'Hypothesis Testing Case Study', 'project', dateOffset(-1), 'low', 'completed', 'Submitted PDF with R plots.', 'web');

    const insertSlot = db.prepare(`
      INSERT INTO timetable (owner_id, course_id, day_of_week, start_time, end_time, room, session_type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const slots = [
      [cs301, 'Mon', '09:00', '10:00', 'LH-201', 'Lecture'],
      [cs302, 'Mon', '10:15', '11:15', 'LH-104', 'Lecture'],
      [cs303, 'Mon', '14:00', '16:00', 'CS-Lab 2', 'Lab'],
      [cs304, 'Tue', '09:30', '10:30', 'LH-302', 'Lecture'],
      [ma301, 'Tue', '11:00', '12:00', 'LH-108', 'Lecture'],
      [cs301, 'Wed', '09:00', '10:00', 'LH-201', 'Lecture'],
      [cs303, 'Wed', '10:15', '11:15', 'LH-205', 'Lecture'],
      [cs302, 'Wed', '14:00', '16:00', 'DB-Lab 1', 'Lab'],
      [cs304, 'Thu', '09:30', '10:30', 'LH-302', 'Lecture'],
      [cs301, 'Thu', '11:00', '12:00', 'LH-201', 'Tutorial'],
      [ma301, 'Fri', '09:00', '10:00', 'LH-108', 'Lecture'],
      [cs303, 'Fri', '10:15', '11:15', 'LH-205', 'Lecture'],
      [cs302, 'Fri', '11:30', '12:30', 'LH-104', 'Lecture'],
      [cs304, 'Sat', '10:00', '11:30', 'Net-Lab', 'Lab'],
    ];
    for (const s of slots) insertSlot.run(userId, ...s);

    const insertEvent = db.prepare(`
      INSERT INTO events (owner_id, title, category, event_date, event_time, location, rsvp_status, description, created_via)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertEvent.run(userId, 'BuildWithAI Campus Hackathon', 'hackathon', dateOffset(5), '09:00', 'Innovation Center', 'going', '24-hour AI product hackathon. Team registration closes soon.', 'web');
    insertEvent.run(userId, 'ACM Competitive Coding Meetup', 'club', dateOffset(2), '17:30', 'Seminar Hall B', 'going', 'Graph algorithms & Codeforces round discussion.', 'whatsapp');
    insertEvent.run(userId, 'Cloud & DevOps Hands-on Workshop', 'workshop', dateOffset(8), '15:00', 'Auditorium 2', 'interested', 'Docker, Kubernetes, and CI/CD pipelines for student projects.', 'web');

    const insertNote = db.prepare(`
      INSERT INTO notes (owner_id, course_id, title, content, tags, ai_summary, created_via)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertNote.run(userId, cs301, "Deadlock Conditions & Banker's Algorithm",
      "Four Coffman conditions for deadlock: 1) Mutual Exclusion, 2) Hold and Wait, 3) No Preemption, 4) Circular Wait. Banker's Algorithm checks if a resource allocation leaves the system in a safe state using Need = Max - Allocation.",
      'os,deadlock,midsem',
      "Deadlocks require all 4 Coffman conditions simultaneously; Banker's Algorithm prevents unsafe allocation states.", 'web');
    insertNote.run(userId, cs302, 'ACID Properties Quick Revision',
      'Atomicity (all or nothing via undo/redo logs), Consistency (valid state transitions), Isolation (serializability via 2PL or MVCC), Durability (WAL persisted to non-volatile storage).',
      'dbms,transactions,sql',
      'ACID ensures reliable transactions through logging (A/D), concurrency control like 2PL/MVCC (I), and integrity constraints (C).', 'whatsapp');
  });
  return { seeded: true };
}
