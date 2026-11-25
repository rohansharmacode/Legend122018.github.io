/*
 * The watchlist rail: every project with its symbol and headline figure.
 * A click on a row, or Enter on its symbol, opens the listing for that project.
 */
import { watchlist } from './instruments';

export interface WatchlistProps {
  /** Name of the app that shows one instrument, for the button text. */
  listingName: string;
  onOpen: (sym: string) => void;
}

export function Watchlist({ listingName, onOpen }: WatchlistProps) {
  return (
    <aside className="os-rail focus-inset" aria-label="Watchlist">
      <table className="table os-watch">
        <caption>Watchlist: projects and their headline figure</caption>
        <thead>
          <tr>
            <th scope="col">Sym</th>
            <th scope="col" className="os-watch__name">
              Instrument
            </th>
            <th scope="col">Last</th>
          </tr>
        </thead>
        <tbody>
          {watchlist.map((item) => (
            <tr key={item.sym} onClick={() => onOpen(item.sym)}>
              <th scope="row">
                <button
                  type="button"
                  className="os-watch__sym"
                  onClick={(event) => {
                    // The row has the same handler. Do not open twice.
                    event.stopPropagation();
                    onOpen(item.sym);
                  }}
                >
                  {item.sym}
                  <span className="visually-hidden">
                    , {item.project.name}: open {listingName}
                  </span>
                </button>
              </th>
              <td className="os-watch__name">{item.project.name}</td>
              <td>{item.last}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </aside>
  );
}
