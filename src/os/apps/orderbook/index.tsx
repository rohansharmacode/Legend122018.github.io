/*
 * Market maker (MM). A toy market-making model that runs in the browser.
 *
 * The window opens on a poster: the real project's facts and one button. The engine and
 * the panel are a separate chunk that loads only when the visitor presses that button.
 * The only real figures in this window are the ones from the content model.
 */
import { useId, useState, type ComponentType } from 'react';
import { getProject } from '../../../content/site';
import { getApp } from '../../registry';
import type { AppProps, OsApi } from '../../types';
import './orderbook.css';

type PanelComponent = ComponentType<{ os: OsApi }>;

type Phase =
  | { name: 'poster' }
  | { name: 'loading' }
  | { name: 'error' }
  | { name: 'ready'; Panel: PanelComponent };

export default function OrderBookApp({ os }: AppProps) {
  const [phase, setPhase] = useState<Phase>({ name: 'poster' });
  const titleId = useId();
  const project = getProject('market-making-simulator');

  const load = () => {
    if (phase.name === 'loading') {
      return;
    }
    setPhase({ name: 'loading' });
    import('./Panel').then(
      (module) => setPhase({ name: 'ready', Panel: module.default }),
      () => setPhase({ name: 'error' }),
    );
  };

  return (
    <section className="orderbook" aria-labelledby={titleId}>
      <h2 id={titleId} className="orderbook__title">
        {getApp('orderbook').title}
      </h2>
      <p className="orderbook__label">
        Toy model running in your browser. The real simulator is in Python.
      </p>

      {phase.name === 'ready' ? (
        <phase.Panel os={os} />
      ) : (
        <div className="orderbook__poster">
          {project && (
            <ul className="orderbook__facts">
              <li>
                <strong>{project.name}.</strong> {project.summary}
              </li>
              {project.builtWith.length > 0 && <li>Built with {project.builtWith.join(', ')}.</li>}
              <li>{project.result}</li>
            </ul>
          )}
          <button type="button" className="btn btn--primary" onClick={load}>
            Run toy model
          </button>
          <p className="orderbook__status" role="status">
            {phase.name === 'loading' && 'Loading the toy model.'}
            {phase.name === 'error' && 'The toy model failed to load. The facts above still stand.'}
          </p>
        </div>
      )}

      <footer className="orderbook__foot">
        <p>
          The real simulator also models latency, queue priority across 4 market makers and fees.
          This toy does not.
        </p>
        {project && phase.name === 'ready' && (
          <p>
            <strong>Real results.</strong> {project.result}
          </p>
        )}
        {project && (
          <div className="orderbook__links">
            <button
              type="button"
              className="btn"
              onClick={() => os.openApp('viewer', { id: project.id })}
            >
              Project details
            </button>
            {project.link && (
              <a className="btn" href={project.link} target="_blank" rel="noopener noreferrer">
                GitHub <span className="visually-hidden">(opens in a new tab)</span>
              </a>
            )}
          </div>
        )}
      </footer>
    </section>
  );
}
