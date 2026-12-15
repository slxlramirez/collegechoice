import { redirect } from "next/navigation";

// The walkthrough starts with the story.
export default function SpecialCircumstancesPage() {
  redirect("/aid/special-circumstances/tell");
}
