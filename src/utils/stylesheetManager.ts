import bootstrapCssUrl from 'bootstrap/dist/css/bootstrap.min.css?url';
import indexCssUrl from '../index.css?url';
import ffUiThemeCssUrl from '../styles/ff-ui-theme.css?url';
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
 * Bootstrap / legacy CSS + FF UI theme and Admin HeroUI never share CSSOM rules.
 */
export const syncPortalStylesheets = (isAdminRoute: boolean) => {
  if (isAdminRoute) {
    unmountLink('legacy-bootstrap-css');
    unmountLink('legacy-index-css');
    unmountLink('ff-ui-theme-css');
    if (typeof document !== 'undefined') {
      document.body.classList.remove('ff-ui-portal');
    }
    mountLink('admin-heroui-css', adminHerouiCssUrl);
  } else {
    unmountLink('admin-heroui-css');
    // Strict order: Bootstrap -> index.css -> ff-ui-theme.css
    mountLink('legacy-bootstrap-css', bootstrapCssUrl);
    mountLink('legacy-index-css', indexCssUrl);
    mountLink('ff-ui-theme-css', ffUiThemeCssUrl);
    if (typeof document !== 'undefined') {
      document.body.classList.add('ff-ui-portal');
    }
  }
};
