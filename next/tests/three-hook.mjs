// three を、ブラウザーの importmap と同じ場所から読み込む
import { registerHooks } from 'node:module';
const V = new URL('../vendor/three/', import.meta.url);
registerHooks({ resolve: (s, c, next) => s === 'three' ? next(new URL('three.module.min.js', V).href, c) : s.startsWith('three/addons/') ? next(new URL(s.replace('three/addons/', 'addons/'), V).href, c) : next(s, c) });
