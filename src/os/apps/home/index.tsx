/*
 * Stub for the "home" app. The coder who owns this folder replaces it.
 * Keep the default export and the AppProps contract from src/os/types.ts.
 * It shows how an app reads the content model and calls the shell.
 */
import { headlineResults, identity } from '../../../content/site';
import type { AppProps } from '../../types';

export default function HomeApp({ os }: AppProps) {
  return (
    <section className="app-stub">
      <h2>Home</h2>
      <p>{identity.name}</p>
      <p>{identity.headline}</p>
      <ul>
        {headlineResults.map((result) => (
          <li key={result.id}>{result.sentence}</li>
        ))}
      </ul>
      <p>
        <button type="button" className="btn" onClick={() => os.openApp('contact')}>
          Contact
        </button>
      </p>
    </section>
  );
}
