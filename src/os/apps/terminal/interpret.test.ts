import { describe, expect, it } from 'vitest';
import { site, type Site } from '../../../content/site';
import {
  COMMAND_WORDS,
  HELP,
  READY,
  interpret,
  noAnswerLine,
  type CommandResult,
} from './interpret';
import { ticketRows, ticketText } from './text';
import { buildTree, treeLines } from './tree';

function run(input: string, content: Site = site): CommandResult {
  return interpret(input, content);
}

function text(input: string, content: Site = site): string[] {
  return run(input, content).lines.map((line) => line.text);
}

describe('interpret: printing commands', () => {
  it('gives nothing for a blank line', () => {
    expect(run('')).toEqual({ lines: [] });
    expect(run('   ')).toEqual({ lines: [] });
  });

  it('prints help, word for word', () => {
    expect(text('help')).toEqual([...HELP]);
    expect(HELP[0]).toBe('Commands');
    expect(HELP).toContain('  quote SYM     one line on an instrument. Example: quote MMSIM');
    expect(HELP).toContain('  NAME GO       open an app: TS CLI CAB TAPE MM CHESS ORB MAIL, or LST SYM');
    expect(HELP[HELP.length - 1]).toBe('Tab leaves the console. Up and Down recall commands.');
    expect(run('help').action).toBeUndefined();
  });

  it('lists every command word in help, except the alias', () => {
    const help = HELP.join('\n');
    for (const word of COMMAND_WORDS.filter((item) => item !== 'clear')) {
      expect(help, word).toMatch(new RegExp(`\\b${word}\\b`));
    }
  });

  it('keeps the egg out of help', () => {
    expect(HELP.join('\n').toLowerCase()).not.toContain('sprt');
    expect(COMMAND_WORDS).not.toContain('sprt');
  });

  it('lists ticket and tile in help', () => {
    expect(HELP).toContain('  ticket        the desk ticket: role, results, stack, links');
    expect(HELP).toContain('  tile          arrange open windows side by side');
    expect(COMMAND_WORDS).toContain('ticket');
    expect(COMMAND_WORDS).toContain('tile');
  });

  it('prints the desk ticket as one card line and the closing line', () => {
    const result = run('ticket');
    expect(result.action).toBeUndefined();
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]).toEqual({ text: 'RS DESK', ticket: ticketRows(site) });
    expect(result.lines[1]).toEqual({ text: READY });
    expect(READY).toBe('Type help for the list. Try MM GO or CHESS GO.');
    // Case does not matter, and GO at the end changes nothing: no app owns the word.
    expect(run('TICKET')).toEqual(result);
    expect(run('ticket go')).toEqual(result);
  });

  it('takes no argument for ticket', () => {
    expect(text('ticket now')).toEqual(['"ticket now" is not a listed symbol or command. Type help.']);
  });

  it('builds every ticket value from the content model', () => {
    const rows = ticketRows(site);
    expect(rows.map((row) => row.key)).toEqual([
      'ROLE',
      'COURSE',
      'SEAT',
      'LAST',
      'NOW',
      'STACK',
      'MAIL',
      'GITHUB',
      'LINKEDIN',
    ]);
    const row = (key: string) => rows.find((item) => item.key === key)?.values ?? [];
    expect(row('ROLE')).toEqual([{ text: 'Engineering student at Imperial College London' }]);
    expect(site.identity.headline.startsWith(`${row('ROLE')[0]?.text},`)).toBe(true);
    expect(row('COURSE')).toEqual([{ text: site.education[0]?.course }]);
    expect(row('SEAT')).toEqual([
      { text: "Quantitative Trader/Researcher, Queen's Tower Exchange" },
    ]);
    expect(row('LAST')).toEqual([
      { figure: '1ST', text: 'RoboMasters robotics hackathon' },
      { figure: '4/500', text: 'AI Chessathon' },
      { figure: '10/1310', text: 'Cambridge Battlecode' },
      { figure: '4/~200', text: 'Accel AI Innovate' },
    ]);
    expect(row('LAST').map((value) => value.text)).toEqual(
      site.headlineResults.map((result) => result.event),
    );
    expect(row('NOW')).toEqual([{ text: 'PHAIS milkwars bot competition. In progress.' }]);
    expect(row('STACK')).toEqual([{ text: 'Python, C++, Swift, TypeScript, SQL, Git, pytest' }]);
    expect(row('MAIL')).toEqual([
      { text: site.identity.email, href: `mailto:${site.identity.email}` },
    ]);
    expect(row('GITHUB')).toEqual([
      { text: 'github.com/rohansharmacode', href: 'https://github.com/rohansharmacode' },
    ]);
    expect(row('LINKEDIN')).toEqual([
      {
        text: 'linkedin.com/in/rohan-sharma-75091328b',
        href: 'https://www.linkedin.com/in/rohan-sharma-75091328b/',
      },
    ]);
  });

  it('leaves out a ticket row that has nothing to show', () => {
    const bare: Site = { ...site, competitions: [], skills: [], links: [], experience: [] };
    expect(ticketRows(bare).map((row) => row.key)).toEqual(['ROLE', 'COURSE', 'LAST']);
  });

  it('gives the ticket as plain text too', () => {
    const lines = ticketText(ticketRows(site));
    expect(lines[0]).toBe('ROLE      Engineering student at Imperial College London');
    expect(lines).toContain('LAST      1ST  RoboMasters robotics hackathon');
    expect(lines).toContain('          4/500  AI Chessathon');
  });

  it('prints the name and the headline for intro', () => {
    expect(text('intro')).toEqual([site.identity.name, site.identity.headline]);
  });

  it('prints the work in progress for current', () => {
    expect(text('current')).toEqual([
      'PHAIS milkwars bot competition, Nov 2026: building a C++/WASM bot with collaborators. In progress.',
      "Queen's Tower Exchange, Oct 2026 to present: Quantitative Trader/Researcher.",
    ]);
  });

  it('prints the email and two links, each as a real link', () => {
    const { lines } = run('links');
    expect(lines.map((line) => line.text)).toEqual([
      `Email     ${site.identity.email}`,
      'GitHub    https://github.com/rohansharmacode',
      'LinkedIn  https://www.linkedin.com/in/rohan-sharma-75091328b/',
    ]);
    expect(lines[0]?.link).toEqual({
      text: site.identity.email,
      href: `mailto:${site.identity.email}`,
    });
    expect(lines[1]?.link?.href).toBe('https://github.com/rohansharmacode');
  });

  it('prints the watchlist for book: a header and 15 rows', () => {
    const lines = text('book');
    expect(lines).toHaveLength(16);
    expect(lines[0]).toMatch(/^SYM\s{2,}INSTRUMENT\s{2,}LAST$/);
    expect(lines[1]).toMatch(/^ORBIT\s{2,}Orbit\s{2,}4\/~200$/);
    expect(lines[2]).toMatch(/^MMSIM\s{2,}Market-making simulator\s{2,}SHARPE 2\.2$/);
    expect(lines[15]).toMatch(/^CRYO\s{2,}CryoBrace\s{2,}EPQ A\*$/);
    // The columns line up under the header.
    const nameAt = lines[0]?.indexOf('INSTRUMENT') ?? -1;
    const lastAt = lines[0]?.indexOf('LAST') ?? -1;
    for (const line of lines) {
      expect(line.slice(nameAt - 2, nameAt + 1)).toMatch(/^ {2}\S$/);
      expect(line.slice(lastAt - 2, lastAt + 1)).toMatch(/^ {2}\S$/);
    }
  });

  it('prints one line for quote, in any case', () => {
    const project = site.projects.find((item) => item.id === 'market-making-simulator');
    const expected = [`MMSIM  Market-making simulator. ${project?.result}`];
    expect(text('quote MMSIM')).toEqual(expected);
    expect(text('quote mmsim')).toEqual(expected);
    expect(text('QUOTE Mmsim')).toEqual(expected);
    expect(expected[0]).toContain('Sharpe 2.2');
  });

  it('explains a bad or missing symbol for quote', () => {
    expect(text('quote XYZ')).toEqual(['No instrument "XYZ". Type book for the list.']);
    expect(text('quote xyz')).toEqual(['No instrument "XYZ". Type book for the list.']);
    expect(text('quote')).toEqual(['quote needs a symbol. Example: quote MMSIM.']);
  });

  it('prints the results for tape: a header and seven rows, newest first', () => {
    const lines = text('tape');
    expect(lines).toHaveLength(1 + site.competitions.length);
    expect(lines).toHaveLength(8);
    expect(lines[0]).toMatch(/^DATE\s{2,}EVENT\s{2,}RESULT$/);
    expect(lines[1]).toMatch(/^Nov 2026\s{2,}PHAIS milkwars bot competition\s{2,}In progress$/);
    expect(lines[2]).toMatch(/^Oct to Nov 2026\s{2,}Cambridge Battlecode 2026a\s{2,}10th of 1,310 teams$/);
    expect(lines[3]).toMatch(/Built Shift\+ \(no placing\)$/);
    expect(lines[4]).toMatch(/^24 Oct 2026\s{2,}XRlabs Real-Time Vision Challenge\s{2,}5th$/);
    expect(lines[5]).toMatch(/^15 Oct 2026\s{2,}Accel AI Innovate\s{2,}4th of about 200$/);
    expect(lines[6]).toMatch(/^Oct 2026\s{2,}RoboMasters robotics hackathon\s{2,}1st$/);
    expect(lines[7]).toMatch(/^Sep 2026\s{2,}AI Chessathon\s{2,}4th of 500 teams/);
  });

  it('prints the file tree for files', () => {
    expect(text('files')).toEqual(treeLines(buildTree(site)));
    expect(text('files')[0]).toBe('desk:/');
  });

  it('reads from the content it is given', () => {
    const other: Site = { ...site, identity: { ...site.identity, name: 'Test Name' } };
    expect(text('intro', other)[0]).toBe('Test Name');
    expect(text('read tearsheet.txt', other)[0]).toBe('Test Name');
    const noProjects: Site = { ...site, projects: [] };
    expect(text('book', noProjects)).toHaveLength(1);
    expect(text('quote MMSIM', noProjects)).toEqual(['No instrument "MMSIM". Type book for the list.']);
  });

  it('is pure: the same line gives the same result and the content is untouched', () => {
    const before = JSON.stringify(site);
    for (const line of ['help', 'book', 'tape', 'files', 'read wire.txt', 'MM GO', 'nonsense']) {
      expect(run(line)).toEqual(run(line));
    }
    expect(JSON.stringify(site)).toBe(before);
  });
});

