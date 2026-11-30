// CodeMaster AI web client. No build step. Every value from the server is inserted with textContent,
// never innerHTML, so content cannot inject markup.
(() => {
  const TOKEN_KEY = "cm.token";
  const view = document.getElementById("view");
  const nav = document.getElementById("nav");

  const token = () => sessionStorage.getItem(TOKEN_KEY);

  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (token()) headers["Authorization"] = "Bearer " + token();
    const response = await fetch(path, { ...options, headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined });
    if (response.status === 401 && !path.startsWith("/api/v1/auth/")) {
      sessionStorage.removeItem(TOKEN_KEY);
      location.hash = "#/login";
      throw new Error("Please sign in again.");
    }
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) throw new Error((data && data.error) || ("Request failed (" + response.status + ")"));
    return data;
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "on") for (const [ev, fn] of Object.entries(value)) node.addEventListener(ev, fn);
      else if (key === "className") node.className = value;
      else node.setAttribute(key, value);
    }
    for (const child of children) {
      if (child === null || child === undefined) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function setView(...nodes) {
    view.replaceChildren(...nodes);
  }

  function errorLine(message) {
    return el("p", { className: "error", role: "alert" }, message);
  }

  function renderLogin(mode = "login", message = "") {
    const isRegister = mode === "register";
    const email = el("input", { type: "email", name: "email", required: "", placeholder: "Email" });
    const password = el("input", { type: "password", name: "password", required: "", minlength: "12",
      placeholder: "Password (12 to 72 bytes)" });
    const name = el("input", { name: "displayName", placeholder: "Display name", maxlength: "100" });
    const status = el("p", {});
    const submit = el("button", { type: "submit" }, isRegister ? "Create account" : "Sign in");
    const form = el("form", { on: { submit: async (event) => {
      event.preventDefault();
      status.replaceChildren();
      submit.disabled = true;
      try {
        if (isRegister) {
          await api("/api/v1/auth/register", { method: "POST",
            body: { email: email.value, displayName: name.value, password: password.value } });
          location.hash = "#/login";
          renderLogin("login", "Account created. Please sign in.");
          return;
        }
        const result = await api("/api/v1/auth/login", { method: "POST",
          body: { email: email.value, password: password.value } });
        sessionStorage.setItem(TOKEN_KEY, result.token);
        location.hash = "#/dashboard";
      } catch (error) {
        status.replaceChildren(errorLine(error.message));
      } finally {
        submit.disabled = false;
      }
    } } },
      isRegister ? name : null, email, password, submit,
      el("a", { href: isRegister ? "#/login" : "#/register" },
        isRegister ? "Already have an account? Sign in" : "New here? Create an account"));
    nav.hidden = true;
    setView(el("h1", {}, isRegister ? "Create account" : "Sign in"),
      message ? el("p", { className: "ok" }, message) : null, form, status);
  }

  async function renderDashboard() {
    nav.hidden = false;
    setView(el("h1", {}, "Your progress"), el("p", {}, "Loading..."));
    try {
      const data = await api("/api/v1/progress", { headers: { "X-Time-Zone": Intl.DateTimeFormat().resolvedOptions().timeZone } });
      const skills = Object.values(data.skills || {});
      const rows = skills.map((s) => el("tr", {},
        el("td", {}, s.skillId),
        el("td", {}, s.score === null || s.score === undefined || (Array.isArray(s.score) && s.score.length === 0)
          ? "-" : Math.round(Number(Array.isArray(s.score) ? s.score[0] : s.score) * 100) + "%"),
        el("td", {}, String(s.attempts)),
        el("td", {}, s.weak ? "Needs work" : "")));
      setView(
        el("h1", {}, "Your progress"),
        el("div", { className: "card" },
          el("span", { className: "stat" }, el("b", {}, String(data.currentStreak)), "day streak"),
          el("span", { className: "stat" }, el("b", {}, String(data.longestStreak)), "longest streak")),
        skills.length === 0
          ? el("p", {}, "No graded attempts yet. Pick a question to start.")
          : el("table", {},
              el("thead", {}, el("tr", {}, el("th", {}, "Skill"), el("th", {}, "Score"),
                el("th", {}, "Attempts"), el("th", {}, ""))),
              el("tbody", {}, ...rows)));
    } catch (error) {
      setView(el("h1", {}, "Your progress"), errorLine(error.message));
    }
  }

  async function renderQuestions() {
    nav.hidden = false;
    setView(el("h1", {}, "Questions"), el("p", {}, "Loading..."));
    try {
      const questions = await api("/api/v1/questions");
      setView(el("h1", {}, "Questions"),
        el("table", {},
          el("thead", {}, el("tr", {}, el("th", {}, "Title"), el("th", {}, "Technology"), el("th", {}, "Difficulty"))),
          el("tbody", {}, ...questions.map((q) => el("tr", {},
            el("td", {}, el("a", { href: "#/questions/" + encodeURIComponent(q.id) }, q.title)),
            el("td", {}, q.technology),
            el("td", {}, q.difficulty))))));
    } catch (error) {
      setView(el("h1", {}, "Questions"), errorLine(error.message));
    }
  }

  const VERDICT_LABELS = { MET: "Met", PARTLY_MET: "Partly met", NOT_MET: "Not met" };

  // Manual-review questions: the learner writes an answer, sees the model answer, then self-rates.
  // The rating is a self-assessment, so the page says so.
  async function renderWritten(q, id) {
    nav.hidden = false;
    const answer = el("textarea", { "aria-label": "Your written answer", maxlength: "10000" });
    const modelBox = el("div", {});
    const reviewBox = el("div", {});
    const status = el("div", { role: "status" });
    let answerId = null;

    const submit = el("button", { type: "button", on: { click: async () => {
      submit.disabled = true;
      status.replaceChildren();
      try {
        const r = await api("/api/v1/questions/" + encodeURIComponent(id) + "/written-answers",
          { method: "POST", body: { body: answer.value } });
        answerId = r.answerId;
        answer.disabled = true;
        modelBox.replaceChildren(el("h2", {}, "Model answer"),
          el("pre", {}, r.modelAnswer || "No model answer is available for this question."));
        const buttons = Object.keys(VERDICT_LABELS).map((verdict) => el("button", {
          type: "button", className: "secondary", on: { click: () => review(verdict) } }, VERDICT_LABELS[verdict]));
        reviewBox.replaceChildren(
          el("p", {}, "Compare your answer with the model answer, then rate it honestly. This rating is your own assessment and can be recorded once."),
          el("p", {}, ...buttons));
      } catch (error) {
        status.replaceChildren(errorLine(error.message));
        submit.disabled = false;
      }
    } } }, "Submit answer");

    async function review(verdict) {
      reviewBox.querySelectorAll("button").forEach((b) => { b.disabled = true; });
      try {
        await api("/api/v1/written-answers/" + encodeURIComponent(answerId) + "/self-review",
          { method: "POST", body: { verdict } });
        reviewBox.replaceChildren(el("p", { className: "ok" }, "Recorded: " + VERDICT_LABELS[verdict] + "."));
      } catch (error) {
        reviewBox.replaceChildren(errorLine(error.message));
      }
    }

    setView(
      el("p", {}, el("a", { href: "#/questions" }, "Back to questions")),
      el("h1", {}, q.title),
      el("p", {}, q.technology + " · " + q.difficulty + " · written answer"),
      el("pre", {}, q.statement),
      ...q.examples.map((ex) => el("div", { className: "card" },
        el("strong", {}, "Example"), el("pre", {}, "Input: " + ex.input + "\nOutput: " + ex.output),
        ex.explanation ? el("p", {}, ex.explanation) : null)),
      answer,
      el("p", {}, submit),
      status,
      modelBox,
      reviewBox);
  }

  async function renderQuestion(id) {
    nav.hidden = false;
    setView(el("p", {}, "Loading..."));
    try {
      const q = await api("/api/v1/questions/" + encodeURIComponent(id));
      if (q.answerMode === "WRITTEN") return renderWritten(q, id);
      await api("/api/v1/questions/" + encodeURIComponent(id) + "/attempts", { method: "POST" }).catch(() => {});

      const code = el("textarea", { spellcheck: "false", "aria-label": "Your solution" },
        q.signature ? "// " + q.signature + "\n" : "");
      window.EditorIndent.attach(code);
      const result = el("div", { role: "status" });
      const hintsBox = el("div", {});

      const submit = el("button", { type: "button", on: { click: async () => {
        submit.disabled = true;
        result.replaceChildren(el("p", {}, "Running..."));
        try {
          const r = await api("/api/v1/questions/" + encodeURIComponent(id) + "/submissions", {
            method: "POST", body: { code: code.value } });
          const lines = [el("p", { className: r.passedAll ? "ok" : "error" },
            r.passedAll ? "All tests passed." : (r.status === "COMPILE_ERROR" ? "Your code did not compile."
              : "Passed " + r.passed + " of " + (r.passed + r.failed) + " tests."))];
          if (r.compileMessages && r.compileMessages.length) lines.push(el("pre", {}, r.compileMessages.join("\n")));
          result.replaceChildren(...lines);
        } catch (error) {
          result.replaceChildren(errorLine(error.message));
        } finally {
          submit.disabled = false;
        }
      } } }, "Submit");

      const hintButton = el("button", { type: "button", className: "secondary", on: { click: async () => {
        try {
          const h = await api("/api/v1/questions/" + encodeURIComponent(id) + "/hints");
          const shown = h.hints.map((text, i) => el("p", {}, "Hint " + (i + 1) + ": " + text));
          const remaining = h.totalHints - h.released;
          if (remaining > 0) shown.push(el("p", {}, "Next hint unlocks after " + (h.released + 1) +
            " failed submission(s). You have " + h.failedSubmissions + " so far."));
          hintsBox.replaceChildren(...shown);
        } catch (error) {
          hintsBox.replaceChildren(errorLine(error.message));
        }
      } } }, "Show hints");

      setView(
        el("p", {}, el("a", { href: "#/questions" }, "Back to questions")),
        el("h1", {}, q.title),
        el("p", {}, q.technology + " · " + q.difficulty),
        el("pre", {}, q.statement),
        ...(q.constraints && q.constraints.length ? [el("ul", {}, ...q.constraints.map((c) => el("li", {}, c)))] : []),
        ...q.examples.map((ex) => el("div", { className: "card" },
          el("strong", {}, "Example"), el("pre", {}, "Input: " + ex.input + "\nOutput: " + ex.output),
          ex.explanation ? el("p", {}, ex.explanation) : null)),
        code,
        el("p", {}, submit, " ", hintButton),
        result,
        hintsBox);
    } catch (error) {
      setView(errorLine(error.message));
    }
  }

  function route() {
    const hash = location.hash || "#/dashboard";
    if (!token() && hash !== "#/register") {
      renderLogin();
      return;
    }
    if (hash === "#/register") return renderLogin("register");
    if (hash === "#/login") return renderLogin();
    if (hash === "#/questions") return renderQuestions();
    const match = hash.match(/^#\/questions\/(.+)$/);
    if (match) return renderQuestion(decodeURIComponent(match[1]));
    return renderDashboard();
  }

  document.getElementById("sign-out").addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    location.hash = "#/login";
    route();
  });
  window.addEventListener("hashchange", route);
  route();
})();
