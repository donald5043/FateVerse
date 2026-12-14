import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { installPreloadErrorRecovery } from './utils/sw-recovery';
import './index.css';

installPreloadErrorRecovery();

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  );
}

// 從舊的 GitHub Pages 網址轉過來、而且帶著舊資料時，先把資料搬進來，
// 並把網址換回原本的 #/路由，再交給 HashRouter。一般開站不會載入這段程式。
if (window.location.hash.startsWith('#ghp-import=')) {
  import('./utils/github-pages-import')
    .then(({ importFromGithubPages }) => importFromGithubPages())
    .catch(() => {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    })
    .finally(render);
} else {
  render();
}
