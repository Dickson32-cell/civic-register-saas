import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Field toolkit — CivicData",
  description:
    "The forms, digital tools, equipment and record-keeping methods environmental health officers use in the field, and how CivicData mirrors each one.",
};

// Toolkit — a public product page. It shows the standard field practice of an
// environmental health team (forms, tools, equipment, surveillance, records)
// and maps each item onto what the CivicData system already does: registers
// with audited serials, GPS capture, photo evidence, offline work, exports.
// Same logic as the landing: server-rendered, plain styles, product voice,
// no customer names, no sign-in wall.

const CATEGORIES: { title: string; intro: string; items: [string, string][]; system: string }[] = [
  {
    title: "Inspection and survey forms",
    intro:
      "The paper core of every field day. Each form type feeds a register, and each register is what CivicData digitises with audited serials.",
    items: [
      ["Inspection checklists", "Premises like food vendors, restaurants, markets, schools, abattoirs and hotels, covering hygiene, waste handling, water supply and toilet facilities."],
      ["Household sanitation survey forms", "Toilet type, waste disposal method, water source, drainage and presence of vectors, household by household."],
      ["Questionnaires and interview guides", "Structured questions for residents, food handlers or business owners."],
      ["Notices and registers", "Nuisance complaint registers, abatement notices and premises registers that become records for follow-up."],
    ],
    system: "In CivicData these become registers with serials that never collide or repeat, an approval trail for every edit, and printable records for follow-up.",
  },
  {
    title: "Digital data collection tools",
    intro:
      "Officers already collect on phones and tablets. CivicData is designed to be the system of record those tools feed, not another island of data.",
    items: [
      ["Mobile data apps", "KoboToolbox, ODK (Open Data Kit), SurveyCTO or Google Forms let officers fill forms on a phone or tablet offline and upload later."],
      ["GPS capture", "Phone GPS to map locations of refuse dumps, open defecation sites, boreholes or premises inspected."],
      ["Photo evidence", "Cameras and phone photos for nuisances, poor sanitation or illegal dumping."],
      ["Spreadsheets and databases", "Excel and DHIS2-style storage for analysing results."],
    ],
    system: "CivicData captures GPS with every record, accepts photo evidence and works from any phone with weak network, then exports to Excel whenever a database or analysis needs the data.",
  },
  {
    title: "Field measurement equipment",
    intro:
      "Instrument readings give inspections their numbers. CivicData holds the results next to the record they belong to.",
    items: [
      ["Water testing kits", "pH, chlorine residual, turbidity and bacteriological tests such as E. coli and coliform kits."],
      ["Food thermometers", "Storage and cooking temperature checks."],
      ["Sound level meters", "Noise nuisance complaints."],
      ["Air quality monitors", "Dust, smoke or particulate matter readings."],
      ["Light and humidity/temperature meters", "Workplace and housing condition checks."],
      ["Sampling bottles and containers", "Water, food or soil samples carried to a laboratory."],
    ],
    system: "Readings, sample references and findings are recorded on the same audited record, so an inspection, its evidence and its readings live together.",
  },
  {
    title: "Vector and pest surveillance tools",
    intro:
      "Surveillance produces counts and locations, exactly the data a register system is made to hold.",
    items: [
      ["Larval dippers and pipettes", "Mosquito breeding site surveys."],
      ["Traps", "Rodent, fly or mosquito surveillance."],
      ["Flashlights and inspection mirrors", "Checking drains, storage areas and hidden corners."],
    ],
    system: "Survey results are recorded with location and follow-up action on the same record trail, so a breeding site found today is a follow-up task tomorrow.",
  },
  {
    title: "Observation and record-keeping methods",
    intro:
      "The habits that hold the system together on paper today: observation, spot checks, logbooks and community reports.",
    items: [
      ["Direct observation", "Recorded during routine inspections."],
      ["Spot checks and unannounced visits", "Unscheduled verification of earlier findings."],
      ["Logbooks and field notebooks", "Daily activity records."],
      ["Community reports", "Complaints and community-led total sanitation (CLTS) monitoring."],
    ],
    system: "Every action is audited by name and time in CivicData, which turns the logbook habit into a permanent, exportable trail. Community reports enter the same register and get case numbers.",
  },
];

