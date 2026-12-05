import bootstrapCssUrl from 'bootstrap/dist/css/bootstrap.min.css?url';
import indexCssUrl from '../index.css?url';
import adminHerouiCssUrl from '../admin-heroui.css?url';

const mountLink = (id: string, href: string) => {
  if (typeof document === 'undefined') return;
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }
  link.disabled = false;
};

const unmountLink = (id: string) => {
  if (typeof document === 'undefined') return;
  const link = document.getElementById(id) as HTMLLinkElement | null;
  if (link) {
    link.disabled = true;
    link.remove();
  }
};

/**
 * Strictly mounts ONLY the stylesheets needed for the active portal so
 * Bootstrap / legacy CSS and HeroUI v3 / Tailwind v4 never share CSSOM rules.
 */
export const syncPortalStylesheets = (isAdminRoute: boolean) => {
  if (isAdminRoute) {
    unmountLink('legacy-bootstrap-css');
    unmountLink('legacy-index-css');
    mountLink('admin-heroui-css', adminHerouiCssUrl);
  } else {
    unmountLink('admin-heroui-css');
    // Strict order: Bootstrap FIRST, then index.css (so index.css overrides Bootstrap)
    mountLink('legacy-bootstrap-css', bootstrapCssUrl);
    mountLink('legacy-index-css', indexCssUrl);
  }
};
