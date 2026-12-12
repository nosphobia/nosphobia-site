import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { 앱 } from './앱';
import 'virtual:토큰.css';
import './공통/글꼴.css';
import './공통/기본.css';

createRoot(document.getElementById('root')!).render(<StrictMode><앱 /></StrictMode>);