describe('interpret: read', () => {
  it('prints a root file', () => {
    expect(text('read wire.txt')).toEqual(text('links'));
    expect(text('read current.txt')).toEqual(text('current'));
  });

  it('prints a file in a folder, however the path is written', () => {
    const expected = text('read book/mmsim.inst');
    expect(expected[0]).toBe('MMSIM  Market-making simulator');
    expect(text('read /book/mmsim.inst')).toEqual(expected);
    expect(text('read desk:/book/mmsim.inst')).toEqual(expected);
    expect(text('READ Book/MMSIM.INST')).toEqual(expected);
  });

  it('prints a competition and a role from the same tree', () => {
    expect(text('read tape/2026-09-chessathon.txt')[0]).toBe(
      'AI Chessathon, Optiver-sponsored, Encode London',
    );
    expect(text('read seats/hrt-visit.txt')).toEqual([
      'Invite-only office visit',
      'Hudson River Trading',
      'Nov 2026',
      'Visited the office and met HRT staff.',
    ]);
  });

  it('explains a missing file, a folder and a missing path', () => {
    expect(text('read nope.txt')).toEqual(['No file at "nope.txt". Type files for the tree.']);
    expect(text('read book/nope.inst')).toEqual([
      'No file at "book/nope.inst". Type files for the tree.',
    ]);
    expect(text('read book')).toEqual(['"book" is a folder. Type files for the tree.']);
    expect(text('read tape/')).toEqual(['"tape/" is a folder. Type files for the tree.']);
    expect(text('read')).toEqual(['read needs a path. Example: read wire.txt.']);
  });
});

