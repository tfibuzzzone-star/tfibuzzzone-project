import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/outfit/wght.css';
import '../styles.css';
import { App } from './app.jsx';
import { SessionProvider } from './session.jsx';

createRoot(document.getElementById('root')).render(
  <BrowserRouter><SessionProvider><App /></SessionProvider></BrowserRouter>,
);
