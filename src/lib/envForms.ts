// Per-record-type environmental form schemas — the single source of truth.
// The create/edit API validates kindData against these definitions and the
// environmental desk renders its forms from them, so a record type always
// means the same fields wherever it appears.

export type EnvFieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "select" | "textarea";
  required?: boolean;
  options?: string[];
  max?: number; // character cap for text / textarea
  hint?: string;
};

export type EnvKindDef = {
  key: string; // builtin key, or "CUSTOM:<envkind-uuid>" for company types
  builtin: boolean;
  name: string; // tab label, e.g. "Inspections"
  tag: string; // serial prefix, e.g. INSP
  hint: string;
  colour: string;
  uploads: number; // max attachments per record (0 = type takes no photos)
  fields: EnvFieldDef[];
};

export const BUILTIN_KINDS: EnvKindDef[] = [
  {
    key: "INSPECTION",
    builtin: true,
    name: "Inspections",
    tag: "INSP",
    hint: "Premises checklists: food vendors, restaurants, markets, schools, abattoirs, hotels",
    colour: "#1c3f6e",
    uploads: 3,
    fields: [
      {
        key: "inspectionType",
        label: "Type of premises",
        type: "select",
        required: true,
        options: ["Food premises", "Market", "School", "Health facility", "Public toilet", "Abattoir", "Hotel / guest house", "Workshop / factory", "Household", "Other"],
      },
      { key: "inspectedOn", label: "Date of inspection", type: "date", required: true },
      {
        key: "compliance",
        label: "Compliance",
        type: "select",
        required: true,
        options: ["Satisfactory", "Satisfactory with remarks", "Needs improvement", "Poor", "Closed"],
      },
      {
        key: "followUp",
        label: "Follow-up",
        type: "select",
        required: true,
        options: ["None", "Re-inspection required", "Enforcement notice", "Referral"],
      },
      { key: "followUpDate", label: "Re-inspection / follow-up date", type: "date", hint: "Only when follow-up is needed" },
    ],
  },
  {
    key: "COMPLAINT",
    builtin: true,
    name: "Complaints",
    tag: "NUIS",
    hint: "Nuisance complaint register and follow-up",
    colour: "#b0322a",
    uploads: 2,
    fields: [
      {
        key: "category",
        label: "Complaint category",
        type: "select",
        required: true,
        options: ["Refuse / waste", "Sewage / liquid waste", "Noise", "Smoke / air pollution", "Water supply", "Food safety", "Mosquito or pest breeding", "Other"],
      },
      { key: "receivedOn", label: "Date received", type: "date", required: true },
      { key: "complainantName", label: "Complainant's name", type: "text", max: 120, hint: "Leave blank for an anonymous complaint" },
    ],
  },
  {
    key: "SURVEY",
    builtin: true,
    name: "Surveys",
    tag: "SURV",
    hint: "Household sanitation surveys and questionnaires",
    colour: "#0a6e43",
    uploads: 1,
    fields: [
      {
        key: "surveyType",
        label: "Survey type",
        type: "select",
        required: true,
        options: ["Household sanitation", "Water access", "Community awareness", "Market / vendors", "Other"],
      },
      { key: "conductedOn", label: "Date conducted", type: "date", required: true },
      { key: "respondents", label: "People surveyed", type: "number", required: true },
    ],
  },
  {
    key: "READING",
    builtin: true,
    name: "Field readings",
    tag: "READ",
    hint: "Water tests, thermometers, sound, air, light/humidity meters",
    colour: "#b88721",
    uploads: 1,
    fields: [
      {
        key: "readingType",
        label: "Reading taken",
        type: "select",
        required: true,
        options: ["Water: chlorine residual", "Water: turbidity", "Water: pH", "Water: level", "Temperature", "Sound level", "Air quality", "Light / humidity", "Other"],
      },
      { key: "readOn", label: "Date of reading", type: "date", required: true },
      { key: "value", label: "Measured value", type: "text", max: 40, required: true },
      { key: "unit", label: "Unit", type: "text", max: 20, hint: "e.g. mg/L, pH, dB, °C" },
      { key: "standard", label: "Standard / limit", type: "text", max: 80, hint: "e.g. WHO limit 0.2-0.5 mg/L" },
    ],
  },
  {
    key: "SURVEILLANCE",
    builtin: true,
    name: "Vector surveillance",
    tag: "VECT",
    hint: "Breeding sites, traps, drains and hidden corners",
    colour: "#7d3cf5",
    uploads: 2,
    fields: [
      {
        key: "vectorType",
        label: "Vector found",
        type: "select",
        required: true,
        options: ["Mosquito larvae", "Adult mosquitoes", "Rodents", "Houseflies", "Cockroaches", "Bedbugs", "Other"],
      },
      {
        key: "siteType",
        label: "Breeding / harbourage site",
        type: "select",
        required: true,
        options: ["Drain / gutter", "Containers", "Pond / pool", "Refuse dump", "Toilet area", "Compound", "Other"],
      },
      { key: "observedOn", label: "Date observed", type: "date", required: true },
      { key: "count", label: "Approx. count", type: "number" },
      { key: "actionTaken", label: "Control action taken", type: "text", max: 200, hint: "e.g. Larvicide applied; owner informed" },
    ],
  },
  {
    key: "LOGBOOK",
    builtin: true,
    name: "Logbook",
    tag: "LOG",
    hint: "Daily entries, spot checks, community reports, CLTS monitoring",
    colour: "#5b6b86",
    uploads: 0,
    fields: [
      { key: "entryOn", label: "Date of entry", type: "date", required: true },
      { key: "officerOnDuty", label: "Officer on duty", type: "text", max: 120 },
    ],
  },
];

