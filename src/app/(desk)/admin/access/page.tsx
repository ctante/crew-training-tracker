import { redirect } from "next/navigation";

export default function StoreAccessPage() {
  redirect("/admin/users");
}
