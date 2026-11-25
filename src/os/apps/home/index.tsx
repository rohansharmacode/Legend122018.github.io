/*
 * Tear Sheet: the window that has the focus at load.
 * Name, headline, the four lead results, short bio, course, current work and links,
 * then the Book: every project with its symbol and headline figure.
 * Every fact comes from src/content/site.ts.
 */
import { useId } from 'react';
import { featuredProjects, headlineResults, identity } from '../../../content/site';
import { getApp } from '../../registry';
import type { AppProps } from '../../types';
import {
  DEMO_NAMES,
  compactPlace,
  courseLine,
  currentShort,
  linkById,
  profileLinks,
} from '../../shared/copy';
import { watchlist } from '../../shared/instruments';
import { NewTabLink } from '../../shared/NewTabLink';
import './home.css';

/** The app that shows one instrument. */
const LISTING = 'viewer';

export default function HomeApp({ os }: AppProps) {
  const email = linkById('email');
  const demos = featuredProjects().flatMap((project) =>
    project.app ? [{ id: project.id, app: project.app }] : [],
  );
  const demosLabelId = useId();
  const bookId = useId();
  const listingName = getApp(LISTING).title;

  return (
    <section className="home-app">
      <h2 className="visually-hidden">{getApp('home').title}</h2>

      <h3 className="home-name">{identity.name}</h3>
      <p className="home-headline">{identity.headline}</p>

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

      <p className="home-bio">{identity.shortBio}</p>

      <dl className="home-facts">
        <div>
          <dt>Course</dt>
          <dd>{courseLine()}</dd>
        </div>
        <div>
          <dt>Current work</dt>
          <dd>{currentShort()}</dd>
        </div>
      </dl>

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
        <li>
          <button type="button" className="btn" onClick={() => os.setView('plain')}>
            Plain view
          </button>
        </li>
      </ul>

      {demos.length > 0 && (
        <div className="home-demos">
          <p id={demosLabelId} className="home-label">
            Featured projects
          </p>
          <ul className="home-buttons" aria-labelledby={demosLabelId}>
            {demos.map(({ id, app }) => (
              <li key={id}>
                <button type="button" className="btn" onClick={() => os.openApp(app)}>
                  Open {DEMO_NAMES[app]}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className="home-book" aria-labelledby={bookId}>
        <h3 id={bookId} className="home-heading">
          Book
        </h3>
        <table className="table home-watch">
          <caption>Watchlist: projects and their headline figure</caption>
          <thead>
            <tr>
              <th scope="col">Sym</th>
              <th scope="col">Instrument</th>
              <th scope="col">Last</th>
            </tr>
          </thead>
          <tbody>
            {watchlist.map((item) => (
              <tr key={item.sym} onClick={() => os.openApp(LISTING, { sym: item.sym })}>
                <th scope="row">
                  <button
                    type="button"
                    className="home-watch__sym"
                    onClick={(event) => {
                      // The row has the same handler. Do not open twice.
                      event.stopPropagation();
                      os.openApp(LISTING, { sym: item.sym });
                    }}
                  >
                    {item.sym}
                    <span className="visually-hidden">
                      , {item.project.name}: open {listingName}
                    </span>
                  </button>
                </th>
                <td>{item.project.name}</td>
                <td>{item.last}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </section>
  );
}
