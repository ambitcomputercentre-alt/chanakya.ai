import { db, getSetting } from './db.js';
import { TOOL_DECLARATIONS, executeTool, findCourseByQuery } from './tools.js';
import { splitModules } from './question-bank.js';

function buildSystemPrompt(channel, profile) {
  const today = new Date().toISOString().slice(0, 10);
  const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()];
  const channelNote =
    channel === 'whatsapp'
      ? 'You are replying inside WhatsApp (like Meta AI in WhatsApp). Keep responses concise, structured with clean bullet points, friendly, and easy to read on a phone screen. Always confirm database updates you made.'
      : 'You are replying inside the StudyMate.ai web app. Be clear, structured, encouraging, and confirm every action you took in the student workspace.';

  return `You are StudyMate AI, the unified personal college assistant for ${profile?.name || 'the student'} (${profile?.major || 'CS'}, ${profile?.semester || ''}, ${profile?.college || ''}).
Today is ${weekday}, ${today}. Target attendance: ${profile?.attendance_target || 75}%.

You directly manage the student's entire college workspace: courses, attendance, assignments & exams, weekly timetable, campus events/clubs, study notes, GPA, and study planning.
ALWAYS use your tools to read real data or perform updates before answering — never invent classes, deadlines, attendance numbers, or marks.
When a student says they attended or missed a class, call mark_attendance so it shows on their dashboard.
Before or when discussing exams, call check_exam_readiness; if a subject has no study material, say so plainly and ask the student to send their notes.
When the student sends study material (modules/units), save it with create_note using the module number. When they ask for a question bank or important questions, call generate_question_bank and reply with the final bank grouped by module with 2/5/10 mark questions.
Marks come only from staff uploads — read them with list_marks and never guess them.
${channelNote}`;
}

