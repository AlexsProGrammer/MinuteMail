// The app uses a HashRouter, so the route belongs after the "#".
export function inviteUrl(token: string): string {
  return `${window.location.origin}${window.location.pathname}#/register?invite=${token}`;
}