export const BUILTIN_SERIAL_PREFIX: Record<string, string> = {
  INSPECTION: "INSP",
  COMPLAINT: "NUIS",
  SURVEY: "SURV",
  READING: "READ",
  SURVEILLANCE: "VECT",
  LOGBOOK: "LOG",
};

const BUILTIN_BY_KEY = new Map(BUILTIN_KINDS.map((k) => [k.key, k]));

export function builtinKind(key: string): EnvKindDef | null {
  return BUILTIN_BY_KEY.get(key) ?? null;
}

// Validate kindData against a form definition. Returns a clean object with
// only the declared keys, plus a list of human error lines.
export function validateKindData(
  def: EnvKindDef,
  input: unknown,
): { data: Record<string, string | number> | null; errors: string[] } {
  const errors: string[] = [];
  const out: Record<string, string | number> = {};
  const src =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  for (const f of def.fields) {
    const raw = src[f.key];
    const empty = raw === undefined || raw === null || String(raw).trim() === "";
    if (empty) {
      if (f.required) errors.push(`${f.label} is required`);
      continue;
    }
    if (f.type === "number") {
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        errors.push(`${f.label} must be a number`);
        continue;
      }
      if (Math.abs(n) > 1_000_000_000) {
        errors.push(`${f.label} is too large`);
        continue;
      }
      out[f.key] = n;
      continue;
    }
    const s = String(raw).trim();
    if (f.type === "select") {
      if (!f.options?.includes(s)) {
        errors.push(`${f.label}: choose one of the listed options`);
        continue;
      }
    } else if (f.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        errors.push(`${f.label} must be a date`);
        continue;
      }
    } else {
      const cap = f.max ?? 200;
      if (s.length > cap) {
        errors.push(`${f.label} is limited to ${cap} characters`);
        continue;
      }
    }
    out[f.key] = s;
  }
  if (errors.length) return { data: null, errors };
  return { data: out, errors: [] };
}

// Accepts a custom-kind fields JSON straight from the DB (or the builder)
// and coerces it into validated EnvFieldDef[]; unknown shapes are dropped.
export function sanitizeCustomFields(raw: unknown): EnvFieldDef[] {
  if (!Array.isArray(raw)) return [];
  const out: EnvFieldDef[] = [];
  for (const f of raw.slice(0, 6)) {
    if (!f || typeof f !== "object") continue;
    const o = f as Record<string, unknown>;
    const key = typeof o.key === "string" ? o.key.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 30) : "";
    const label = typeof o.label === "string" ? o.label.trim().slice(0, 60) : "";
    const type = typeof o.type === "string" ? o.type : "text";
    if (!key || !label) continue;
    if (!["text", "number", "date", "select", "textarea"].includes(type)) continue;
    const def: EnvFieldDef = {
      key,
      label,
      type: type as EnvFieldDef["type"],
      required: o.required === true,
      max: 200,
    };
    if (type === "select") {
      const options = Array.isArray(o.options)
        ? o.options.map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 12)
        : [];
      if (!options.length) continue;
      def.options = options;
    }
    if (type === "textarea") def.max = 600;
    out.push(def);
  }
  return out;
}