export default function ToolkitPage() {
  return (
    <div style={{ minHeight: "100vh", background: "var(--paper, #f7f7f5)", color: "var(--ink, #1c2430)", display: "flex", flexDirection: "column" }}>
      <header style={{ background: "var(--navy, #1c3f6e)", color: "#fff", padding: "14px 18px", width: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="CivicData logo" style={{ width: 38, height: 38, borderRadius: 8, background: "#fff" }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>CivicData</div>
            <div style={{ fontSize: 11, opacity: 0.75, letterSpacing: 1 }}>DATA COLLECTION PLATFORM</div>
          </div>
        </div>
        <a href="/" style={{ color: "#fff", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 8, padding: "8px 16px", fontSize: 14, textDecoration: "none" }}>
          Home
        </a>
      </header>

      <main style={{ maxWidth: 860, width: "100%", boxSizing: "border-box", margin: "0 auto", padding: "30px 20px", flex: 1 }}>
        <h1 style={{ fontSize: 26, lineHeight: 1.3, marginBottom: 8 }}>
          The field toolkit behind every record
        </h1>
        <p style={{ fontSize: 15, opacity: 0.85, lineHeight: 1.6, maxWidth: 720 }}>
          Environmental health officers use a mix of paper forms, digital tools and field
          equipment to collect data. CivicData mirrors that practice: every form, register,
          instrument reading and observation method below has a place in the system, with
          audited serials, location capture, photo evidence and Excel export.
        </p>

        <div style={{ display: "grid", gap: 16, marginTop: 24 }}>
          {CATEGORIES.map((c) => (
            <section key={c.title} style={{ background: "#fff", border: "1px solid var(--line, #e3e5ea)", borderRadius: 12, padding: "18px 20px" }}>
              <h2 style={{ fontSize: 17, margin: "0 0 6px" }}>{c.title}</h2>
              <p style={{ fontSize: 13.5, opacity: 0.75, margin: "0 0 12px", lineHeight: 1.55 }}>{c.intro}</p>
              <div style={{ display: "grid", gap: 9 }}>
                {c.items.map(([t, d]) => (
                  <div key={t} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <span style={{ minWidth: 8, height: 8, borderRadius: 8, background: "var(--blue, #3e7bfa)", marginTop: 6 }} />
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{t}</div>
                      <div style={{ fontSize: 12.5, opacity: 0.75, lineHeight: 1.5 }}>{d}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 12, borderTop: "1px solid var(--line, #e3e5ea)", paddingTop: 10, fontSize: 13 }}>
                <span style={{ fontWeight: 700, color: "var(--navy, #1c3f6e)" }}>In CivicData: </span>
                <span style={{ opacity: 0.8 }}>{c.system}</span>
              </div>
            </section>
          ))}
        </div>

        <div style={{ textAlign: "center", margin: "28px 0 8px" }}>
          <a href="/signup" className="btn btn-primary" style={{ display: "inline-block", background: "var(--navy, #1c3f6e)", color: "#fff", padding: "12px 22px", fontSize: 15, textDecoration: "none", borderRadius: 8 }}>
            Start collecting data — free
          </a>
        </div>
      </main>

      <footer style={{ padding: "16px 20px", width: "100%", boxSizing: "border-box", fontSize: 12, opacity: 0.6, textAlign: "center" }}>
        Powered by CivicData — records only, never custody. · <a href="/privacy" style={{ color: "inherit" }}>Privacy</a> · <a href="/terms" style={{ color: "inherit" }}>Terms of Service</a>
      </footer>
    </div>
  );
}