describe('interpret: opening apps', () => {
  const cases: [string, string, string][] = [
    ['TS', 'home', 'Opened Tear Sheet.'],
    ['CLI', 'terminal', 'Opened Console.'],
    ['CAB', 'files', 'Opened Cabinet.'],
    ['TAPE GO', 'results', 'Opened Tape.'],
    ['MM', 'orderbook', 'Opened Market Maker.'],
    ['CHESS', 'chess', 'Opened Chess.'],
    ['ORB', 'orbit', 'Opened Orbit.'],
    ['MAIL', 'contact', 'Opened Contact.'],
  ];

  it.each(cases)('opens an app by mnemonic: %s', (input, app, line) => {
    expect(run(input)).toEqual({ lines: [{ text: line }], action: { type: 'open', app } });
  });

  it('takes GO or not, in any case', () => {
    const expected = run('MM');
    expect(run('MM GO')).toEqual(expected);
    expect(run('mm')).toEqual(expected);
    expect(run('mm go')).toEqual(expected);
    expect(run('  Mm   Go  ')).toEqual(expected);
  });

  it('prints the results for "tape" and opens the app for "TAPE GO"', () => {
    expect(run('tape').action).toBeUndefined();
    expect(run('TAPE').action).toBeUndefined();
    expect(run('tape go').action).toEqual({ type: 'open', app: 'results' });
  });

  it('opens an app by its id', () => {
    expect(run('orderbook')).toEqual(run('MM'));
    expect(run('results')).toEqual(run('TAPE GO'));
    expect(run('home')).toEqual(run('TS'));
    expect(run('contact')).toEqual(run('MAIL'));
    expect(run('terminal go')).toEqual(run('CLI'));
    expect(run('chess')).toEqual(run('CHESS'));
    // "files" is a command, so the id needs GO.
    expect(run('files').action).toBeUndefined();
    expect(run('files go')).toEqual(run('CAB'));
  });

  it('opens a Listing with LST and a symbol', () => {
    const expected: CommandResult = {
      lines: [{ text: 'Opened Listing: MMSIM.' }],
      action: { type: 'open', app: 'viewer', args: { sym: 'MMSIM' } },
    };
    expect(run('LST MMSIM')).toEqual(expected);
    expect(run('LST MMSIM GO')).toEqual(expected);
    expect(run('lst mmsim go')).toEqual(expected);
    expect(run('viewer mmsim')).toEqual(expected);
  });

  it('explains LST without a symbol or with a bad one', () => {
    const needs = { lines: [{ text: 'LST needs a symbol. Example: LST MMSIM GO.' }] };
    expect(run('LST')).toEqual(needs);
    expect(run('LST GO')).toEqual(needs);
    expect(run('viewer')).toEqual(needs);
    expect(run('LST XYZ GO')).toEqual({
      lines: [{ text: 'No instrument "XYZ". Type book for the list.' }],
    });
  });

  it('opens a Listing for a bare symbol, unless an app owns the word', () => {
    expect(run('MMSIM GO')).toEqual(run('LST MMSIM'));
    expect(run('mmsim')).toEqual(run('LST MMSIM'));
    expect(run('ORBIT').lines).toEqual([{ text: 'Opened Listing: ORBIT.' }]);
    expect(run('CHESS GO').action).toEqual({ type: 'open', app: 'chess' });
    expect(run('LST CHESS').action).toEqual({ type: 'open', app: 'viewer', args: { sym: 'CHESS' } });
  });
});

