import { permanentRedirect } from "next/navigation";

// The Privacy Policy is now part of the single Terms of Service page.
export default function PrivacyPage() {
  permanentRedirect("/terms#privacy");
}
