import type { PatientLanguage } from "./patient-language";

export type InterviewQuestion = {
  key: string;
  prompt: Record<PatientLanguage, string>;
  options: string[];
  when?: { key: string; value: string };
};

export function interviewBranch(
  questions: InterviewQuestion[],
  answers: Record<string, string>,
) {
  const visible: InterviewQuestion[] = [];
  const accepted: Record<string, string> = {};
  for (const question of questions) {
    if (question.when && accepted[question.when.key] !== question.when.value)
      continue;
    visible.push(question);
    const answer = answers[question.key];
    if (question.options.includes(answer)) accepted[question.key] = answer;
  }
  return {
    visible,
    accepted,
    complete: visible.length === Object.keys(accepted).length,
  };
}
