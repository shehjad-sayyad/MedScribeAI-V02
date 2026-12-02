export const publicPages = {
  product: {
    title: "Product",
    summary: "A shared workflow for the complete patient visit.",
    body: "The MedScribeAI roadmap starts with booking and intake, then connects reception, clinician documentation and patient access.",
    links: [
      ["/features", "Explore features"],
      ["/demo", "Request a demo"],
    ],
  },
  features: {
    title: "Features",
    summary: "Clinic coordination, from scheduling to record release.",
    body: "Planned capabilities include appointment scheduling, visit queues, intake forms, clinician-reviewed SOAP notes and release of approved records to the patient portal.",
    links: [["/solutions", "Explore workspaces"]],
  },
  solutions: {
    title: "Solutions",
    summary: "Workspaces for healthcare teams and their patients.",
    body: "Explore how MedScribeAI plans to support different teams throughout a patient visit.",
    links: [
      ["/solutions/clinics", "Clinics"],
      ["/solutions/doctors", "Doctors"],
      ["/solutions/hospitals", "Hospitals"],
    ],
  },
  "solutions/clinics": {
    title: "For clinics",
    summary: "Coordinate front desk and clinical teams.",
    body: "The clinic workflow is designed to bring staff scheduling, patient registration, check-in and administration together.",
    links: [["/demo", "Request a demo"]],
  },
  "solutions/doctors": {
    title: "For doctors",
    summary: "Keep documentation under clinician control.",
    body: "The planned clinical workstation supports manual SOAP documentation and review before a record can be released.",
    links: [["/security", "Review the security approach"]],
  },
  "solutions/hospitals": {
    title: "For hospitals",
    summary: "Organization-scoped workflows for care teams.",
    body: "The architecture is designed around tenant separation and scoped staff roles. Hospital production deployments are outside the current academic evaluation.",
    links: [["/contact", "Contact the project"]],
  },
  technology: {
    title: "Technology",
    summary: "An online healthcare SaaS architecture.",
    body: "The application uses Next.js, strict TypeScript, and Supabase PostgreSQL and Auth. The academic roadmap includes a disabled-by-default gateway for future AI integrations.",
    links: [["/integrations", "View integrations"]],
  },
  integrations: {
    title: "Integrations",
    summary: "Core services and planned connections.",
    body: "Supabase provides database and identity integration. Transactional email and external AI adapters are planned. Clinical workflows are designed to work independently of AI.",
    links: [["/technology", "View technology"]],
  },
  security: {
    title: "Security",
    summary: "Identity, tenant boundaries and clinician-controlled release.",
    body: "The design uses Supabase Auth and PostgreSQL row-level security. Production security and clinical validation are pending. Use synthetic data during development and evaluation.",
    links: [["/privacy", "Read the privacy notice"]],
  },
  pricing: {
    title: "Pricing",
    summary: "Academic prototype",
    body: "The prototype has no paid plans. Contact the project for academic evaluation and demonstrations.",
    links: [["/demo", "Request a demo"]],
  },
  about: {
    title: "About",
    summary: "MedScribeAI is a final-year engineering project.",
    body: "The project explores cloud-native healthcare workflows and the groundwork for future clinician-directed AI tools.",
    links: [["/contact", "Contact the project"]],
  },
  resources: {
    title: "Resources",
    summary: "Learn about the project and its architecture.",
    body: "Find usage information, development status and the privacy approach.",
    links: [
      ["/docs", "Documentation"],
      ["/technology", "Technology"],
      ["/security", "Security"],
    ],
  },
  docs: {
    title: "Documentation",
    summary: "Getting started with the academic prototype.",
    body: "The public site can run independently. Account and inquiry features need a configured Supabase instance. Repository documentation covers setup and current implementation status.",
    links: [["/contact", "Contact the project"]],
  },
  privacy: {
    title: "Privacy notice",
    summary: "Synthetic data only.",
    body: "Account creation collects your email address. Inquiry forms collect your name, email address and message for responding to your request. Keep all patient information and health records out of these forms.",
    links: [["/contact", "Privacy inquiries"]],
  },
  terms: {
    title: "Evaluation terms",
    summary: "For academic evaluation.",
    body: "MedScribeAI is a software prototype. Use it with synthetic information and do not rely on it for patient care.",
    links: [["/privacy", "Read the privacy notice"]],
  },
} satisfies Record<
  string,
  { title: string; summary: string; body: string; links: [string, string][] }
>;
