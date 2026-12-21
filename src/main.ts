import './styles/tokens.css';
import './styles/base.css';
import './styles/screens.css';
import { content } from './content';
import { App } from './ui/app';

const root = document.getElementById('app')!;
new App(root, content).start();

// keep iOS from rubber-banding the whole page while still allowing scroll inside lists
document.addEventListener('gesturestart', (e) => e.preventDefault());
