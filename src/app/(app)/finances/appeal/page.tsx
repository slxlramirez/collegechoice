import { redirect } from "next/navigation";

// Special circumstances moved under Financial aid; old links and bookmarks land there.
export default function OldAppealPage() {
  redirect("/aid/special-circumstances");
}
