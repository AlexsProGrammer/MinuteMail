let page: string | undefined;
let unread = 0;

function render() {
  const name = page ? `${page} · MinuteMail` : 'MinuteMail';
  document.title = unread > 0 ? `(${unread}) ${name}` : name;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  const href = unread > 0 ? '/favicon-unread.svg' : '/favicon.svg';
  if (icon && icon.getAttribute('href') !== href) icon.setAttribute('href', href);
}

export function setPageTitle(next?: string) {
  page = next;
  render();
}

/** Shown in front of the title and as a dot on the favicon. */
export function setUnreadTotal(next: number) {
  unread = next;
  render();
}
