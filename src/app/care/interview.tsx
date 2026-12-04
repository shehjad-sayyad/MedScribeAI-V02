"use client";

import { useState } from "react";
import { interviewBranch, type InterviewQuestion } from "@/lib/interview";
import type { PatientLanguage } from "@/lib/patient-language";
import { saveCare } from "./actions";

export type InterviewRun = {
  id: number;
  bank_version: number;
  answers: Record<string, string>;
  override_reason: string | null;
  saved_at: string;
};

const labels: Record<PatientLanguage, Record<string, string>> = {
  en: {
    yes: "Yes",
    no: "No",
    written: "Written",
    verbal: "Verbal",
    select: "Select",
    title: "Visit preparation interview",
    save: "Save interview",
    sample: "Synthetic demonstration questions · clinical validation pending",
  },
  hi: {
    yes: "हाँ",
    no: "नहीं",
    written: "लिखित",
    verbal: "मौखिक",
    select: "चुनें",
    title: "मुलाक़ात की तैयारी के प्रश्न",
    save: "प्रश्नों के उत्तर सहेजें",
    sample: "प्रदर्शन के लिए कृत्रिम प्रश्न · नैदानिक सत्यापन बाकी है",
  },
  mr: {
    yes: "होय",
    no: "नाही",
    written: "लेखी",
    verbal: "तोंडी",
    select: "निवडा",
    title: "भेटीच्या तयारीचे प्रश्न",
    save: "उत्तरे जतन करा",
    sample: "प्रात्यक्षिकासाठी कृत्रिम प्रश्न · क्लिनिकल प्रमाणीकरण बाकी आहे",
  },
};

export function VisitInterview({
  branch,
  visit,
  language,
  route,
  editable,
  bank,
  history,
}: {
  branch: string;
  visit: string;
  language: PatientLanguage;
  route: "patient" | "doctor";
  editable: boolean;
  bank: { version: number; questions: InterviewQuestion[] };
  history: InterviewRun[];
}) {
  const latest = history[0];
  const [answers, setAnswers] = useState(latest?.answers ?? {});
  const { visible, accepted, complete } = interviewBranch(
    bank.questions,
    answers,
  );
  const copy = labels[language];
  return (
    <section className="brand-panel space-y-3 p-4" lang={language}>
      <h2 className="font-semibold">{copy.title}</h2>
      <p className="text-sm text-muted-foreground">{copy.sample}</p>
      {editable && (
        <form action={saveCare} className="space-y-3">
          {Object.entries({
            route,
            action: "interview",
            location: branch,
            visit,
            bank: bank.version,
            previous: latest?.id ?? 0,
            answers: JSON.stringify(accepted),
          }).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <progress
            className="w-full"
            aria-label={copy.title}
            value={Object.keys(accepted).length}
            max={visible.length}
          />
          {visible.map((question) => (
            <label key={question.key} className="block text-sm">
              {question.prompt[language]}
              <select
                className="field"
                value={accepted[question.key] ?? ""}
                onChange={({ target }) =>
                  setAnswers(
                    interviewBranch(bank.questions, {
                      ...accepted,
                      [question.key]: target.value,
                    }).accepted,
                  )
                }
              >
                <option value="">{copy.select}</option>
                {question.options.map((value) => (
                  <option key={value} value={value}>
                    {copy[value] ?? value}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {route === "doctor" && (
            <label className="block text-sm">
              Reason for override
              <input
                className="field"
                name="override"
                minLength={3}
                maxLength={500}
                required
              />
            </label>
          )}
          <button className="button" disabled={!complete}>
            {copy.save}
          </button>
        </form>
      )}
      {history.map((entry) => (
        <details key={entry.id} className="border-t border-border pt-2 text-sm">
          <summary className="cursor-pointer">
            <time dateTime={entry.saved_at}>
              {entry.saved_at.slice(0, 16).replace("T", " ")} UTC
            </time>{" "}
            · v{entry.bank_version}
          </summary>
          <dl className="mt-2">
            {bank.questions
              .filter((item) => item.key in entry.answers)
              .map((item) => (
                <div key={item.key}>
                  <dt>{item.prompt[language]}</dt>
                  <dd className="font-semibold">
                    {copy[entry.answers[item.key]] ?? entry.answers[item.key]}
                  </dd>
                </div>
              ))}
          </dl>
          {entry.override_reason && route === "doctor" && (
            <p>{entry.override_reason}</p>
          )}
        </details>
      ))}
    </section>
  );
}
