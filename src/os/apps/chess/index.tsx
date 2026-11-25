/*
 * Chess: a browser demo of the ideas behind the owner's chess engine.
 *
 * The window opens on a poster: what this is, the facts about the real engine and one
 * button. The board code, chess.js and the engine load only when the visitor presses
 * "Run browser demo". No game shown here was played by the real engine.
 */
import { useState, type ComponentType } from 'react';
import { getProject, links } from '../../../content/site';
import type { AppProps, OsApi } from '../../types';
import { TEXT } from './copy';
import { Piece, type PieceColour, type PieceType } from './pieces';
import './chess.css';

type Phase = 'poster' | 'loading' | 'ready' | 'error';
type Game = ComponentType<{ os: OsApi }>;

const project = getProject('chess-engine');
const github = links.find((link) => link.id === 'github');

/** "Alpha-beta search with a self-trained evaluation network." from the content model. */
function firstSentence(text: string): string {
  const end = text.indexOf('. ');
  return end === -1 ? text : text.slice(0, end + 1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The starting position, for the still board on the poster. Capitals are White. */
const POSTER_ROWS = ['rnbqkbnr', 'pppppppp', '........', '........', '........', '........', 'PPPPPPPP', 'RNBQKBNR'];

function PosterBoard() {
  return (
    <div className="chess-board chess-board--poster" aria-hidden="true">
      {POSTER_ROWS.map((row, line) => (
        <div className="chess-row" key={line}>
          {[...row].map((letter, column) => {
            const shade = (line + column) % 2 === 0 ? 'chess-cell--light' : 'chess-cell--dark';
            const colour: PieceColour = letter === letter.toLowerCase() ? 'b' : 'w';
            return (
              <div className={`chess-cell ${shade}`} key={column}>
                {letter !== '.' && <Piece type={letter.toLowerCase() as PieceType} colour={colour} />}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export default function ChessApp({ os }: AppProps) {
  const [phase, setPhase] = useState<Phase>('poster');
  const [Game, setGame] = useState<Game | null>(null);

  const run = () => {
    if (phase === 'loading') return;
    setPhase('loading');
    import('./GameView')
      .then((module) => {
        setGame(() => module.default);
        setPhase('ready');
      })
      .catch(() => setPhase('error'));
  };

  return (
    <section className={`chess${os.reducedMotion ? '' : ' chess--motion'}`}>
      {/* The title bar of the window shows the name. This heading is for screen readers. */}
      <h2 className="visually-hidden">Chess</h2>
      <p className="chess-label">{TEXT.demoLabel}</p>

      {phase === 'ready' && Game ? (
        <Game os={os} />
      ) : (
        <div className="chess-poster">
          <PosterBoard />
          <div className="chess-poster-side">
            <button type="button" className="btn btn--primary" onClick={run}>
              {TEXT.run}
            </button>
            {phase === 'loading' && <p role="status">Loading.</p>}
            {phase === 'error' && <p role="alert">{TEXT.loadFailed}</p>}
          </div>
        </div>
      )}

      {project && (
        <footer className="chess-real">
          <p>
            Real engine: {lowerFirst(firstSentence(project.summary))} {project.result} Built with{' '}
            {project.builtWith.join(', ')}.
          </p>
          <div className="chess-real-links">
            <button type="button" className="btn" onClick={() => os.openApp('viewer', { sym: 'CHESS' })}>
              Project details
            </button>
            {project.link && (
              <a className="btn" href={project.link} target="_blank" rel="noopener noreferrer">
                {github?.label ?? 'GitHub'}
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            )}
          </div>
        </footer>
      )}
    </section>
  );
}
