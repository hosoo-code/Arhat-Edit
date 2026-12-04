import AccountEditor from "@/components/editor/AccountEditor";
import { getAccess, getRemoteTemplates } from "@/lib/access";

export const dynamic = "force-dynamic";

export const metadata = { title: "Editor — ARHAT EDIT" };

export default async function EditorPage() {
  const [access, remoteTemplates] = await Promise.all([getAccess(), getRemoteTemplates()]);
  return <AccountEditor access={access} remoteTemplates={remoteTemplates} />;
}
