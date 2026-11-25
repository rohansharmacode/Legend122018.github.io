/*
 * Summary: the one window at load. Two columns when the window is wide enough.
 * Left: name, headline, the short bio, the four lead results, the email address with
 * Copy address, the three featured demos, then course (with Grades) and current work.
 * Right: Projects, every project with its headline figure and code, then one line on keys.
 * Every fact comes from src/content/site.ts.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { featuredProjects, headlineResults, identity } from '../../../content/site';
import { getApp } from '../../registry';
import type { AppProps } from '../../types';
import { copyAddress } from '../../shared/clipboard';
import {
  DEMO_LABELS,
  compactPlace,
  courseLine,
  currentShort,
  linkById,
  profileLinks,
  tagTip,
} from '../../shared/copy';
import { watchlist } from '../../shared/instruments';
import { EDUCATION_PATH } from '../../shared/deskTree';
import { NewTabLink } from '../../shared/NewTabLink';
import { PROJECTS_ARGS } from '../../shared/words';
import './home.css';

/** The app that shows one project. */
const READER = 'viewer';
/** The desk tag of the Projects table. */
const PROJECTS_TAG = 'BOOK';
/** How long the button reads "Copied". */
const COPIED_MS = 3000;

type CopyState = 'idle' | 'copied' | 'failed';

export default function HomeApp({ os, args }: AppProps) {
  const email = linkById('email');
  const demos = featuredProjects().flatMap((project) =>
    project.app ? [{ id: project.id, app: project.app }] : [],
  );
  const demosLabelId = useId();
  const projectsId = useId();
  const projectsHeading = useRef<HTMLHeadingElement>(null);
  const [copyState, setCopyState] = useState<CopyState>('idle');

  // "projects" in the Menu opens the Summary on its Projects section.
  const wantsProjects = args?.section === PROJECTS_ARGS.section;
  useEffect(() => {
    if (!wantsProjects) {
      return;
    }
    // After the shell has put focus on the window frame.
    const timer = setTimeout(() => projectsHeading.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [wantsProjects]);

  useEffect(() => {
    if (copyState !== 'copied') {
      return;
    }
    const timer = setTimeout(() => setCopyState('idle'), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copyState]);

  const copy = async () => {
    setCopyState((await copyAddress()) ? 'copied' : 'failed');
  };

  return (
    <section className="home-app">
      <h2 className="visually-hidden">{getApp('home').title}</h2>

      <div className="home-grid">
        <h3 className="home-name">{identity.name}</h3>
        <p className="home-headline">{identity.headline}</p>
        <p className="home-bio">{identity.shortBio}</p>

        <ul className="home-results" aria-label="Results">
          {headlineResults.map((result) => (
            <li key={result.id} className="home-result">
              <span className="home-result__figure" aria-hidden="true">
                {compactPlace(result.place)}
              </span>
              <span className="home-result__text">{result.sentence}</span>
            </li>
          ))}
        </ul>

        <div className="home-contact">
          <p className="home-contact__row">
            <span className="home-address">{identity.email}</span>
            <button type="button" className="btn" onClick={() => void copy()}>
              {copyState === 'copied' ? 'Copied' : 'Copy address'}
            </button>
          </p>
          <p className="visually-hidden" role="status">
            {copyState === 'copied' ? 'Address copied.' : ''}
          </p>
          {copyState === 'failed' ? (
            <p className="home-copy-failed">Copy failed. Select the address above.</p>
          ) : null}
          <ul className="home-buttons" aria-label="Links">
            {email && (
              <li>
                <a className="btn btn--primary" href={email.href}>
                  {email.label}
                </a>
              </li>
            )}
            {profileLinks().map((link) => (
              <li key={link.id}>
                <NewTabLink className="btn" href={link.href}>
                  {link.label}
                </NewTabLink>
              </li>
            ))}
          </ul>
        </div>

        {demos.length > 0 ? (
          <div className="home-demos">
            <p id={demosLabelId} className="home-label">
              Featured projects
            </p>
            <ul className="home-buttons" aria-labelledby={demosLabelId}>
              {demos.map(({ id, app }) => (
                <li key={id}>
                  <button type="button" className="btn" onClick={() => os.openApp(app)}>
                    {DEMO_LABELS[app]}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div />
        )}

        <dl className="home-facts">
          <div>
            <dt>Course</dt>
            <dd>
              {courseLine()}{' '}
              <button
                type="button"
                className="home-more"
                title="Schools, courses and grades"
                onClick={() => os.openApp(READER, { path: EDUCATION_PATH })}
              >
                Grades
              </button>
            </dd>
          </div>
          <div>
            <dt>Current work</dt>
            <dd>{currentShort()}</dd>
          </div>
        </dl>

        <div className="home-side">
          <section className="home-book" aria-labelledby={projectsId}>
            <h3 id={projectsId} ref={projectsHeading} className="home-heading" tabIndex={-1}>
              Projects{' '}
              <span className="os-chip" title={tagTip(PROJECTS_TAG, 'Projects')}>
                {PROJECTS_TAG}
              </span>
            </h3>
            <table className="table home-watch">
              <caption>{watchlist.length} projects. Select a name for details.</caption>
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Headline</th>
                  <th scope="col">Code</th>
                </tr>
              </thead>
              <tbody>
                {watchlist.map((item) => (
                  <tr key={item.sym} onClick={() => os.openApp(READER, { sym: item.sym })}>
                    <th scope="row">
                      <button
                        type="button"
                        className="home-watch__name"
                        onClick={(event) => {
                          // The row has the same handler. Do not open twice.
                          event.stopPropagation();
                          os.openApp(READER, { sym: item.sym });
                        }}
                      >
                        {item.project.name}
                      </button>
                    </th>
                    <td>{item.last}</td>
                    <td className="home-watch__code">{item.sym}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <p className="home-hint">
            <kbd className="kbd">Ctrl+K</kbd> opens the Menu. Help, in the top bar, lists every key.
          </p>
        </div>
      </div>
    </section>
  );
}
