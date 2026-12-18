import { redirect } from "next/navigation";

/** Monitoring starts at the task history; the system log has its own page. */
export default function LogsPage() {
  redirect("/logs/tasks");
}
