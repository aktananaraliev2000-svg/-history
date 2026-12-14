import { islamChapters } from "/data/islam.js?v=202612011130";
import { sourceChapters } from "/data/sources.js?v=202612011130";
import { messages } from "/i18n.js?v=202612011130";
import { ruIslamChapters } from "/ru-islam.js?v=202612011130";
import { ruSourceChapters } from "/ru-sources.js?v=202612011130";
import { getBookQuiz, getChapterQuiz } from "/data/quizzes.js?v=202612011130";

const views = {
  home: document.querySelector("#home-view"),
  reader: document.querySelector("#reader-view"),
  compare: document.querySelector("#compare-view"),
};
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let activeBook = "islam";
let activeChapter = 0;
let compareChapter = 0;
let pageTimer;
let rateTimer;
let pageDrag = null;
let quizState = null;
let progressTimer;
const resumeKey = "adamzat-reading-progress";
const bookmarkKey = "adamzat-bookmarks";
const scoreKey = "adamzat-quiz-scores";

function readSaved(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.warn("Could not read saved reader data.", error);
    return fallback;
  }
}

function writeSaved(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn("Could not save reader data.", error);
    return false;
  }
}

let readingProgress = readSaved(resumeKey, null);
let readerBookmarks = readSaved(bookmarkKey, []);
let bestScores = readSaved(scoreKey, {});
if (!Array.isArray(readerBookmarks)) readerBookmarks = [];
if (!bestScores || typeof bestScores !== "object" || Array.isArray(bestScores))
  bestScores = {};
readerBookmarks = readerBookmarks.filter(
  (bookmark) =>
    bookmark &&
    ["islam", "sources"].includes(bookmark.book) &&
    Number.isInteger(bookmark.chapter) &&
    (bookmark.paragraph === null ||
      (Number.isInteger(bookmark.paragraph) && bookmark.paragraph >= 0)),
);
bestScores = Object.fromEntries(
  Object.entries(bestScores).filter(([, score]) => Number.isFinite(score)),
);
if (
  !readingProgress ||
  typeof readingProgress !== "object" ||
  !["islam", "sources"].includes(readingProgress.book)
) {
  readingProgress = null;
} else {
  readingProgress.chapter = Number.isFinite(Number(readingProgress.chapter))
    ? Math.max(0, Math.floor(Number(readingProgress.chapter)))
    : 0;
  readingProgress.scrollY = Number.isFinite(Number(readingProgress.scrollY))
    ? Math.max(0, Number(readingProgress.scrollY))
    : 0;
}

function makeId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}
const languageToggle = document.querySelector("#language-toggle");
let language = "ky";

try {
  const savedLanguage = localStorage.getItem("adamzat-language");
  if (savedLanguage === "ru" || savedLanguage === "ky")
    language = savedLanguage;
} catch (error) {
  console.error("Тил тандоосун окуу мүмкүн болгон жок.", error);
}

function text(key) {
  return messages[language][key];
}

