import { redirect } from "next/navigation";

/** Access control has no landing page of its own: it opens on the users list. */
export default function PermissionsPage() {
  redirect("/permissions/users");
}
