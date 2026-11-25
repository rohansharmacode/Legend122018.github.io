/*
 * Orbit (ORB). A labelled sketch of the owner's iPhone app, not a screenshot.
 * The phone is line art with one empty numbered block per callout. No interface detail is invented.
 * One state. Every fact comes from the content model through sketch.ts.
 * The label, the block names and the link text are fixed by design spec 4.8.
 */
import { getProject } from '../../../content/site';
import type { AppProps } from '../../types';
import { orbitSketch, phoneLabel } from './sketch';
import './orbit.css';

export default function OrbitApp(_props: AppProps) {
  const project = getProject('orbit');
  if (!project) {
    return null;
  }
  const sketch = orbitSketch(project);

  return (
    <div className="orbit">
      {/* The title bar of the window shows the name. This heading is for screen readers. */}
      <h2 className="visually-hidden">{project.name}</h2>
      <p className="orbit__label">Labelled sketch, not a screenshot.</p>
      <p>{sketch.summary}</p>

      <div className="orbit__sketch">
        <div
          className="orbit__phone"
          role="img"
          aria-label={phoneLabel(sketch.callouts.length)}
        >
          {sketch.callouts.map((_callout, index) => (
            <span key={index} className="orbit__block">
              {index + 1}
            </span>
          ))}
        </div>

        <ol className="orbit__callouts" aria-label="What each numbered block stands for">
          {sketch.callouts.map((callout, index) => (
            <li key={index}>
              {callout.title && <strong>{callout.title}. </strong>}
              {callout.text}
            </li>
          ))}
        </ol>
      </div>

      <div className="orbit__facts">
        {sketch.placing && <p>{sketch.placing}</p>}
        {sketch.builtWith && <p>{sketch.builtWith}</p>}
      </div>

      <div className="orbit__foot">
        {sketch.status && <p>{sketch.status}</p>}
        {sketch.link && (
          <a
            className="btn btn--primary"
            href={sketch.link}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Orbit site{' '}
            <span className="visually-hidden">(opens in a new tab)</span>
          </a>
        )}
      </div>
    </div>
  );
}
