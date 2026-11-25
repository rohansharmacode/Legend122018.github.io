/*
 * Listing: one description page for an instrument (a project) or a text file.
 * The page is chosen by args.path, args.sym or args.id. See resolve.ts.
 * Instruments get three tabs: Summary, Figures and Links. Text files get one plain pane.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { getApp } from '../../registry';
import type { AppProps, OsApi } from '../../types';
import type { DeskFile, Instrument } from '../../shared/deskTree';
import { DEMO_NAMES, shortUrl } from '../../shared/copy';
import { NewTabLink } from '../../shared/NewTabLink';
import { NO_ARGUMENT, figureRows, linkLabel, resolveTarget, splitStatus } from './resolve';
import './viewer.css';

const TABS = ['Summary', 'Figures', 'Links'] as const;

function InstrumentPage({ instrument, os }: { instrument: Instrument; os: OsApi }) {
  const { project, symbol } = instrument;
  const [active, setActive] = useState(0);
  const baseId = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const { status, note } = splitStatus(project.result);
  const figures = figureRows(project);
  const demo = project.app;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (active + 1) % TABS.length;
        break;
      case 'ArrowLeft':
        next = (active - 1 + TABS.length) % TABS.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = TABS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  const panelProps = (index: number) => ({
    role: 'tabpanel',
    id: `${baseId}-panel-${index}`,
    'aria-labelledby': `${baseId}-tab-${index}`,
    hidden: active !== index,
    tabIndex: 0,
    className: 'viewer-panel',
  });

  return (
    <>
      <h3 className="viewer-head">
        <span className="viewer-head__sym">{symbol}</span>{' '}
        <span className="viewer-head__name">{project.name}</span>
      </h3>

      <div
        role="tablist"
        aria-label={`${project.name}: sections`}
        className="tabs"
        onKeyDown={onKeyDown}
      >
        {TABS.map((label, index) => (
          <button
            key={label}
            ref={(element) => {
              tabs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${index}`}
            aria-selected={active === index}
            aria-controls={`${baseId}-panel-${index}`}
            tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)}
          >
            {label}
          </button>
        ))}
      </div>

      <div {...panelProps(0)}>
        <dl className="viewer-fields">
          <div>
            <dt>What it is</dt>
            <dd>{project.summary}</dd>
          </div>
          {project.builtWith.length > 0 && (
            <div>
              <dt>Built with</dt>
              <dd>{project.builtWith.join(', ')}</dd>
            </div>
          )}
          <div>
            <dt>Status</dt>
            <dd>{status}</dd>
          </div>
        </dl>
      </div>

      <div {...panelProps(1)}>
        {figures.length > 0 ? (
          <ul className="viewer-figures">
            {figures.map((row) => (
              <li key={row}>{row}</li>
            ))}
          </ul>
        ) : (
          <p>No figures listed.</p>
        )}
      </div>

      <div {...panelProps(2)}>
        {project.link ? (
          <p>
            <NewTabLink href={project.link} className="viewer-link">
              {shortUrl(project.link)}
            </NewTabLink>
          </p>
        ) : (
          <p>No public link.</p>
        )}
      </div>

      {(demo || project.link) && (
        <p className="viewer-actions">
          {demo && (
            <button type="button" className="btn btn--primary" onClick={() => os.openApp(demo)}>
              Open {DEMO_NAMES[demo]}
            </button>
          )}
          {project.link && (
            <NewTabLink href={project.link} className="btn">
              {linkLabel(project.link)}
            </NewTabLink>
          )}
        </p>
      )}

      {note && <p className="viewer-note">{note}</p>}
    </>
  );
}

function TextPage({ file }: { file: DeskFile }) {
  return (
    <>
      <h3 className="viewer-head">
        <span className="viewer-head__sym">{file.name}</span>
      </h3>
      <div className="viewer-text">{file.lines.join('\n')}</div>
    </>
  );
}

export default function ViewerApp({ windowId, args, os }: AppProps) {
  const appTitle = getApp('viewer').title;
  const path = args?.path;
  const file = args?.file;
  const sym = args?.sym;
  const id = args?.id;
  const target = useMemo(() => resolveTarget({ path, file, sym, id }), [path, file, sym, id]);

  let windowTitle = appTitle;
  if (target.kind === 'instrument') {
    windowTitle = `${appTitle}: ${target.instrument.symbol}`;
  } else if (target.kind === 'text') {
    windowTitle = `${appTitle}: ${target.file.name}`;
  }

  useEffect(() => {
    os.setTitle(windowId, windowTitle);
  }, [os, windowId, windowTitle]);

  return (
    <article className="viewer-app">
      <h2 className="visually-hidden">{appTitle}</h2>
      {target.kind === 'instrument' && (
        <InstrumentPage key={target.instrument.project.id} instrument={target.instrument} os={os} />
      )}
      {target.kind === 'text' && <TextPage file={target.file} />}
      {target.kind === 'missing' && <p className="viewer-missing">{target.message}</p>}
      {target.kind === 'empty' && <p className="viewer-missing">{NO_ARGUMENT}</p>}
    </article>
  );
}
