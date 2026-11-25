/*
 * Competitions: the competition results, newest first, as a real table.
 * Rank and field are shown as given. The table is not sortable.
 * Up and Down move between rows. Enter, Space or a click toggles the detail line of a row.
 * Below the table: the earlier record.
 */
import { Fragment, useId, useRef, useState, type KeyboardEvent } from 'react';
import { awards } from '../../../content/site';
import { getApp } from '../../registry';
import type { AppProps } from '../../types';
import { tapeRows } from './rows';
import './results.css';

export default function ResultsApp(_props: AppProps) {
  const rows = tapeRows();
  const [openId, setOpenId] = useState<string | null>(null);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const recordId = `${baseId}-record`;

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    // Leave chords to the shell and the browser.
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = Math.min(rows.length - 1, index + 1);
        break;
      case 'ArrowUp':
        next = Math.max(0, index - 1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = rows.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    buttons.current[next]?.focus();
  };

  return (
    <section className="results-app">
      <h2 className="visually-hidden">{getApp('results').title}</h2>

      <table className="table results-table">
        <caption className="visually-hidden">Competition results, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Event</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const isOpen = row.id === openId;
            const detailId = `${baseId}-detail-${row.id}`;
            return (
              <Fragment key={row.id}>
                {/* A click anywhere on the row toggles it. The button gives the same to keys. */}
                <tr
                  className={isOpen ? 'results-row results-row--open' : 'results-row'}
                  onClick={() => setOpenId(isOpen ? null : row.id)}
                >
                  <td className="results-date">{row.date}</td>
                  <th scope="row">
                    <button
                      ref={(element) => {
                        buttons.current[index] = element;
                      }}
                      type="button"
                      className="results-toggle"
                      aria-expanded={isOpen}
                      {...(isOpen ? { 'aria-controls': detailId } : {})}
                      onKeyDown={(event) => onKeyDown(event, index)}
                    >
                      <span className="results-toggle__mark" aria-hidden="true">
                        {isOpen ? 'v' : '>'}
                      </span>
                      {row.event}
                    </button>
                  </th>
                  <td>{row.result}</td>
                </tr>
                {isOpen && (
                  <tr id={detailId} className="results-detail">
                    <td colSpan={3}>{row.detail.join(' ')}</td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>

      <h3 id={recordId} className="results-heading">
        Earlier record
      </h3>
      <ul className="results-record" aria-labelledby={recordId}>
        {awards.map((award) => (
          <li key={award.id}>
            <span className="results-record__title">{award.title}:</span> {award.detail}
          </li>
        ))}
      </ul>
    </section>
  );
}