describe('interpret: window, theme and view commands', () => {
  it('hands window and theme commands to the shell, in a tidy form', () => {
    const cases: [string, string][] = [
      ['next', 'next'],
      ['PREV', 'prev'],
      ['close', 'close'],
      ['snap left', 'snap left'],
      ['snap right', 'snap right'],
      ['snap full', 'snap full'],
      ['SNAP  Restore', 'snap restore'],
      ['desk', 'desk'],
      ['Paper', 'paper'],
    ];
    for (const [typed, input] of cases) {
      expect(run(typed), typed).toEqual({ lines: [], action: { type: 'shell', input } });
    }
  });

  it('explains a bad or missing side for snap, without asking the shell', () => {
    const expected = { lines: [{ text: 'snap takes left, right, full or restore.' }] };
    expect(run('snap')).toEqual(expected);
    expect(run('snap up')).toEqual(expected);
    expect(run('snap left right')).toEqual(expected);
    expect(run('snap constructor')).toEqual(expected);
  });

  it('has a line for a shell that does not answer', () => {
    expect(noAnswerLine('next')).toEqual({
      text: 'The desk did not answer "next". Use the window buttons or the status bar.',
    });
  });

  it('opens the plain view', () => {
    const expected = {
      lines: [{ text: 'Opening the plain view.' }],
      action: { type: 'view', view: 'plain' },
    };
    expect(run('plain')).toEqual(expected);
    expect(run('PLAIN GO')).toEqual(expected);
  });

  it('clears the log for flat and clear, with no output', () => {
    expect(run('flat')).toEqual({ lines: [], action: { type: 'clear' } });
    expect(run('clear')).toEqual({ lines: [], action: { type: 'clear' } });
  });

  it('starts the sequential test for sprt', () => {
    expect(run('sprt')).toEqual({ lines: [], action: { type: 'sprt' } });
  });
});

describe('interpret: anything else', () => {
  it('points to help, quoting the line as typed', () => {
    expect(run('xyz')).toEqual({
      lines: [{ text: '"xyz" is not a listed symbol or command. Type help.' }],
    });
    expect(text('make   me  tea')).toEqual([
      '"make me tea" is not a listed symbol or command. Type help.',
    ]);
    expect(text('GO')).toEqual(['"GO" is not a listed symbol or command. Type help.']);
  });

  it('does not take an argument for a command that has none', () => {
    expect(text('intro now')).toEqual([
      '"intro now" is not a listed symbol or command. Type help.',
    ]);
    expect(run('flat everything').action).toBeUndefined();
  });

  it('does not trip over words that objects inherit', () => {
    for (const word of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(text(word)).toEqual([`"${word}" is not a listed symbol or command. Type help.`]);
    }
  });
});
