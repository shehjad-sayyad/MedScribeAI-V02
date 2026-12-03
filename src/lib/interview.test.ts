import { expect, test } from "vitest";
import { interviewBranch, type InterviewQuestion } from "./interview";

test("changes branch, omits hidden answers and reports incomplete required questions", () => {
  const prompt = { en: "Synthetic", hi: "कृत्रिम", mr: "कृत्रिम" };
  const questions: InterviewQuestion[] = [
    { key: "notes", prompt, options: ["yes", "no"] },
    {
      key: "format",
      prompt,
      options: ["written"],
      when: { key: "notes", value: "yes" },
    },
    {
      key: "help",
      prompt,
      options: ["yes", "no"],
      when: { key: "notes", value: "no" },
    },
  ];
  expect(
    interviewBranch(questions, { notes: "no", format: "written" }),
  ).toMatchObject({ accepted: { notes: "no" }, complete: false });
  expect(
    interviewBranch(questions, { notes: "no", help: "yes" }),
  ).toMatchObject({ accepted: { notes: "no", help: "yes" }, complete: true });
});
