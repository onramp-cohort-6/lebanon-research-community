import { redirect } from 'next/navigation';

export default function WorkspacesRedirect() {
  redirect('/library?tab=workspaces');
}
