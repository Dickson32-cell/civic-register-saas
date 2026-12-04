import type { Metadata } from "next";
import SupportGate from "./SupportGate";

export const metadata: Metadata = {
  title: "CivicData Support — Company requests",
};

export default function SupportPage() {
  return <SupportGate />;
}
