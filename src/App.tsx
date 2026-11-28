import { siteTitle } from './site';

export function App() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 720, margin: '40px auto', padding: '0 16px' }}>
      <h1>{siteTitle}</h1>
      <p>Straight-beam solver for Scienza delle costruzioni — under construction.</p>
    </main>
  );
}
