"use strict";
const $ = (id) => document.getElementById(id);
const titles = {
  task1: "Library visits by age group",
  task2: "Choosing school subjects",
};
const prompt1 =
  "The table shows the average number of monthly visits to a town library by age group in 2014 and 2024. Summarise the main features and make relevant comparisons.";
const rows = [
  ["Age group", "2014", "2024"],
  ["Under 18", "320", "510"],
  ["18–59", "480", "450"],
  ["60 and over", "200", "390"],
];
const prompt2 =
  "Some people believe secondary school students should choose all their subjects. Others think some subjects should be compulsory. Discuss both views and give your own opinion.";
const labels = {
  taskResponse: "Task Response",
  coherenceCohesion: "Coherence and Cohesion",
  lexicalResource: "Lexical Resource",
  grammarAccuracy: "Grammatical Range and Accuracy",
};
const key = "amike.studio.v1";
const uid = () => crypto.randomUUID();
function blank() {
  return {
    mode: "practice",
    skill: "task2",
    custom: prompt2,
    text: { task1: "", task2: "" },
    parent: {},
    ends: 0,
    frozen: false,
    mockId: null,
  };
}
let state = { session: blank(), history: [] };
try {
  const old = JSON.parse(localStorage.getItem(key));
  if (old?.session?.text && Array.isArray(old.history)) state = old;
} catch {}
let session = state.session,
  busy = false;
