export const patientLanguages = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
} as const;
export type PatientLanguage = keyof typeof patientLanguages;

export const patientCopy = {
  en: {
    portal: "Patient portal",
    account: "Account workspace",
    notifications: "Notifications",
    booking: "Book an appointment",
    released: "Released records",
    intake: "Visit intake",
    confirm: "Confirm intake",
    complaint: "Chief complaint",
    symptoms: "Symptoms",
    duration: "Duration",
    severity: "Severity (0–10)",
    medications: "Current medications",
    allergies: "Allergies",
    history: "Relevant history",
    consent:
      "I confirm this information and consent to share it with the clinical team.",
  },
  hi: {
    portal: "रोगी पोर्टल",
    account: "खाता कार्यक्षेत्र",
    notifications: "सूचनाएँ",
    booking: "अपॉइंटमेंट लें",
    released: "जारी किए गए रिकॉर्ड",
    intake: "मुलाक़ात की प्रारंभिक जानकारी",
    confirm: "जानकारी की पुष्टि करें",
    complaint: "मुख्य शिकायत",
    symptoms: "लक्षण",
    duration: "अवधि",
    severity: "गंभीरता (0–10)",
    medications: "वर्तमान दवाएँ",
    allergies: "एलर्जी",
    history: "प्रासंगिक चिकित्सा इतिहास",
    consent:
      "मैं इस जानकारी की पुष्टि करता/करती हूँ और इसे चिकित्सा दल के साथ साझा करने की सहमति देता/देती हूँ।",
  },
  mr: {
    portal: "रुग्ण पोर्टल",
    account: "खाते कार्यक्षेत्र",
    notifications: "सूचना",
    booking: "भेटीची वेळ ठरवा",
    released: "जारी केलेल्या नोंदी",
    intake: "भेटीपूर्वीची माहिती",
    confirm: "माहितीची पुष्टी करा",
    complaint: "मुख्य तक्रार",
    symptoms: "लक्षणे",
    duration: "कालावधी",
    severity: "तीव्रता (0–10)",
    medications: "सध्याची औषधे",
    allergies: "अॅलर्जी",
    history: "संबंधित वैद्यकीय इतिहास",
    consent:
      "मी या माहितीची पुष्टी करतो/करते आणि ती वैद्यकीय पथकासोबत शेअर करण्यास संमती देतो/देते.",
  },
} satisfies Record<PatientLanguage, Record<string, string>>;