function translateStaticText() {
  document.documentElement.lang = language;
  document.title = `${text("readyTitle")}`;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    if (key in messages[language]) element.textContent = text(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    const key = element.dataset.i18nPlaceholder;
    if (key in messages[language])
      element.setAttribute("placeholder", text(key));
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((element) => {
    const key = element.dataset.i18nAria;
    if (key in messages[language])
      element.setAttribute("aria-label", text(key));
  });
  document
    .querySelector("#chat-close")
    .setAttribute("aria-label", text("close"));
  const isNight = document.documentElement.dataset.theme === "night";
  const themeLabel = text(isNight ? "themeDay" : "themeNight");
  document
    .querySelector("#theme-toggle")
    .setAttribute("aria-label", themeLabel);
  document.querySelector("#theme-toggle").setAttribute("title", themeLabel);
  if (languageToggle) {
    languageToggle.value = language;
    languageToggle.setAttribute("aria-label", text("language"));
  }
}

function localizedChapter(chapters, index, book = activeBook) {
  const chapter = chapters[index];
  if (language !== "ru") return chapter;
  const translation =
    book === "islam" ? ruIslamChapters[index] : ruSourceChapters[index];
  return translation || chapter;
}

function localizedSource(source) {
  if (language === "ru" && source === "Ислам баяны") return text("islamSource");
  if (language === "ru" && source === "Дүйнөлүк тарых")
    return text("historySource");
  return source;
}

translateStaticText();

function showView(name) {
  Object.entries(views).forEach(([key, view]) => {
    view.hidden = key !== name;
  });
  window.scrollTo({
    top: 0,
    behavior: reduceMotion.matches ? "auto" : "smooth",
  });
}

function getChapters() {
  return activeBook === "islam" ? islamChapters : sourceChapters;
}

// Узун текстти абзацтарга бөлүп көрсөтүү үчүн
function setText(selector, text) {
  const element = document.querySelector(selector);
  element.textContent = text;
  element.style.whiteSpace = "pre-line";
}

function renderChapterParagraphs(source) {
  const container = document.querySelector("#reader-text");
  container.replaceChildren();
  source
    .trim()
    .split(/\n\s*\n/u)
    .filter(Boolean)
    .forEach((paragraph, index) => {
      const row = document.createElement("div");
      row.className = "reader-paragraph-row";
      const content = document.createElement("p");
      content.className = "reader-paragraph";
      content.id = `reader-paragraph-${index}`;
      content.textContent = paragraph.trim();
      const saved = readerBookmarks.some(
        (bookmark) =>
          bookmark.book === activeBook &&
          bookmark.chapter === activeChapter &&
          bookmark.paragraph === index,
      );
      content.classList.toggle("is-bookmarked", saved);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "paragraph-bookmark";
      button.textContent = "⚑";
      button.setAttribute(
        "aria-label",
        text(saved ? "removeParagraphBookmark" : "addParagraphBookmark"),
      );
      button.setAttribute("aria-pressed", String(saved));
      button.title = button.getAttribute("aria-label");
      button.addEventListener("click", () =>
        toggleParagraphBookmark(index, paragraph.trim()),
      );
      row.append(content, button);
      container.append(row);
    });
}

function updateResumeCard() {
  const card = document.querySelector("#reading-resume");
  if (
    !readingProgress ||
    !["islam", "sources"].includes(readingProgress.book)
  ) {
    card.hidden = true;
    return;
  }
  const chapters =
    readingProgress.book === "islam" ? islamChapters : sourceChapters;
  const chapterIndex = Math.max(
    0,
    Math.min(Number(readingProgress.chapter) || 0, chapters.length - 1),
  );
  document.querySelector("#resume-title").textContent = localizedChapter(
    chapters,
    chapterIndex,
    readingProgress.book,
  ).title;
  document.querySelector("#resume-detail").textContent =
    `${text(readingProgress.book === "islam" ? "islamBook" : "sourcesBook")} · ${text("chapter")} ${chapterIndex + 1}`;
  card.hidden = false;
}

function saveReadingProgress(scrollY = window.scrollY) {
  if (views.reader.hidden || document.querySelector("#reader-pages").hidden)
    return;
  readingProgress = {
    book: activeBook,
    chapter: activeChapter,
    scrollY: Math.max(0, Number(scrollY) || 0),
  };
  writeSaved(resumeKey, readingProgress);
  updateResumeCard();
}

function updateBookmarkControl() {
  const button = document.querySelector("#reader-bookmark-toggle");
  if (!button) return;
  const saved = readerBookmarks.some(
    (bookmark) =>
      bookmark.book === activeBook &&
      bookmark.chapter === activeChapter &&
      bookmark.paragraph === null,
  );
  button.classList.toggle("is-saved", saved);
  button.setAttribute("aria-pressed", String(saved));
  button.setAttribute(
    "aria-label",
    text(saved ? "removeChapterBookmark" : "addChapterBookmark"),
  );
  button.title = button.getAttribute("aria-label");
}

function renderBookmarkList() {
  const list = document.querySelector("#bookmark-list");
  if (!list) return;
  list.replaceChildren();
  const labels = readerBookmarks.slice().reverse();
  if (!labels.length) {
    const empty = document.createElement("p");
    empty.className = "bookmark-empty";
    empty.textContent = text("noBookmarks");
    list.append(empty);
    return;
  }
  labels.forEach((bookmark) => {
    const row = document.createElement("div");
    row.className = "bookmark-item";
    const go = document.createElement("button");
    go.type = "button";
    go.className = "bookmark-jump";
    const chapters = bookmark.book === "islam" ? islamChapters : sourceChapters;
    const chapter = localizedChapter(chapters, bookmark.chapter, bookmark.book);
    const prefix = text(
      bookmark.book === "islam" ? "islamBook" : "sourcesBook",
    );
    go.textContent = `${prefix} · ${chapter?.title || ""}${bookmark.paragraph === null ? "" : ` · ${text("paragraph")} ${bookmark.paragraph + 1}`}`;
    go.addEventListener("click", () => {
      activeBook = bookmark.book;
      activeChapter = bookmark.chapter;
      makeToc();
      renderChapter(activeChapter, false);
      showReaderStage("pages");
      window.setTimeout(() => {
        const target =
          bookmark.paragraph === null
            ? document.querySelector("#book-page")
            : document.querySelector(`#reader-paragraph-${bookmark.paragraph}`);
        target?.scrollIntoView({
          behavior: reduceMotion.matches ? "auto" : "smooth",
          block: "center",
        });
      }, 0);
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "bookmark-delete";
    remove.textContent = "×";
    remove.setAttribute("aria-label", text("deleteBookmark"));
    remove.addEventListener("click", () => {
      readerBookmarks = readerBookmarks.filter(
        (entry) => entry.id !== bookmark.id,
      );
      writeSaved(bookmarkKey, readerBookmarks);
      renderChapterParagraphs(getChapters()[activeChapter].text);
      renderBookmarkList();
      updateBookmarkControl();
      makeToc();
    });
    row.append(go, remove);
    list.append(row);
  });
}

function toggleChapterBookmark() {
  const existing = readerBookmarks.find(
    (bookmark) =>
      bookmark.book === activeBook &&
      bookmark.chapter === activeChapter &&
      bookmark.paragraph === null,
  );
  if (existing)
    readerBookmarks = readerBookmarks.filter(
      (bookmark) => bookmark.id !== existing.id,
    );
  else
    readerBookmarks.push({
      id: makeId(),
      book: activeBook,
      chapter: activeChapter,
      paragraph: null,
      snippet: "",
    });
  writeSaved(bookmarkKey, readerBookmarks);
  updateBookmarkControl();
  renderBookmarkList();
  makeToc();
}

function toggleParagraphBookmark(paragraphIndex, paragraphText) {
  const existing = readerBookmarks.find(
    (bookmark) =>
      bookmark.book === activeBook &&
      bookmark.chapter === activeChapter &&
      bookmark.paragraph === paragraphIndex,
  );
  if (existing)
    readerBookmarks = readerBookmarks.filter(
      (bookmark) => bookmark.id !== existing.id,
    );
  else
    readerBookmarks.push({
      id: makeId(),
      book: activeBook,
      chapter: activeChapter,
      paragraph: paragraphIndex,
      snippet: paragraphText.slice(0, 100),
    });
  writeSaved(bookmarkKey, readerBookmarks);
  renderChapterParagraphs(getChapters()[activeChapter].text);
  renderBookmarkList();
  makeToc();
}

function showReaderStage(stage) {
  document.querySelector("#reader-cover").hidden = stage !== "cover";
  document.querySelector("#reader-toc-page").hidden = stage !== "toc";
  document.querySelector("#reader-pages").hidden = stage !== "pages";
  window.scrollTo({
    top: 0,
    behavior: reduceMotion.matches ? "auto" : "smooth",
  });
  if (stage === "pages") saveReadingProgress(0);
}

// --- Окуу бети: бөлүмдөр боюнча ---
function makeToc() {
  const toc = document.querySelector("#reader-toc");
  toc.replaceChildren();
  getChapters().forEach((chapter, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const title = document.createElement("span");
    title.textContent = localizedChapter(getChapters(), index).title;
    const score = document.createElement("span");
    score.className = "toc-score";
    const best = bestScores[`${activeBook}:${index}`];
    const chapterSaved = readerBookmarks.some(
      (bookmark) => bookmark.book === activeBook && bookmark.chapter === index,
    );
    score.textContent = `${chapterSaved ? "◆ " : ""}${Number.isFinite(best) ? `${best}%` : ""}`;
    score.setAttribute(
      "aria-label",
      [
        chapterSaved ? text("chapterBookmarked") : "",
        Number.isFinite(best) ? `${text("bestScore")}: ${best}%` : "",
      ]
        .filter(Boolean)
        .join(", "),
    );
    button.classList.toggle("is-active", index === activeChapter);
    if (index === activeChapter) button.setAttribute("aria-current", "page");
    button.append(title, score);
    button.addEventListener("click", () => {
      renderChapter(index, false);
      showReaderStage("pages");
      const page = document.querySelector("#book-page");
      page.classList.remove("turn-in", "turn-prev");
      page.classList.add("turn-in", "turn-next");
      window.setTimeout(
        () => page.classList.remove("turn-in", "turn-next"),
        520,
      );
    });
    item.append(button);
    toc.append(item);
  });
}

function renderChapter(index, animate = true) {
  const chapters = getChapters();
  const previousChapter = activeChapter;
  const turnDirection = index >= previousChapter ? "next" : "prev";
  activeChapter = Math.max(0, Math.min(index, chapters.length - 1));
  const chapter = localizedChapter(chapters, activeChapter);
  const page = document.querySelector("#book-page");
  const update = () => {
    document.querySelector("#reader-title").textContent = chapter.title;
    document.querySelector("#reader-subtitle").textContent = chapter.subtitle;
    renderChapterParagraphs(chapter.text);
    document.querySelector("#reader-source").textContent = localizedSource(
      chapter.source,
    );
    document.querySelector("#reader-kicker").textContent =
      activeBook === "islam"
        ? language === "ru"
          ? "Исламское повествование"
          : "Ыйман баяндарынан"
        : language === "ru"
          ? "История и археология"
          : "Археология жана тарыхтан";
    document.querySelector("#reader-series").textContent = text(
      activeBook === "islam" ? "islamBook" : "sourcesBook",
    );
    document.querySelector("#page-counter").textContent =
      `${text("chapter")} ${String(activeChapter + 1).padStart(2, "0")}`;
    document.querySelector("#page-number").textContent = String(
      activeChapter + 1,
    ).padStart(2, "0");
    document.querySelector("#reader-prev").disabled = activeChapter === 0;
    document.querySelector("#reader-next").disabled =
      activeChapter === chapters.length - 1;
    document
      .querySelectorAll("#reader-toc button")
      .forEach((button, buttonIndex) => {
        button.classList.toggle("is-active", buttonIndex === activeChapter);
        if (buttonIndex === activeChapter)
          button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
    updateBookmarkControl();
    renderBookmarkList();
    saveReadingProgress(0);
  };

  window.clearTimeout(pageTimer);
  if (!animate || reduceMotion.matches) {
    update();
    page.scrollTop = 0;
    return;
  }
  page.classList.remove("turn-next", "turn-prev");
  page.classList.add("turn-out", `turn-${turnDirection}`);
  pageTimer = window.setTimeout(() => {
    update();
    page.classList.remove("turn-out");
    page.classList.add("turn-in");
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(
      () => page.classList.remove("turn-in", "turn-next", "turn-prev"),
      520,
    );
  }, 180);
}

// Барактын четин сүйрөө менен бөлүмдөрдү алмаштыруу.
const bookPage = document.querySelector("#book-page");
bookPage.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || event.target.closest("button, a, textarea")) return;
  const bounds = bookPage.getBoundingClientRect();
  const edgeWidth = Math.min(76, bounds.width * 0.13);
  const edge =
    event.clientX - bounds.left < edgeWidth
      ? "left"
      : bounds.right - event.clientX < edgeWidth
        ? "right"
        : null;
  if (!edge) return;
  pageDrag = { id: event.pointerId, x: event.clientX, edge };
  bookPage.setPointerCapture(event.pointerId);
  bookPage.classList.add("is-dragging");
});
bookPage.addEventListener("pointermove", (event) => {
  if (!pageDrag || pageDrag.id !== event.pointerId) return;
  const delta = Math.max(-52, Math.min(52, event.clientX - pageDrag.x));
  bookPage.style.setProperty("--drag-angle", `${delta * 0.22}deg`);
});
function finishPageDrag(event) {
  if (!pageDrag || pageDrag.id !== event.pointerId) return;
  const drag = pageDrag;
  pageDrag = null;
  bookPage.classList.remove("is-dragging");
  bookPage.style.removeProperty("--drag-angle");
  const delta = event.clientX - drag.x;
  if (Math.abs(delta) > 35) {
    // Оң жактан солго сүйрөө — кийинки, солдон оңго — мурунку бөлүм.
    renderChapter(activeChapter + (delta < 0 ? 1 : -1));
  } else if (Math.abs(delta) < 8) {
    if (drag.edge === "right") renderChapter(activeChapter + 1);
    else renderChapter(activeChapter - 1);
  }
}
bookPage.addEventListener("pointerup", finishPageDrag);
bookPage.addEventListener("pointercancel", finishPageDrag);

function openReader(book, resume = null) {
  activeBook = book;
  activeChapter = resume
    ? Math.max(0, Math.min(resume.chapter, getChapters().length - 1))
    : 0;
  makeToc();
  renderChapter(activeChapter, false);
  const isIslam = activeBook === "islam";
  document.querySelector("#reader-cover-series").textContent =
    text("coverSeries");
  document.querySelector("#reader-cover-title").textContent = text(
    isIslam ? "islamBook" : "sourcesBook",
  );
  document.querySelector("#reader-cover-description").textContent = text(
    isIslam ? "islamDescription" : "sourcesDescription",
  );
  document.querySelector("#reader-cover-volume").textContent = isIslam
    ? language === "ru"
      ? "ИСЛАМСКИЕ ПОВЕСТВОВАНИЯ"
      : "ЫЙМАН БАЯНДАРЫ"
    : language === "ru"
      ? "ИСТОРИЧЕСКИЕ ИСТОЧНИКИ"
      : "ТАРЫХЫЙ БУЛАКТАР";
  document.querySelector("#contents-series").textContent = text(
    isIslam ? "islamBook" : "sourcesBook",
  );
  showReaderStage(resume ? "pages" : "cover");
  views.reader.classList.add("view-arriving");
  showView("reader");
  renderBookmarkList();
  window.setTimeout(() => views.reader.classList.remove("view-arriving"), 700);
  if (resume) {
    requestAnimationFrame(() => {
      const previousBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, resume.scrollY || 0);
      requestAnimationFrame(() => {
        document.documentElement.style.scrollBehavior = previousBehavior;
      });
    });
  }
}

document.querySelector("#resume-button").addEventListener("click", () => {
  if (readingProgress) openReader(readingProgress.book, readingProgress);
});

document
  .querySelector("#reader-bookmark-toggle")
  .addEventListener("click", toggleChapterBookmark);

window.addEventListener(
  "scroll",
  () => {
    if (views.reader.hidden || document.querySelector("#reader-pages").hidden)
      return;
    window.clearTimeout(progressTimer);
    progressTimer = window.setTimeout(
      () => saveReadingProgress(window.scrollY),
      350,
    );
  },
  { passive: true },
);

updateResumeCard();

function openBookContents() {
  const cover = document.querySelector("#reader-book-cover");
  if (cover.classList.contains("is-opening")) return;
  cover.classList.add("is-opening");
  window.setTimeout(
    () => {
      cover.classList.remove("is-opening");
      showReaderStage("toc");
    },
    reduceMotion.matches ? 0 : 680,
  );
}

function makeElement(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function showQuizResult() {
  const { questions, score, wrongQuestions, id, mode, chapter } = quizState;
  const percent = Math.round((score / questions.length) * 100);
  const best = Math.max(Number(bestScores[id]) || 0, percent);
  bestScores[id] = best;
  writeSaved(scoreKey, bestScores);
  makeToc();
  const content = document.querySelector("#quiz-content");
  content.replaceChildren();
  const title = makeElement("h2", "quiz-result-title", text("quizResult"));
  const value = makeElement(
    "p",
    "quiz-result-score",
    `${score} / ${questions.length} · ${percent}%`,
  );
  const message = makeElement(
    "p",
    "quiz-result-message",
    text(
      percent === 100
        ? "quizPerfect"
        : percent >= 60
          ? "quizGood"
          : "quizTryAgain",
    ),
  );
  const actions = makeElement("div", "quiz-result-actions");
  const review = makeElement(
    "button",
    "page-button",
    text("quizReviewMistakes"),
  );
  review.type = "button";
  review.disabled = wrongQuestions.length === 0;
  review.addEventListener("click", () =>
    startQuiz(wrongQuestions, `${id}:review`, mode, chapter),
  );
  const retry = makeElement("button", "ornate-button", text("quizRetry"));
  retry.type = "button";
  retry.addEventListener("click", () => {
    const fresh =
      mode === "book"
        ? getBookQuiz(activeBook)
        : getChapterQuiz(activeBook, chapter);
    startQuiz(fresh, id, mode, chapter);
  });
  actions.append(review, retry);
  content.append(
    title,
    value,
    message,
    makeElement("p", "quiz-best-score", `${text("bestScore")}: ${best}%`),
    actions,
  );
  document.querySelector("#quiz-label").textContent = text("quizComplete");
}

function renderQuizQuestion() {
  const content = document.querySelector("#quiz-content");
  const { questions, index, mode, chapter } = quizState;
  if (index >= questions.length) {
    showQuizResult();
    return;
  }
  quizState.answered = false;
  const question = questions[index];
  content.replaceChildren();
  const progressLabel = makeElement(
    "p",
    "quiz-progress-label",
    `${text("quizQuestion")} ${index + 1} / ${questions.length}`,
  );
  const progress = document.createElement("progress");
  progress.className = "quiz-progress";
  progress.max = questions.length;
  progress.value = index;
  progress.setAttribute("aria-label", text("quizProgress"));
  const heading = makeElement("h2", "quiz-question", question.prompt);
  const options = makeElement("div", "quiz-options");
  const feedback = makeElement("p", "quiz-feedback");
  feedback.hidden = true;
  const next = makeElement(
    "button",
    "ornate-button quiz-next",
    text("quizNext"),
  );
  next.type = "button";
  next.hidden = true;
  next.addEventListener("click", () => {
    quizState.index += 1;
    renderQuizQuestion();
  });
  question.options.forEach((option, optionIndex) => {
    const button = makeElement("button", "quiz-option", option);
    button.type = "button";
    button.addEventListener("click", () => {
      if (quizState.answered) return;
      quizState.answered = true;
      const correct = optionIndex === question.answer;
      if (correct) quizState.score += 1;
      else quizState.wrongQuestions.push(question);
      button.classList.add(correct ? "is-correct" : "is-wrong");
      if (!correct)
        options.children[question.answer]?.classList.add("is-correct");
      options.querySelectorAll("button").forEach((choice) => {
        choice.disabled = true;
      });
      feedback.hidden = false;
      feedback.className = `quiz-feedback ${correct ? "is-correct" : "is-wrong"}`;
      feedback.textContent = `${text(correct ? "quizCorrect" : "quizIncorrect")} ${question.explanation}`;
      next.hidden = false;
      progress.value = index + 1;
    });
    options.append(button);
  });
  content.append(progressLabel, progress, heading, options, feedback, next);
  document.querySelector("#quiz-label").textContent =
    mode === "book"
      ? `${text("bookQuiz")}: ${text(activeBook === "islam" ? "islamBook" : "sourcesBook")}`
      : `${text("chapterQuiz")}: ${localizedChapter(getChapters(), chapter).title}`;
}

function startQuiz(questions, id, mode, chapter) {
  if (!questions.length) return;
  quizState = {
    questions,
    id,
    mode,
    chapter,
    index: 0,
    score: 0,
    wrongQuestions: [],
    answered: false,
  };
  document.querySelector("#reader-cover").hidden = true;
  document.querySelector("#reader-toc-page").hidden = true;
  document.querySelector("#reader-pages").hidden = true;
  document.querySelector("#quiz-panel").hidden = false;
  renderQuizQuestion();
  window.scrollTo({
    top: 0,
    behavior: reduceMotion.matches ? "auto" : "smooth",
  });
}

document.querySelector("#chapter-quiz-start").addEventListener("click", () => {
  startQuiz(
    getChapterQuiz(activeBook, activeChapter),
    `${activeBook}:${activeChapter}`,
    "chapter",
    activeChapter,
  );
});
document.querySelector("#book-quiz-start").addEventListener("click", () => {
  startQuiz(
    getBookQuiz(activeBook),
    `${activeBook}:final`,
    "book",
    activeChapter,
  );
});
document.querySelector("#quiz-close").addEventListener("click", () => {
  document.querySelector("#quiz-panel").hidden = true;
  showReaderStage("pages");
});

document
  .querySelector("#reader-book-cover")
  .addEventListener("click", openBookContents);
document
  .querySelector("#reader-open-book")
  .addEventListener("click", openBookContents);
document
  .querySelector("#reader-close-toc")
  .addEventListener("click", () => showReaderStage("cover"));
document
  .querySelector("#reader-open-toc")
  .addEventListener("click", () => showReaderStage("toc"));

// --- Салыштыруу ---
function renderComparison(index, animate = true) {
  const total = Math.min(islamChapters.length, sourceChapters.length);
  const previousChapter = compareChapter;
  compareChapter = Math.max(0, Math.min(index, total - 1));
  const direction = compareChapter >= previousChapter ? "next" : "prev";
  const faith = localizedChapter(islamChapters, compareChapter, "islam");
  const record = localizedChapter(sourceChapters, compareChapter, "sources");
  const spread = document.querySelector("#comparison-spread");
  const update = () => {
    document.querySelector("#compare-title").textContent = faith.title;
    document.querySelector("#compare-islam-subtitle").textContent =
      faith.subtitle;
    setText("#compare-islam-text", faith.text);
    document.querySelector("#compare-islam-source").textContent =
      localizedSource(faith.source);
    document.querySelector("#compare-sources-subtitle").textContent =
      record.subtitle;
    setText("#compare-sources-text", record.text);
    document.querySelector("#compare-sources-source").textContent =
      localizedSource(record.source);
    document.querySelector("#compare-count").textContent =
      `${text("comparison")} ${String(compareChapter + 1).padStart(2, "0")}`;
    document.querySelector("#compare-position").textContent =
      `${compareChapter + 1} / ${total}`;
    document.querySelector("#compare-prev").disabled = compareChapter === 0;
    document.querySelector("#compare-next").disabled =
      compareChapter === total - 1;
    document
      .querySelectorAll("#compare-toc button")
      .forEach((button, buttonIndex) => {
        button.classList.toggle("is-active", buttonIndex === compareChapter);
        if (buttonIndex === compareChapter)
          button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
  };

  window.clearTimeout(pageTimer);
  if (!animate || reduceMotion.matches) {
    update();
    return;
  }
  spread.classList.remove("turn-next", "turn-prev");
  spread.classList.add("turn-out", `turn-${direction}`);
  pageTimer = window.setTimeout(() => {
    update();
    spread.classList.remove("turn-out");
    spread.classList.add("turn-in");
    window.setTimeout(
      () => spread.classList.remove("turn-in", "turn-next", "turn-prev"),
      480,
    );
  }, 240);
}

function openComparison() {
  const toc = document.querySelector("#compare-toc");
  toc.replaceChildren();
  const total = Math.min(islamChapters.length, sourceChapters.length);
  islamChapters.slice(0, total).forEach((chapter, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${String(index + 1).padStart(2, "0")} ${localizedChapter(islamChapters, index, "islam").title}`;
    button.addEventListener("click", () => renderComparison(index));
    toc.append(button);
  });
  renderComparison(0, false);
  views.compare.classList.add("view-arriving");
  showView("compare");
  window.setTimeout(() => views.compare.classList.remove("view-arriving"), 700);
}

document.querySelectorAll("[data-open]").forEach((button) => {
  button.addEventListener("click", () => {
    const open = () => {
      if (button.dataset.open === "compare") openComparison();
      else openReader(button.dataset.open);
    };
    if (!button.classList.contains("entry-card") || reduceMotion.matches) {
      open();
      return;
    }
    if (button.classList.contains("is-opening")) return;
    button.classList.add("is-opening");
    window.setTimeout(() => {
      button.classList.remove("is-opening");
      open();
    }, 620);
  });
});

document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", (event) => {
    event.preventDefault();
    showView(button.dataset.go);
  });
});

document
  .querySelector("#reader-prev")
  .addEventListener("click", () => renderChapter(activeChapter - 1));
document
  .querySelector("#reader-next")
  .addEventListener("click", () => renderChapter(activeChapter + 1));
document
  .querySelector("#compare-prev")
  .addEventListener("click", () => renderComparison(compareChapter - 1));
document
  .querySelector("#compare-next")
  .addEventListener("click", () => renderComparison(compareChapter + 1));

const themeButton = document.querySelector("#theme-toggle");
try {
  if (localStorage.getItem("adamzat-theme") === "night")
    document.documentElement.dataset.theme = "night";
} catch (error) {
  console.error("Тема тандоосун окуу мүмкүн болгон жок.", error);
}

function updateThemeButton() {
  const isNight = document.documentElement.dataset.theme === "night";
  const label = text(isNight ? "themeDay" : "themeNight");
  themeButton.setAttribute("aria-label", label);
  themeButton.setAttribute("title", label);
  themeButton.setAttribute("aria-pressed", String(isNight));
}

updateThemeButton();
themeButton.addEventListener("click", () => {
  const isNight = document.documentElement.dataset.theme !== "night";
  if (isNight) document.documentElement.dataset.theme = "night";
  else delete document.documentElement.dataset.theme;
  updateThemeButton();
  try {
    localStorage.setItem("adamzat-theme", isNight ? "night" : "day");
  } catch (error) {
    console.error("Тема тандоосун сактоо мүмкүн болгон жок.", error);
  }
});

languageToggle.addEventListener("change", () => {
  const nextLanguage = languageToggle.value === "ru" ? "ru" : "ky";
  if (nextLanguage === language) return;
  language = nextLanguage;
  translateStaticText();
  updateThemeButton();
  updateResumeCard();
  renderBookmarkList();
  loadReviews();
  try {
    localStorage.setItem("adamzat-language", language);
  } catch (error) {
    console.error("Тил тандоосун сактоо мүмкүн болгон жок.", error);
  }

  if (!views.reader.hidden) {
    document.querySelector("#reader-kicker").textContent =
      activeBook === "islam"
        ? language === "ru"
          ? "Исламское повествование"
          : "Ыйман баяндарынан"
        : language === "ru"
          ? "История и археология"
          : "Археология жана тарыхтан";
    if (!document.querySelector("#reader-pages").hidden)
      renderChapter(activeChapter, false);
    if (!document.querySelector("#reader-toc-page").hidden) makeToc();
    const isIslam = activeBook === "islam";
    document.querySelector("#reader-cover-series").textContent =
      text("coverSeries");
    document.querySelector("#reader-cover-title").textContent = text(
      isIslam ? "islamBook" : "sourcesBook",
    );
    document.querySelector("#reader-cover-description").textContent = text(
      isIslam ? "islamDescription" : "sourcesDescription",
    );
    document.querySelector("#reader-cover-volume").textContent = isIslam
      ? language === "ru"
        ? "ИСЛАМСКИЕ ПОВЕСТВОВАНИЯ"
        : "ЫЙМАН БАЯНДАРЫ"
      : language === "ru"
        ? "ИСТОРИЧЕСКИЕ ИСТОЧНИКИ"
        : "ТАРЫХЫЙ БУЛАКТАР";
    document.querySelector("#contents-series").textContent = text(
      isIslam ? "islamBook" : "sourcesBook",
    );
  }
  if (!views.compare.hidden) {
    document
      .querySelectorAll("#compare-toc button")
      .forEach((button, index) => {
        button.textContent = `${String(index + 1).padStart(2, "0")} ${localizedChapter(islamChapters, index, "islam").title}`;
      });
    renderComparison(compareChapter, false);
  }
});

// --- Суроо-жооп чат ---
const chatPanel = document.querySelector("#chat-panel");
const chatLauncher = document.querySelector("#chat-launcher");
const chatInput = document.querySelector("#chat-input");
const chatForm = document.querySelector("#chat-form");
const chatMessages = document.querySelector("#chat-messages");
const chatStatus = document.querySelector("#chat-status");
const chatSubmit = document.querySelector("#chat-submit");
const charCount = document.querySelector("#char-count");

function setChatOpen(open) {
  chatPanel.hidden = !open;
  chatLauncher.setAttribute("aria-expanded", String(open));
  if (open) chatInput.focus();
}

chatLauncher.addEventListener("click", () => setChatOpen(chatPanel.hidden));
document
  .querySelector("#chat-close")
  .addEventListener("click", () => setChatOpen(false));
chatInput.addEventListener("input", () => {
  charCount.textContent = `${chatInput.value.length} / 2000`;
});

function addMessage(role, text, answers) {
  const message = document.createElement("article");
  message.className = `chat-message ${role}`;
  if (role === "assistant" && answers) {
    for (const [heading, content] of [
      [messages[language].islamAnswer, answers.islamAnswer],
      [messages[language].sourcesAnswer, answers.sourceAnswer],
    ]) {
      const section = document.createElement("section");
      const title = document.createElement("h3");
      const paragraph = document.createElement("p");
      title.textContent = heading;
      paragraph.textContent = content;
      section.append(title, paragraph);
      message.append(section);
    }
  } else {
    message.textContent = text;
  }
  chatMessages.append(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function startRateCountdown(seconds) {
  window.clearInterval(rateTimer);
  let remaining = Math.max(1, seconds);
  chatSubmit.disabled = true;
  chatStatus.hidden = false;
  const tick = () => {
    const minutes = Math.floor(remaining / 60);
    const secondsLeft = remaining % 60;
    const timeLabel = minutes
      ? `${messages[language].rateMinutes.replace("{minutes}", minutes)} ${messages[language].rateSeconds.replace("{seconds}", secondsLeft)}`
      : messages[language].rateSeconds.replace("{seconds}", secondsLeft);
    chatStatus.textContent = messages[language].rateLimitWait.replace(
      "{time}",
      timeLabel,
    );
    if (remaining <= 0) {
      window.clearInterval(rateTimer);
      chatStatus.hidden = true;
      chatSubmit.disabled = false;
    }
    remaining -= 1;
  };
  tick();
  rateTimer = window.setInterval(tick, 1000);
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question || chatSubmit.disabled) return;
  addMessage("user", question);
  chatInput.value = "";
  charCount.textContent = "0 / 2000";
  chatStatus.hidden = false;
  chatStatus.textContent = text("loading");
  chatStatus.classList.add("is-loading");
  chatSubmit.disabled = true;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    const result = await response.json();
    if (response.status === 429) {
      chatStatus.classList.remove("is-loading");
      startRateCountdown(Number(result.retryAfter) || 60);
      return;
    }
    if (!response.ok)
      throw new Error(result.error || "Жоопту алуу мүмкүн болгон жок.");
    chatStatus.hidden = true;
    chatStatus.classList.remove("is-loading");
    addMessage("assistant", "", result);
    chatSubmit.disabled = false;
  } catch (error) {
    chatStatus.classList.remove("is-loading");
    chatStatus.hidden = false;
    chatStatus.textContent =
      error.message ||
      "Байланышта ката чыкты. Кийинчерээк кайра аракет кылыңыз.";
    chatSubmit.disabled = false;
  }
});

chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

const reviewForm = document.querySelector("#review-form");
const reviewStatus = document.querySelector("#review-status");
const reviewText = document.querySelector("#review-text");
document.querySelector("#review-text").addEventListener("input", () => {
  document.querySelector("#review-char-count").textContent =
    `${reviewText.value.length} / 500`;
});

async function loadReviews() {
  const list = document.querySelector("#review-list");
  const summary = document.querySelector("#review-summary");
  try {
    const response = await fetch("/api/reviews");
    if (!response.ok) throw new Error("Could not load reviews.");
    const result = await response.json();
    list.replaceChildren();
    summary.textContent = result.count
      ? `${"★".repeat(Math.round(result.average))}${"☆".repeat(5 - Math.round(result.average))}  ${text("reviewAverage")}: ${result.average.toFixed(1)} · ${result.count} ${text("reviewCount")}`
      : text("reviewsEmpty");
    result.reviews.forEach((review) => {
      const card = makeElement("article", "review-card");
      const top = makeElement("div", "review-card-top");
      top.append(
        makeElement("strong", "review-author", review.name),
        makeElement(
          "span",
          "review-stars",
          `${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)}`,
        ),
      );
      const body = makeElement("p", "review-body", review.text);
      const date = makeElement(
        "time",
        "review-date",
        new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "ky-KG", {
          dateStyle: "medium",
        }).format(new Date(review.createdAt)),
      );
      date.dateTime = review.createdAt;
      card.append(top, body, date);
      list.append(card);
    });
    if (!result.reviews.length)
      list.append(makeElement("p", "review-empty", text("reviewsEmpty")));
  } catch (error) {
    summary.textContent = text("reviewsUnavailable");
    console.error(error);
  }
}

reviewForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = reviewForm.querySelector("button[type=submit]");
  submit.disabled = true;
  reviewStatus.textContent = text("reviewSending");
  const formData = new FormData(reviewForm);
  try {
    const response = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: formData.get("name"),
        rating: Number(formData.get("rating")),
        text: formData.get("text"),
        website: formData.get("website"),
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || text("reviewFailed"));
    reviewForm.reset();
    document.querySelector("#review-char-count").textContent = "0 / 500";
    reviewStatus.textContent = text("reviewThanks");
    await loadReviews();
  } catch (error) {
    reviewStatus.textContent = error.message || text("reviewFailed");
  } finally {
    submit.disabled = false;
  }
});

loadReviews();
