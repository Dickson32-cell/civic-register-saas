import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service — CivicData",
  description:
    "The agreement between CivicData and the companies, institutions and individuals who use it.",
};

// Terms — the legal shield of the platform. Plain language, complete coverage:
// what the service is, who is responsible for lawful data collection, how data
// is kept confidential, what happens with money, misuse, liability and disputes.
// The operator name is RameTech Consultancy and Creative Ltd, the company
// behind CivicData. Ghana law governs the platform.

const SECTIONS: { h: string; p: string[] }[] = [
  {
    h: "1. About these terms",
    p: [
      "These Terms of Service are an agreement between you and CivicData, operated by RameTech Consultancy and Creative Ltd (\"CivicData\", \"we\", \"us\"). By creating a workspace or using this platform you accept these terms. If you do not accept them, do not use the service.",
      "A \"company\" is the institution, business, congregation, association or office that creates a workspace. A \"user\" is any person who signs in under that company, including its administrator and staff.",
    ],
  },
  {
    h: "2. What CivicData does",
    p: [
      "CivicData is a record-keeping service. It gives each company a private workspace where its own staff record people, premises, bills, payments received outside the system, inspections, complaints and other operational records. It adds serial numbers, an audit trail, exports, and optional paid extras such as staff seats, branding and a bill designer.",
      "CivicData never holds, receives, transmits or is a custodian of money. Any payment a customer of the company makes is received by the company itself, outside this system.",
    ],
  },
  {
    h: "3. Your account",
    p: [
      "You choose your own administrator username and password. You are responsible for keeping the password secret, for the actions taken under your accounts, and for revoking access when staff leave. Administrators decide what their staff can see and do through roles.",
      "One workspace per company. You may not create workspaces to circumvent restrictions, and you may not attempt to reach another company's workspace.",
    ],
  },
  {
    h: "4. Your data is yours",
    p: [
      "Records entered into a workspace belong to that company. CivicData stores and processes them only to provide the service. You can export your data to Excel at any time, and you may request a copy or the deletion of your whole workspace by contacting the platform team.",
      "On deletion of a workspace, its records are removed from the live database. Serial numbers of that workspace retire with it and are never reassigned to another company, so historical documents stay trustworthy.",
    ],
  },
  {
    h: "5. Lawful collection is your responsibility",
    p: [
      "The people, premises and events recorded in a workspace about real individuals are personal data. The company collecting them is the data controller: it must collect lawfully, fairly and for a purpose people were told about, and it must comply with the Data Protection Act, 2012 (Act 843) of Ghana and any other law that applies to it.",
      "CivicData is a processor of those records: it stores and processes them strictly on the company's instruction. You agree not to enter data you are not permitted to collect, and to indemnify CivicData against claims arising from data a company or its staff collected unlawfully.",
    ],
  },
  {
    h: "6. Confidentiality and security",
    p: [
      "Every company's workspace is isolated: data can only be reached through that company's own sign-ins, and staff roles limit what each person sees. Transmissions are encrypted, and the underlying database is encrypted at rest.",
      "CivicData personnel can access the service only for maintenance, support and security tasks, only where necessary, and only on your request or for the running of the service. Platform personnel are bound by confidentiality and do not read, copy, sell, advertise against or share company data.",
      "We will not disclose a company's data to a third party except where the law compels it, and where compelled by lawful order we will, where the law allows, tell the company beforehand.",
      "If a breach of confidentiality affects a workspace, we will inform the company without undue delay and work with it on remediation.",
    ],
  },
  {
    h: "7. Money for paid services",
    p: [
      "Data collection is free. Paid extras (more staff seats, custom logo and branding, the bill designer and other services) are agreed directly with the platform team and are unlocked with a key after payment. There are no automatic charges, no subscriptions and no card stored by us.",
      "An unlocked extra stays unlocked for the period agreed. Records collected remain yours even if an extra later expires.",
    ],
  },
  {
    h: "8. Acceptable use",
    p: [
      "You agree not to use CivicData to break any law, to harass anyone, to record anything you have no right or reason to record, to overload or interfere with the service, to probe or attack other workspaces, or to attempt to identify platform infrastructure in a way that would undermine its security.",
      "We may suspend a workspace that repeatedly breaches these rules until the breach is fixed, or end this agreement for serious or repeated breaches.",
    ],
  },
  {
    h: "9. Availability, backups and support",
    p: [
      "We run the service with professional hosting and daily backups, but the service is provided on a best-effort basis with no promise of uninterrupted availability. Maintenance and third-party outages can interrupt it. Support channels are printed on your invoices, receipts and unlock messages.",
    ],
  },
  {
    h: "10. Limits of our responsibility",
    p: [
      "CivicData is a tool; decisions made with it are yours. We are not liable for the lawfulness of data a company collects, the conduct of its staff, or business outcomes.",
      "To the fullest extent the law allows, our total liability for any claim connected to the service is limited to the amount the company paid us for paid services in the twelve months before the claim (or a small, reasonable amount where the company paid nothing). We are never liable for lost profit or indirect damage. Nothing in these terms limits liability that cannot legally be limited.",
    ],
  },
  {
    h: "11. Ending the service",
    p: [
      "A company can stop using the service at any time and may request export and deletion of its workspace. We may suspend for non-payment of agreed fees (recorded work stays intact until settled), or end this agreement by notice for serious or repeated breach.",
      "Before any end-of-service deletion we will offer a reasonable window for the company to export its data.",
    ],
  },
  {
    h: "12. Changes to these terms",
    p: [
      "We may update these terms as the platform grows. The updated text is published on this page with a new date. Material changes to what a company pays, or to how its data is handled, are announced to administrators before they take effect. Continuing to use the service after an update means accepting the updated terms.",
    ],
  },
  {
    h: "13. Data protection registration and contact",
    p: [
      "CivicData processes personal data under the Data Protection Act, 2012 (Act 843) as a processor on behalf of the companies that own their records. Questions, complaints, data subject requests routed through a company, export copies or workspace deletion: reach the platform team on the support line printed on your invoices, receipts and unlock messages.",
      "These terms are governed by the laws of the Republic of Ghana, and the courts of Ghana have jurisdiction over disputes connected to the service.",
    ],
  },
];

export default function TermsPage() {
  return (
    <main style={{ maxWidth: 780, width: "100%", boxSizing: "border-box", margin: "0 auto", padding: "30px 22px 50px" }}>
      <h1 style={{ fontSize: 24, color: "#122447", marginBottom: 4 }}>Terms of Service</h1>
      <p style={{ fontSize: 13.5, color: "#5b6b86", marginBottom: 22 }}>
        Plain language. Last updated 3 December 2026.
      </p>
      {SECTIONS.map((s) => (
        <section key={s.h} style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 16, color: "#1c3f6e", marginBottom: 6 }}>{s.h}</h2>
          {s.p.map((x, i) => (
            <p key={i} style={{ fontSize: 14, lineHeight: 1.65, color: "#33415c", marginBottom: 8 }}>
              {x}
            </p>
          ))}
        </section>
      ))}
      <p style={{ fontSize: 12.5, color: "#8a97a8", marginTop: 26 }}>
        See also our Privacy page, which explains what data is stored and how it is kept confidential.
      </p>
    </main>
  );
}
