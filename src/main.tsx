import { createRoot } from 'react-dom/client';
import { App } from './react/App';
import './styles.css';
import './site/styles/collection-relations.css';
import './site/styles/discovery.css';
import './site/styles/directory-person-picker.css';
import './site/styles/synchronicity.css';
import './site/styles/places.css';
import './site/styles/person-roster.css';
import './site/styles/place-map.css';
import './site/styles/wave4.css';
import './site/styles/study.css';

const deepLink = new URLSearchParams(location.search).get('path');
if (deepLink?.startsWith('/') && !deepLink.startsWith('//') && !deepLink.includes('\\')) {
  const query = new URLSearchParams(location.search);
  query.delete('path');
  const suffix = query.toString();
  history.replaceState(history.state, '', `${deepLink}${suffix ? `?${suffix}` : ''}${location.hash}`);
}

const mount = document.getElementById('app');
if (!mount) throw new Error('缺少 React 挂载节点');
const prerenderedEl = mount.querySelector<HTMLElement>('#site-page');
const initialPrerender =
  location.search === '' &&
  prerenderedEl &&
  prerenderedEl.innerHTML.trim().length > 0 &&
  !prerenderedEl.querySelector('.lt-state-page')
    ? { path: location.pathname.replace(/\/+$/, '') || '/', html: prerenderedEl.innerHTML }
    : null;
createRoot(mount).render(<App initialPrerender={initialPrerender} />);
