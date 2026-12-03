"use client";

import { useState } from "react";

const steps = [
  [
    "Patient registration",
    "Receptionist",
    "Avery Patel’s synthetic profile is created using a verified demo account email.",
  ],
  [
    "Appointment booking",
    "Patient",
    "Avery selects an available slot at the demo clinic.",
  ],
  [
    "Clinical intake",
    "Patient",
    "Avery enters a concern and confirms the intake in their own words.",
  ],
  [
    "Reception check-in",
    "Receptionist",
    "Reception checks Avery in for the booked appointment.",
  ],
  [
    "Queue management",
    "Receptionist",
    "Avery appears in the branch queue and is called when the doctor is ready.",
  ],
  [
    "Doctor consultation",
    "Doctor",
    "The assigned clinician opens the encounter and reviews the submitted intake.",
  ],
  [
    "SOAP documentation",
    "Doctor",
    "The clinician manually records the subjective, objective, assessment, and plan sections.",
  ],
  [
    "Evidence review",
    "Doctor",
    "The clinician checks the note against the original intake. Claim-level automated verification is planned.",
  ],
  [
    "Prescription management",
    "Doctor",
    "The clinician can document medication details as part of the record.",
  ],
  [
    "Clinician approval",
    "Doctor",
    "The clinician completes the review and approves the saved version.",
  ],
  [
    "Patient record release",
    "Patient",
    "After an authorized release, Avery can read and print the record in the patient portal.",
  ],
] as const;

export function ProductJourney() {
  const [selected, setSelected] = useState(0);
  const [title, role, description] = steps[selected];

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(14rem,1fr)_2fr]">
      <nav aria-label="Product journey steps" className="brand-panel p-3">
        <ol className="grid gap-1 sm:grid-cols-2 md:grid-cols-1">
          {steps.map(([name], index) => (
            <li key={name}>
              <button
                type="button"
                aria-current={index === selected ? "step" : undefined}
                onClick={() => setSelected(index)}
                className={`w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium ${index === selected ? "bg-primary text-white" : "hover:bg-emerald-50"}`}
              >
                {name}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="brand-panel flex min-h-72 flex-col justify-between p-5 sm:p-8">
        <div role="status" aria-atomic="true">
          <p className="text-sm font-semibold text-primary">
            {role} · Step {selected + 1} of {steps.length}
          </p>
          <h2 className="mt-3 text-2xl font-semibold">{title}</h2>
          <p className="mt-3 max-w-lg leading-7 text-muted-foreground">
            {description}
          </p>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            className="button button-outline"
            onClick={() => setSelected(selected - 1)}
            disabled={selected === 0}
          >
            Previous step
          </button>
          {selected === steps.length - 1 ? (
            <button
              type="button"
              className="button"
              onClick={() => setSelected(0)}
            >
              Restart tour
            </button>
          ) : (
            <button
              type="button"
              className="button"
              onClick={() => setSelected(selected + 1)}
            >
              Next step
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