async function runGeminiLoop(apiKey, model, systemPrompt, history, userMessage, context) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = history.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));
  contents.push({ role: 'user', parts: [{ text: userMessage }] });

  const tools = [{ functionDeclarations: TOOL_DECLARATIONS }];
  const actionsTaken = [];
  const toolResults = [];

  for (let step = 0; step < 5; step++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        tools,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 200)}`);
    }

    const data = await res.json();
    const candidate = data.candidates?.[0]?.content;
    if (!candidate?.parts?.length) break;

    contents.push(candidate);

    const fnCalls = candidate.parts.filter((p) => p.functionCall);
    if (!fnCalls.length) {
      const text = candidate.parts.map((p) => p.text || '').join('').trim();
      return { reply: text || 'Done!', actionsTaken, toolResults, providerUsed: `gemini:${model}` };
    }

    const responseParts = [];
    for (const part of fnCalls) {
      const { name, args } = part.functionCall;
      const result = await executeTool(name, args || {}, context);
      toolResults.push({ tool: name, args, result });
      if (result.actionBadge) actionsTaken.push(result.actionBadge);
      responseParts.push({
        functionResponse: {
          name,
          response: result,
        },
      });
    }
    contents.push({ role: 'user', parts: responseParts });
  }

  return { reply: 'Completed your request!', actionsTaken, toolResults, providerUsed: `gemini:${model}` };
}

async function runOpenAILoop(apiKey, baseUrl, model, systemPrompt, history, userMessage, context) {
  const url = `${(baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userMessage },
  ];

  const tools = TOOL_DECLARATIONS.map((fn) => ({
    type: 'function',
    function: fn,
  }));

  const actionsTaken = [];
  const toolResults = [];

  for (let step = 0; step < 5; step++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        messages,
        tools,
        tool_choice: 'auto',
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API ${res.status}: ${errText.slice(0, 200)}`);
    }

    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    if (!msg) break;
    messages.push(msg);

    if (!msg.tool_calls?.length) {
      return {
        reply: (msg.content || 'Done!').trim(),
        actionsTaken,
        toolResults,
        providerUsed: `openai:${model || 'gpt-4o-mini'}`,
      };
    }

    for (const tc of msg.tool_calls) {
      const name = tc.function.name;
      let args = {};
      try {
        args = JSON.parse(tc.function.arguments || '{}');
      } catch {
        args = {};
      }
      const result = await executeTool(name, args, context);
      toolResults.push({ tool: name, args, result });
      if (result.actionBadge) actionsTaken.push(result.actionBadge);
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(result),
      });
    }
  }

  return { reply: 'Completed your request!', actionsTaken, toolResults, providerUsed: `openai:${model}` };
}

async function extractCourseHint(text) {
  const known = ['operating systems', 'database management', 'data structures', 'computer networks', 'probability', 'os', 'dbms', 'dsa', 'cn', 'math', 'prob', 'cs301', 'cs302', 'cs303', 'cs304', 'ma301'];
  const lower = text.toLowerCase();
  for (const k of known) {
    const regex = new RegExp(`\\b${k}\\b`, 'i');
    if (regex.test(lower)) {
      const c = await findCourseByQuery(k);
      if (c) return c;
    }
  }
  const courses = await db.prepare('SELECT * FROM courses').all();
  for (const c of courses) {
    if (lower.includes(c.code.toLowerCase()) || lower.includes(c.name.toLowerCase())) {
      return c;
    }
  }
  return null;
}

function extractDueHint(text) {
  const lower = text.toLowerCase();
  if (lower.includes('today')) return 'today';
  if (lower.includes('tomorrow') || lower.includes('tmrw')) return 'tomorrow';
  const inDays = lower.match(/in\s+\d+\s+days?/);
  if (inDays) return inDays[0];
  const dayMatch = lower.match(/(next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b/);
  if (dayMatch) return dayMatch[0];
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso) return iso[0];
  const monDay = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b/i);
  if (monDay) return monDay[0];
  return 'in 3 days';
}

export async function runBuiltInSmartAgent(message, context) {
  const text = message.trim();
  const lower = text.toLowerCase();
  const actionsTaken = [];
  const toolResults = [];

  const track = async (name, args) => {
    const res = await executeTool(name, args, context);
    toolResults.push({ tool: name, args, result: res });
    if (res.actionBadge) actionsTaken.push(res.actionBadge);
    return res;
  };

  // 0a. Student sends study material for one or more modules ("DSA Module 1: ... Module 2: ...")
  if (/\b(module|unit)\s*\d+/i.test(lower) && !/\b(question\s*bank|important\s+questions|practice\s+questions)\b/i.test(lower)) {
    const course = await extractCourseHint(text);
    const parts = splitModules(text).filter((p) => p.content.length >= 25);
    if (course && parts.length) {
      for (const p of parts) {
        await track('create_note', {
          title: `${course.code} — Module ${p.module}`,
          content: p.content,
          course_query: course.code,
          tags: `${course.code.toLowerCase()},module-${p.module}`,
          module: p.module,
        });
      }
      const mods = parts.map((p) => p.module).join(', ');
      return {
        reply: `Saved your *${course.code}* study material for module(s) *${mods}* to the Notes Vault.\nSay _"Make a question bank for ${course.name} modules ${parts[0].module}-${parts[parts.length - 1].module}"_ whenever you're ready.`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
  }

  // 0b. Question bank
  if (/\b(question\s*bank|important\s+questions|practice\s+questions|expected\s+questions)\b/i.test(lower)) {
    const course = await extractCourseHint(text);
    if (!course) {
      const list = await track('list_courses', {});
      return {
        reply: `Which subject should I build the question bank for? Your courses: ${list.data.courses.map((c) => `${c.code} (${c.name})`).join(', ')}.`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
    const res = await track('generate_question_bank', { course_query: course.code, modules: text });
    if (!res.ok) {
      return {
        reply: `📚 I don't have study material for *${course.code} — ${course.name}* yet, so I can't build a question bank.\nPlease send your notes here, one module at a time, like:\n_"${course.code} Module 1: <paste notes>"_\nThen ask me again.`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
    return { reply: res.data.formatted, actionsTaken, toolResults, providerUsed: 'studymate-local-agent' };
  }

  // 0c. Exam readiness / missing study material
  if (/\b(study\s+material|exam\s+(readiness|prep|preparation)|am\s+i\s+ready|ready\s+for\s+(the\s+)?exam|missing\s+(notes|material)|do\s+i\s+have\s+(the\s+)?notes)\b/i.test(lower)) {
    const res = await track('check_exam_readiness', { days: 14 });
    const lines = [];
    for (const a of res.data.missingMaterial) {
      lines.push(`• *${a.course_code} — ${a.course_name}*: ${a.title} in *${a.daysLeft} day(s)* (${a.due_date}) — ❌ no study material`);
    }
    if (!res.data.upcomingExams.length) {
      return { reply: `No exams in the next 2 weeks. You're clear!`, actionsTaken, toolResults, providerUsed: 'studymate-local-agent' };
    }
    if (!lines.length) {
      return { reply: `✅ All your upcoming exams have study material saved. Want a question bank for any of them?`, actionsTaken, toolResults, providerUsed: 'studymate-local-agent' };
    }
    return {
      reply: `⚠️ You have exams coming up without study material:\n${lines.join('\n')}\n\nPlease arrange the notes and send them here (e.g. _"CN Module 1: ..."_). Once I have them I'll build a question bank for you.`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 0d. Marks uploaded by staff
  if (/\b(marks|scored|score|my\s+results?)\b/i.test(lower)) {
    const course = await extractCourseHint(text);
    const res = await track('list_marks', course ? { course_query: course.code } : {});
    if (!res.data.length) {
      return { reply: `No marks have been uploaded by your staff yet${course ? ` for ${course.code}` : ''}. I'll let you know as soon as they do.`, actionsTaken, toolResults, providerUsed: 'studymate-local-agent' };
    }
    const lines = res.data.map((m) => `• *${m.title}* (${m.course_code || 'General'}): *${m.marks_obtained}/${m.max_marks}*${m.feedback ? ` — _${m.feedback}_` : ''}`);
    return { reply: `Your marks from staff:\n${lines.join('\n')}`, actionsTaken, toolResults, providerUsed: 'studymate-local-agent' };
  }

  // 1. Mark attendance
  if (/\b(attend(ed)?|went to|present|miss(ed)?|bunk(ed)?|skip(ped)?|absent)\b/i.test(lower) && !lower.includes('how') && !lower.includes('status') && !lower.includes('can i')) {
    const course = await extractCourseHint(text);
    const attended = /\b(attend(ed)?|went to|present)\b/i.test(lower);
    const countMatch = lower.match(/\b(\d+)\s+(class|classes|lecture|lectures|lab|labs)\b/);
    const count = countMatch ? Number(countMatch[1]) : 1;

    if (!course) {
      const list = await track('list_courses', {});
      return {
        reply: `Which subject did you ${attended ? 'attend' : 'miss'}? Your courses are: ${list.data.courses.map((c) => `${c.code} (${c.name})`).join(', ')}.`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }

    const res = await track('mark_attendance', { course_query: course.code, attended, count });
    const d = res.data;
    if (res.alreadyLogged) {
      return {
        reply: `You've already logged *${d.code}* for today — it's on your dashboard (*${d.percentage}%*, ${d.attended}/${d.total}). No double counting!`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
    const advice =
      d.status === 'low'
        ? `Heads up: you need ${d.classesNeeded} consecutive class(es) to get back to 75%.`
        : d.canSkip > 0
          ? `You're safe — you can still skip up to ${d.canSkip} class(es).`
          : `You're right on the 75% border, so try not to miss the next class.`;
    return {
      reply: `${attended ? 'Marked attended' : 'Logged missed class'} for *${d.code} (${d.course})*.\n• Current attendance: *${d.percentage}%* (${d.attended}/${d.total})\n• ${advice}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 2. Complete / update assignment
  if (/\b(mark|set|update|finish(ed)?|complet(ed|e)?|done with|submitted)\b/i.test(lower) && /\b(done|completed|complete|finished|assignment|lab|project|task|report|simulator|problem)\b/i.test(lower)) {
    const cleaned = text
      .replace(/^(please\s+)?(mark|set|update|i\s+finished|i\s+completed|done\s+with)\s+/i, '')
      .replace(/\b(as\s+)?(done|completed|complete|finished|in progress)\b/gi, '')
      .replace(/\b(my|the|assignment|task)\b/gi, '')
      .trim();
    const status = lower.includes('in progress') ? 'in_progress' : 'completed';
    const res = await track('update_assignment_status', { query: cleaned || text, status });
    if (res.ok) {
      return {
        reply: `Updated *"${res.data.title}"* to *${res.data.status.replace('_', ' ')}*! Your dashboard has been refreshed.`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
  }

  // 3. Create note
  if (/\b(save|create|add|take|write)\s+(a\s+)?note\b|^note\s*:/i.test(lower)) {
    const course = await extractCourseHint(text);
    const colonIdx = text.indexOf(':');
    let title = course ? `${course.code} Quick Note` : 'Study Note';
    let content = text;
    if (colonIdx !== -1) {
      const before = text.slice(0, colonIdx).replace(/(save|create|add|take|write)\s+(a\s+)?note(\s+for|\s+on|\s+about)?/i, '').trim();
      if (before.length > 2) title = `${course ? course.code + ' — ' : ''}${before}`;
      content = text.slice(colonIdx + 1).trim();
    } else {
      content = text.replace(/^(please\s+)?(save|create|add|take|write)\s+(a\s+)?note(\s+for|\s+on|\s+about)?/i, '').trim();
      title = content.slice(0, 42) + (content.length > 42 ? '...' : '');
    }
    const res = await track('create_note', {
      title,
      content: content || title,
      course_query: course?.code,
      tags: course ? course.code.toLowerCase() : 'quick-note',
    });
    return {
      reply: `Saved your note to the Notes Vault:\n• *${res.data.title}* (${res.data.course})`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 4. Add event
  if (/\b(add|create|schedule)\b/i.test(lower) && /\b(event|hackathon|workshop|meetup|club|fest|seminar)\b/i.test(lower)) {
    const category = lower.includes('hackathon')
      ? 'hackathon'
      : lower.includes('workshop')
        ? 'workshop'
        : lower.includes('club') || lower.includes('meetup')
          ? 'club'
          : 'club';
    const eventDate = extractDueHint(text);
    const locMatch = text.match(/\b(?:at|in)\s+([A-Z][A-Za-z0-9\s-]{2,30})/);
    const title = text
      .replace(/^(please\s+)?(add|create|schedule)\s+(an?\s+)?/i, '')
      .replace(/\b(on|due|for)\s+(today|tomorrow|next\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2}|[a-z]{3,9}\s+\d{1,2})\b/gi, '')
      .replace(/\b(?:at|in)\s+[A-Z][A-Za-z0-9\s-]{2,30}/g, '')
      .trim();
    const res = await track('add_event', {
      title: title || 'Campus Event',
      category,
      event_date: eventDate,
      location: locMatch ? locMatch[1].trim() : 'Main Campus',
    });
    return {
      reply: `Added campus event *${res.data.title}* (${res.data.category}) on *${res.data.event_date}*!`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 5. Add course
  if (/\b(add|create|enroll)\s+(a\s+)?(new\s+)?(course|subject)\b/i.test(lower)) {
    const codeMatch = text.match(/\b([A-Z]{2,4}\s?\d{3})\b/);
    const cleaned = text
      .replace(/^(please\s+)?(add|create|enroll)\s+(a\s+)?(new\s+)?(course|subject)\s*(called|named|:)?\s*/i, '')
      .replace(/\b[A-Z]{2,4}\s?\d{3}\b/g, '')
      .trim();
    const res = await track('add_course', {
      code: codeMatch ? codeMatch[1].replace(/\s+/g, '') : undefined,
      name: cleaned || 'New Course',
      credits: 3,
    });
    return {
      reply: `Added course *${res.data.code} — ${res.data.name}* to your Courses & Attendance section!`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 6. Add assignment / exam / lab / reminder
  if (/\b(add|create|new|remind|schedule)\b/i.test(lower) && /\b(assignment|homework|exam|quiz|test|lab|project|task|submission|report)\b/i.test(lower)) {
    const course = await extractCourseHint(text);
    const dueDate = extractDueHint(text);
    const type = lower.includes('exam') || lower.includes('quiz') || lower.includes('test')
      ? 'exam'
      : lower.includes('lab')
        ? 'lab'
        : lower.includes('project')
          ? 'project'
          : 'assignment';
    const priority = lower.includes('high') || lower.includes('urgent')
      ? 'high'
      : lower.includes('low')
        ? 'low'
        : 'medium';

    const title = text
      .replace(/^(please\s+)?(add|create|remind me to|remind me about|schedule|new)\s+(an?\s+)?/i, '')
      .replace(/\b(high|medium|low)\s+priority\b/gi, '')
      .replace(/\b(priority)\s*:?\s*(high|medium|low)\b/gi, '')
      .replace(/\b(due\s+on|due|by|on)\s+(today|tomorrow|tmrw|in\s+\d+\s+days?|next\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2}|[a-z]{3,9}\s+\d{1,2})\b/gi, '')
      .trim();

    const res = await track('add_assignment', {
      title: title || `${course?.code || ''} ${type}`.trim(),
      course_query: course?.code,
      due_date: dueDate,
      type,
      priority,
    });
    return {
      reply: `Added to your Assignments & Exams:\n• *${res.data.title}* (${res.data.course})\n• Due: *${res.data.due_date}* | Priority: *${res.data.priority.toUpperCase()}*`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 7. Study plan
  if (/\b(study\s*plan|plan\s+my\s+(study|day)|what\s+should\s+i\s+study)\b/i.test(lower)) {
    const hrsMatch = lower.match(/(\d+(?:\.\d+)?)\s*h(ou)?rs?/);
    const hours = hrsMatch ? Number(hrsMatch[1]) : 4;
    const res = await track('generate_study_plan', { hours_available: hours });
    const lines = res.data.blocks.map((b, i) => `${i + 1}. *${b.duration_hours}h* — ${b.focus} _(${b.reason})_`);
    return {
      reply: `Here is your prioritized *${res.data.hours_available}-hour study plan*:\n${lines.join('\n')}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 8. GPA
  if (/\b(gpa|cgpa|grade|grades)\b/i.test(lower)) {
    const res = await track('calculate_gpa', {});
    return {
      reply: `Your current estimated GPA is *${res.data.gpa} / 10.0* across *${res.data.totalCredits} credits*:\n${res.data.courses.map((c) => `• ${c.code}: ${c.grade_points} (${c.credits} cr)`).join('\n')}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 9. Attendance query
  if (/\b(attendance|bunk|skip|percentage|shortage)\b/i.test(lower)) {
    const res = await track('list_courses', {});
    const lines = res.data.courses.map((c) => {
      const tag = c.status === 'low' ? `⚠️ need ${c.classesNeeded}` : `✅ can skip ${c.canSkip}`;
      return `• *${c.code}* (${c.name}): *${c.percentage}%* (${c.attended_classes}/${c.total_classes}) — ${tag}`;
    });
    return {
      reply: `Here is your live attendance status (Target: ${res.data.target_attendance}%):\n${lines.join('\n')}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 10. Timetable query
  if (/\b(timetable|schedule|classes|lecture|lectures|routine)\b/i.test(lower)) {
    const dayMatch = lower.match(/\b(today|tomorrow|all|week|mon|monday|tue|tuesday|wed|wednesday|thu|thursday|fri|friday|sat|saturday)\b/);
    const dayArg = dayMatch ? (dayMatch[1] === 'week' ? 'all' : dayMatch[1]) : 'today';
    const res = await track('get_timetable', { day: dayArg });
    if (!res.data.slots.length) {
      return {
        reply: `You have *no classes scheduled* for *${res.data.day}*! Great time to catch up on assignments or clubs.`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
    const lines = res.data.slots.map((s) => `• ${res.data.day === 'All Week' ? `[${s.day_of_week}] ` : ''}${s.start_time}–${s.end_time}: *${s.code}* ${s.course_name} (${s.session_type}, ${s.room})`);
    return {
      reply: `Your *${res.data.day}* timetable:\n${lines.join('\n')}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 11. Assignments query
  if (/\b(assignment|assignments|deadline|deadlines|due|exam|exams|pending|tasks|homework)\b/i.test(lower)) {
    const res = await track('list_assignments', { status: 'pending' });
    const inProg = (await executeTool('list_assignments', { status: 'in_progress' }, context)).data;
    const allOpen = [...inProg, ...res.data].sort((a, b) => a.due_date.localeCompare(b.due_date));
    if (!allOpen.length) {
      return {
        reply: `You're all caught up — zero pending assignments or exams!`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
    const lines = allOpen.map((a) => `• *${a.title}* (${a.course_code || 'General'}, ${a.type}) — due *${a.due_date}* [${a.priority.toUpperCase()}]`);
    return {
      reply: `You have *${allOpen.length}* open deadlines:\n${lines.join('\n')}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 12. Notes query
  if (/\b(note|notes|revision|summary)\b/i.test(lower)) {
    const course = await extractCourseHint(text);
    const res = await track('list_notes', { query: course?.code || '' });
    if (!res.data.length) {
      return {
        reply: `No notes found yet. Try saying: _"Save note for OS: Virtual memory uses paging to avoid fragmentation"_`,
        actionsTaken,
        toolResults,
        providerUsed: 'studymate-local-agent',
      };
    }
    const lines = res.data.slice(0, 5).map((n) => `• *${n.title}* (${n.course_code || 'General'}): ${n.ai_summary || n.content.slice(0, 100)}`);
    return {
      reply: `Found *${res.data.length}* note(s) in your Vault:\n${lines.join('\n')}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 13. Events query
  if (/\b(event|events|club|clubs|hackathon|workshop|campus)\b/i.test(lower)) {
    const res = await track('list_events', {});
    const lines = res.data.map((e) => `• *${e.title}* (${e.category}) — ${e.event_date} at ${e.event_time}, ${e.location}`);
    return {
      reply: `Upcoming college events & clubs:\n${lines.join('\n')}`,
      actionsTaken,
      toolResults,
      providerUsed: 'studymate-local-agent',
    };
  }

  // 14. Overview / fallback help
  const ov = await track('get_student_overview', {});
  const d = ov.data;
  const lowTxt = d.lowAttendance.length
    ? d.lowAttendance.map((c) => `${c.code} (${c.percentage}%)`).join(', ')
    : 'All courses >= 75%!';
  const nextTask = d.pendingAssignments[0];
  const materialTxt = d.materialAlerts?.length
    ? `\n• *Study material missing:* ${d.materialAlerts.map((a) => `${a.course_code} (exam in ${a.daysLeft}d)`).join(', ')} — send me the notes!`
    : '';

  return {
    reply: `Hey ${d.profile?.name?.split(' ')[0] || 'there'}! Here's your live StudyMate snapshot for *${d.todayDay}*:\n• *Classes today:* ${d.todayClasses.length ? d.todayClasses.map((c) => `${c.start_time} ${c.code}`).join(', ') : 'None'}\n• *Open deadlines:* ${d.pendingAssignments.length}${nextTask ? ` (Next: _${nextTask.title}_ on ${nextTask.due_date})` : ''}\n• *Attendance check:* ${lowTxt}${materialTxt}\n\nTry telling me:\n• _"Attended OS class today"_\n• _"Add DBMS quiz on Friday high priority"_\n• _"Save note for DSA: BFS uses a queue"_\n• _"What's my study plan for 4 hours?"_\n• _"Make a question bank for DSA modules 1-5"_`,
    actionsTaken,
    toolResults,
    providerUsed: 'studymate-local-agent',
  };
}

export async function runStudyMateAI({ message, channel = 'web', senderPhone = null }) {
  const profile = await db.prepare('SELECT * FROM student_profile WHERE id = 1').get();

  await db.prepare(`
    INSERT INTO chat_messages (channel, sender_phone, role, content, actions_taken)
    VALUES (?, ?, 'user', ?, '[]')
  `).run(channel, senderPhone, message);

  const recentRows = await db.prepare(`
    SELECT role, content FROM chat_messages
    WHERE channel = ?
    ORDER BY id DESC LIMIT 12
  `).all(channel);
  const history = recentRows.slice(1).reverse();

  const provider = (await getSetting('AI_PROVIDER', 'auto')).toLowerCase();
  const geminiKey = await getSetting('GEMINI_API_KEY', '');
  const openaiKey = await getSetting('OPENAI_API_KEY', '');
  const openaiBase = await getSetting('OPENAI_BASE_URL', 'https://api.openai.com/v1');
  const model = await getSetting('AI_MODEL', '');
  const systemPrompt = buildSystemPrompt(channel, profile);
  const context = { channel, senderPhone };

  let output;
  try {
    if ((provider === 'gemini' || (provider === 'auto' && geminiKey)) && geminiKey) {
      output = await runGeminiLoop(geminiKey, model || 'gemini-2.5-flash', systemPrompt, history, message, context);
    } else if ((provider === 'openai' || (provider === 'auto' && openaiKey)) && openaiKey) {
      output = await runOpenAILoop(openaiKey, openaiBase, model || 'gpt-4o-mini', systemPrompt, history, message, context);
    } else {
      output = await runBuiltInSmartAgent(message, context);
    }
  } catch (err) {
    // Graceful fallback to built-in tool agent if external LLM quota/network fails
    const fallback = await runBuiltInSmartAgent(message, context);
    output = {
      ...fallback,
      reply: `${fallback.reply}\n\n_(Note: External AI fallback triggered: ${err.message})_`,
    };
  }

  await db.prepare(`
    INSERT INTO chat_messages (channel, sender_phone, role, content, actions_taken)
    VALUES (?, ?, 'assistant', ?, ?)
  `).run(channel, senderPhone, output.reply, JSON.stringify(output.actionsTaken || []));

  return output;
}
