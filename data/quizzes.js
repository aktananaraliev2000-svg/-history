import { islamChapters } from "./islam.js";
import { sourceChapters } from "./sources.js";

const books = { islam: islamChapters, sources: sourceChapters };

function sentences(chapter) {
  return chapter.text
    .replace(/\s+/g, " ")
    .replace(/([а-яё])\.([а-яё])\./giu, "$1§$2§")
    .split(/(?<=[.!?])\s+/u)
    .map((value) => value.replaceAll("§", ".").trim())
    .filter((value) => value.length >= 24 && value.length <= 220);
}

function makeQuestion(book, chapterIndex, questionIndex) {
  const chapters = books[book];
  const chapter = chapters[chapterIndex];
  const answers = sentences(chapter);
  if (!answers.length) return null;

  const answer = answers[questionIndex % answers.length];
  const distractors = chapters
    .flatMap((entry, index) => index === chapterIndex ? [] : sentences(entry))
    .filter((sentence) => sentence !== answer);
  const options = [answer];
  for (let offset = 0; options.length < 4 && offset < distractors.length * 2; offset += 1) {
    const candidate = distractors[(chapterIndex * 7 + questionIndex * 11 + offset) % distractors.length];
    if (!options.includes(candidate)) options.push(candidate);
  }
  if (options.length < 2) return null;

  const correctIndex = (chapterIndex + questionIndex) % options.length;
  [options[0], options[correctIndex]] = [options[correctIndex], options[0]];
  return {
    id: `${book}-${chapterIndex}-${questionIndex}`,
    prompt: "Бул бөлүмдө кайсы маалымат айтылган?",
    options,
    answer: correctIndex,
    explanation: `Туура жооп: ${answer}`,
  };
}

export function getChapterQuiz(book, chapterIndex) {
  const chapters = books[book];
  if (!chapters?.[chapterIndex]) return [];
  return Array.from({ length: 3 }, (_, index) =>
    makeQuestion(book, chapterIndex, index),
  ).filter(Boolean);
}

export function getBookQuiz(book) {
  const chapters = books[book];
  if (!chapters) return [];
  const count = Math.min(5, chapters.length);
  return Array.from({ length: count }, (_, index) => {
    const chapterIndex = Math.floor((index * chapters.length) / count);
    return makeQuestion(book, chapterIndex, 0);
  }).filter(Boolean);
}