const count = (text) =>
  (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    $("saved").textContent = "Saved on this device.";
  } catch {
    $("saved").textContent =
      "Browser storage unavailable or full. Export before closing.";
  }
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(title, fn) {
  const b = el("button", title);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function notice(text) {
  $("notice").textContent = text;
}
function task(skill) {
  return skill === "task1"
    ? prompt1 + "\n" + rows.map((r) => r.join(" | ")).join("\n")
    : session.mode === "mock"
      ? prompt2
      : session.custom;
}
function resetReview() {
  $("review").hidden = true;
  $("answer").textContent = "";
  notice("");
}
function panel() {
  const first = session.skill === "task1",
    mock = session.mode === "mock";
  $("mode").value = session.mode;
  $("skill").value = session.skill;
  $("draft").value = session.text[session.skill];
  $("custom").value = session.custom;
  $("draft").readOnly = session.frozen || busy;
  $("custom").readOnly = busy;
  $("custom").hidden = $("customLabel").hidden = first || mock;
  $("instructions").textContent = first
    ? prompt1
    : mock
      ? prompt2
      : "Use the question below or paste your own.";
  $("promptTitle").textContent = first
    ? titles.task1
    : mock
      ? titles.task2
      : "Essay question";
  $("target").textContent = first
    ? "Academic Task 1 · At least 150 words · Suggested time 20 min"
    : "Academic Task 2 · At least 250 words · Suggested time 40 min";
  $("source").replaceChildren();
  if (first) {
    const t = el("table");
    t.setAttribute("aria-label", "Average monthly library visits");
    for (const [i, row] of rows.entries()) {
      const tr = t.insertRow();
      for (const [j, value] of row.entries()) {
        const c = el(i && j ? "td" : "th", value);
        if (c.tagName === "TH") c.scope = i ? "row" : "col";
        tr.append(c);
      }
    }
    $("source").append(t);
  }
  $("coaching").hidden = mock;
  $("archive").hidden = mock;
  $("submit").textContent = mock
    ? session.frozen
      ? "Get mock feedback"
      : "Finish timed mock"
    : "Review my writing";
  $("count").textContent = count($("draft").value) + " words";
  for (const id of ["mode", "skill", "submit", "archive"])
    $(id).disabled = busy;
  for (const b of $("questions").children) b.disabled = busy;
}
function tick() {
  if (session.mode !== "mock") {
    $("clock").textContent = "";
    return;
  }
  const remaining = Math.max(0, Math.ceil((session.ends - Date.now()) / 1000));
  if (!remaining && !session.frozen) {
    session.frozen = true;
    save();
    panel();
    notice(
      "Time is up. Your responses are saved. Select Get mock feedback to review them.",
    );
  }
  $("clock").textContent = session.frozen
    ? "Test finished"
    : Math.floor(remaining / 60) +
      ":" +
      String(remaining % 60).padStart(2, "0") +
      " remaining";
}
function startMode() {
  const next = $("mode").value;
  if (
    next === "mock" &&
    !confirm(
      "Start a 60-minute mock? Existing practice drafts will be saved to My writing.",
    )
  ) {
    panel();
    return;
  }
  if (
    session.mode === "mock" &&
    !session.frozen &&
    !confirm("End this mock and save your current responses?")
  ) {
    panel();
    return;
  }
  for (const skill of ["task1", "task2"])
    if (session.text[skill].trim()) record(skill);
  state.session = session = blank();
  session.mode = next;
  if (next === "mock") {
    session.skill = "task1";
    session.ends = Date.now() + 3600000;
    session.mockId = uid();
  }
  resetReview();
  save();
  panel();
  tick();
  historyPanel();
}
function record(skill) {
  const essay = session.text[skill].trim(),
    question = task(skill).trim(),
    parent = session.parent[skill] || null;
  let item = state.history.find(
    (x) =>
      x.skill === skill &&
      x.task === question &&
      x.essay === essay &&
      x.mockId === session.mockId &&
      (x.parent === parent || x.id === parent),
  );
  if (!item) {
    item = {
      id: uid(),
      date: new Date().toISOString(),
      skill,
      task: question,
      essay,
      parent,
      mockId: session.mockId,
      review: null,
      challenges: [],
    };
    state.history.push(item);
  }
  session.parent[skill] = item.id;
  save();
  historyPanel();
  return item;
}
async function request(payload) {
  if (location.protocol === "file:") {
    throw Error("Local preview: timed writing, history and export work here. AI feedback requires the published Amike AI site.");
  }
  const endpoint = window.SCRIBE_CONFIG?.coach?.endpoint;
  if (!endpoint) throw Error("The AI coach is offline. Your writing is saved.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 65000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
      credentials: "omit",
    });
    const data = await response.json();
    if (!response.ok) {
      if (
        response.status === 400 &&
        ["assess-task1", "challenge"].includes(payload.action) &&
        /invalid request/i.test(data.error || "")
      )
        throw Error(
          "This feature needs the updated Amike coach service. Your writing is saved.",
        );
      throw Error(data.error || "The coach is unavailable. Try again.");
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
function run(fn) {
  if (busy) return;
  busy = true;
  panel();
  notice("Contacting Amike AI…");
  Promise.resolve()
    .then(fn)
    .catch((e) =>
      notice(
        e.name === "AbortError"
          ? "The request timed out. Your writing is saved."
          : e.message,
      ),
    )
    .finally(() => {
      busy = false;
      panel();
      historyPanel();
    });
}
async function assess(item) {
  const data = await request({
    action: item.skill === "task1" ? "assess-task1" : "assess",
    essay: item.essay,
    task: item.task,
  });
  if (
    data.kind !== "assessment" ||
    !Object.keys(labels).every((k) => data.criteria?.[k]?.reason)
  )
    throw Error("The coach returned an incomplete review. Please retry.");
  item.review = data;
  save();
  return item;
}
function historyPanel() {
  const list = $("entries");
  list.replaceChildren();
  const progress = $("progress");
  progress.replaceChildren();
  if (!state.history.length) {
    list.append(el("p", "Your saved attempts will appear here."));
    return;
  }
  for (const skill of ["task1", "task2"]) {
    const scores = state.history.filter(
      (x) => x.skill === skill && Number.isFinite(x.review?.overall),
    );
    if (scores.length)
      progress.append(
        el(
          "p",
          "Task " +
            skill.slice(-1) +
            " estimated bands · " +
            scores.map((x) => x.review.overall.toFixed(1)).join(" → "),
          "progress-line",
        ),
      );
  }
  for (const item of state.history.slice().reverse()) {
    const b = button(
      "Task " +
        item.skill.slice(-1) +
        " · " +
        new Date(item.date).toLocaleString("en-GB") +
        " · " +
        (item.parent ? "Revision" : "First draft") +
        " · " +
        (item.review ? "Reviewed" : "Saved"),
      () => {
        if (!busy && !(session.mode === "mock" && !session.frozen)) show(item);
        else notice("Finish the current activity to open a saved response.");
      },
    );
    b.className = "entry";
    list.append(b);
  }
}
function reconsider(item, idx, comment, box) {
  const form = el("form");
  const label = el("label", "Why do you disagree?");
  const input = el("textarea");
  input.className = "objection";
  input.required = true;
  input.maxLength = 600;
  label.append(input);
  const send = el("button", "Ask for a second look");
  form.append(label, send);
  box.append(form);
  input.focus();
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!input.value.trim() || busy) return;
    run(async () => {
      const objection = input.value.trim();
      const result = await request({
        action: "challenge",
        taskType: item.skill,
        task: item.task,
        essay: item.essay,
        comment,
        objection,
      });
      if (result.kind !== "challenge" || !result.explanation)
        throw Error("The coach could not reconsider this comment.");
      item.challenges.push({
        idx,
        objection,
        decision: result.decision,
        explanation: result.explanation,
      });
      save();
      show(item);
      notice("Reconsideration saved.");
    });
  };
}
function show(item) {
  const root = $("review");
  root.replaceChildren();
  root.hidden = false;
  const data = item.review;
  root.append(
    el("p", item.parent ? "SAVED REVISION" : "SAVED RESPONSE", "eyebrow"),
    el(
      "h2",
      "Task " +
        item.skill.slice(-1) +
        (Number.isFinite(data?.overall)
          ? " · Estimated band " + data.overall.toFixed(1)
          : ""),
    ),
    el("p", item.task),
  );
  const passage = el("div", null, "passage");
  root.append(passage);
  const notes = [];
  if (data) {
    for (const issue of data.issues || [])
      notes.push({
        title: "Check this phrase",
        quote: issue.quote,
        body: issue.explanation,
        issue: true,
      });
    for (const [k, title] of Object.entries(labels)) {
      const c = data.criteria[k];
      notes.push({
        title:
          (item.skill === "task1" && k === "taskResponse"
            ? "Task Achievement"
            : title) + (Number.isFinite(c.band) ? " · " + c.band : ""),
        quote: c.quote,
        body: [c.reason, c.strength, c.improvement].filter(Boolean).join(" "),
      });
    }
  }
  const spans = [];
  notes.forEach((n, i) => {
    const start = n.quote ? item.essay.indexOf(n.quote) : -1,
      end = start + (n.quote?.length || 0);
    if (
      start >= 0 &&
      start === item.essay.lastIndexOf(n.quote) &&
      !spans.some((s) => start < s.end && end > s.start)
    )
      spans.push({ start, end, i });
  });
  let cursor = 0;
  for (const { start, end, i } of spans.sort((a, b) => a.start - b.start)) {
    passage.append(document.createTextNode(item.essay.slice(cursor, start)));
    const link = el(
      "a",
      item.essay.slice(start, end),
      "mark" + (notes[i].issue ? "" : " evidence"),
    );
    link.href = "#note-" + i;
    link.id = "excerpt-" + i;
    passage.append(link);
    cursor = end;
  }
  passage.append(document.createTextNode(item.essay.slice(cursor)));
  if (data) {
    root.append(
      el(
        "p",
        "Purple highlights link to criterion evidence. Amber highlights link to specific corrections. Bands are practice estimates.",
        "meta",
      ),
      el("p", data.message),
    );
  }
  notes.forEach((n, i) => {
    const box = el("article", null, "note");
    box.id = "note-" + i;
    box.tabIndex = -1;
    box.append(el("h3", n.title));
    if (n.quote) box.append(el("blockquote", n.quote));
    box.append(el("p", n.body));
    const back = $("excerpt-" + i);
    if (back) {
      const a = el("a", "Back to excerpt");
      a.href = "#" + back.id;
      box.append(a);
    }
    for (const c of item.challenges.filter((c) => c.idx === i))
      box.append(
        el("p", "Your objection: " + c.objection),
        el("p", "Second look · " + c.decision + " — " + c.explanation),
      );
    const b = button("Challenge this feedback", () => {
      if (busy) return;
      b.hidden = true;
      reconsider(
        item,
        i,
        [n.title, n.quote, n.body].filter(Boolean).join("\n"),
        box,
      );
    });
    const actions = el("p");
    actions.append(b);
    box.append(actions);
    root.append(box);
  });
  if (data) root.append(el("p", "Next step · " + data.nextStep));
  if (!data)
    root.append(
      button("Request feedback on this attempt", () =>
        run(async () => {
          await assess(item);
          show(item);
          notice("Feedback saved.");
        }),
      ),
    );
  root.append(
    button("Revise this response", () => {
      if (busy) return;
      if (session.mode === "mock" && !session.frozen) {
        notice("Finish your mock before revising.");
        return;
      }
      for (const skill of ["task1", "task2"])
        if (session.text[skill].trim()) record(skill);
      state.session = session = blank();
      session.skill = item.skill;
      session.text[item.skill] = item.essay;
      session.parent[item.skill] = item.id;
      if (item.skill === "task2") session.custom = item.task;
      save();
      resetReview();
      panel();
      tick();
      $("draft").focus();
    }),
  );
  root.focus();
  root.scrollIntoView({ block: "start" });
}
$("editor").onsubmit = (e) => {
  e.preventDefault();
  if (busy) return;
  const mock = session.mode === "mock";
  if (
    !mock &&
    (count(session.text[session.skill]) < 20 ||
      task(session.skill).trim().length < 10)
  ) {
    notice("Add a question and at least 20 words to request feedback.");
    return;
  }
  if (
    mock &&
    !session.frozen &&
    !confirm("Finish both tasks and submit your mock for feedback?")
  )
    return;
  if (mock) {
    session.frozen = true;
    save();
    tick();
  }
  const items = (mock ? ["task1", "task2"] : [session.skill])
    .filter((s) => session.text[s].trim())
    .map(record);
  run(async () => {
    const messages = [];
    for (const item of items) {
      if (count(item.essay) < 20) {
        messages.push(
          "Task " +
            item.skill.slice(-1) +
            " needs at least 20 words for feedback.",
        );
        continue;
      }
      try {
        if (!item.review) await assess(item);
        show(item);
      } catch (e) {
        messages.push("Task " + item.skill.slice(-1) + ": " + e.message);
      }
    }
    if (
      mock &&
      items.length === 2 &&
      items.every((x) => Number.isFinite(x.review?.overall))
    )
      messages.push(
        "Estimated mock band: " +
          (
            Math.round(
              ((items[0].review.overall + 2 * items[1].review.overall) / 3) * 2,
            ) / 2
          ).toFixed(1) +
          ".",
      );
    notice(
      messages.join(" ") ||
        (items.length ? "Saved to My writing." : "No responses to assess."),
    );
  });
};
$("mode").onchange = startMode;
$("skill").onchange = () => {
  session.skill = $("skill").value;
  resetReview();
  save();
  panel();
};
$("draft").oninput = () => {
  session.text[session.skill] = $("draft").value;
  $("count").textContent = count($("draft").value) + " words";
  resetReview();
  save();
};
$("custom").oninput = () => {
  session.custom = $("custom").value;
  resetReview();
  save();
};
$("archive").onclick = () => {
  if (!session.text[session.skill].trim()) {
    notice("Write a response first.");
    return;
  }
  record(session.skill);
  notice("Draft saved to My writing.");
};
$("export").onclick = () => {
  const file = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(file);
  const a = el("a");
  a.href = url;
  a.download = "amike-writing-history.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
for (const [focus, name] of Object.entries({
  structure: "Structure",
  argument: "Develop ideas",
  vocabulary: "Vocabulary",
  grammar: "Grammar",
})) {
  $("questions").append(
    button(name, () =>
      run(async () => {
        const data = await request({
          action: "question",
          focus,
          taskType: session.skill,
          task: task(session.skill),
          essay: session.text[session.skill],
        });
        if (data.kind !== "question")
          throw Error("The coach could not answer.");
        $("answer").textContent = data.answer + " " + data.nextStep;
        notice("");
      }),
    ),
  );
}
panel();
tick();
historyPanel();
setInterval(tick, 1000);
