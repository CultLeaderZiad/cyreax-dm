import { redirect } from "next/navigation"
import { getSessionUser } from "@/lib/auth"
import DashboardShell from "./dashboard-shell"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const account = await getSessionUser()
  if (!account) redirect("/login")
  return <DashboardShell>{children}</DashboardShell>
}
