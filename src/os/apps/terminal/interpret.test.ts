import { describe, expect, it } from 'vitest';
import { site, type Site } from '../../../content/site';
import {
  CLEARED,
  HELP,
  INTRO,
  helpLines,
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

describe('interpret: printing words', () => {
  it('gives nothing for a blank line', () => {
    expect(run('')).toEqual({ lines: [] });
    expect(run('   ')).toEqual({ lines: [] });
  });

  it('opens with two lines that say what the Console is for', () => {
    expect(INTRO).toEqual([
      'RS Desk console. You do not need it: every section is also in the dock.',
      'Type a word and press Enter, for example competitions. Type help for the list.',
    ]);
    expect(CLEARED).toBe('Cleared. Type help for the list.');
  });

  it('prints help, word for word', () => {
    expect(text('help')).toEqual([...HELP]);
    expect(text('?')).toEqual([...HELP]);
    expect(HELP.join('\n')).toBe(
      [
        'Words',
        '  projects        list every project (also: book)',
        '  competitions    list every competition (also: results, tape)',
        '  experience      list every role (also: seats, internships)',
        '  contact         email address and links (also: links)',
        '  profile         a short card (also: ticket)',
        '  now             work in progress (also: current)',
        '  education       schools, course and grades (also: grades)',
        '  skills          the skills list',
        '  copy            copy the email address',
        'Windows',
        '  open NAME       open a window, for example open chess',
        '                  (NAME GO also works)',
        '  close, next     close or switch windows (also: prev)',
        '  float, tile     lift the window out, or tile every window',
        '  snap SIDE       left, right, full or restore',
        '  reset           close everything and show the start layout',
        'Files',
        '  files, ls       the file tree',
        '  record          open the folder with the bio, education and awards',
        '  read PATH       print a file, for example read contact.txt (also: cat)',
        '  quote CODE      one line on a project, for example quote MMSIM',
        'Desk',
        '  theme NAME      dark, light, ledger or contrast',
        '  dark, light     the same in one word (also: ledger, contrast)',
        '  plain           show every section on one page',
        '  clear           clear this console (also: flat)',
        'Up and Down recall commands. Tab completes a word.',
      ].join('\n'),
    );
    expect(run('help').action).toBeUndefined();
  });

  it('gives each help row two cells, so a wrapped line stays in its column', () => {
    const rows = helpLines().filter((line) => line.cells);
    expect(rows).toHaveLength(23);
    expect(rows[0]?.cells).toEqual(['projects', 'list every project (also: book)']);
    expect(helpLines()[0]).toEqual({ text: 'Words' });
  });

  it('names both meanings of "about", and prints education and skills', () => {
    expect(text('about')).toEqual([
      `"about" can mean ${site.identity.name} or this site. Type one of these:`,
      `  summary         ${site.identity.name}: results, bio and contact`,
      '  education       schools, course and grades',
      '  about this site how this site is built',
    ]);
    expect(run('about').action).toBeUndefined();
    expect(run('open about').action).toEqual({ type: 'open', app: 'home' });
    expect(text('education').join('\n')).toContain('Expected First Class Honours');
    expect(text('grades')).toEqual(text('education'));
    expect(text('skills')[0]).toMatch(/^Programming: /);
  });

  it('keeps the egg out of help', () => {
    expect(HELP.join('\n').toLowerCase()).not.toContain('sprt');
  });

  it('prints the profile card for profile and ticket', () => {
    const result = run('profile');
    expect(result.action).toBeUndefined();
    expect(result.lines).toEqual([{ text: 'RS DESK', ticket: ticketRows(site) }]);
    expect(run('ticket')).toEqual(result);
  });

  it('builds every profile value from the content model, with the email as plain text', () => {
    const rows = ticketRows(site);
    expect(rows.map((row) => row.key)).toEqual([
      'Role',
      'Course',
      'Position',
      'Results',
      'Now',
      'Skills',
      'Email',
      'GitHub',
      'LinkedIn',
    ]);
    const row = (key: string) => rows.find((item) => item.key === key)?.values ?? [];
    expect(row('Role')).toEqual([{ text: 'Engineering student at Imperial College London' }]);
    expect(site.identity.headline.startsWith(`${row('Role')[0]?.text},`)).toBe(true);
    expect(row('Course')).toEqual([{ text: site.education[0]?.course }]);
    expect(row('Position')).toEqual([
      { text: "Quantitative Trader/Researcher, Queen's Tower Exchange" },
    ]);
    expect(row('Results').map((value) => value.text)).toEqual(
      site.headlineResults.map((result) => result.event),
    );
    expect(row('Results')[3]).toEqual({ figure: '4/~200', text: 'Accel AI Innovate' });
    expect(row('Now')).toEqual([{ text: 'PHAIS milkwars bot competition. In progress.' }]);
    expect(row('Skills')).toEqual([{ text: 'Python, C++, Swift, TypeScript, SQL, Git, pytest' }]);
    expect(row('Email')).toEqual([{ text: site.identity.email }]);
    expect(row('GitHub')).toEqual([
      { text: 'github.com/rohansharmacode', href: 'https://github.com/rohansharmacode' },
    ]);
    expect(row('LinkedIn')[0]?.href).toBe('https://www.linkedin.com/in/rohan-sharma-75091328b/');
  });

  it('leaves out a profile row that has nothing to show', () => {
    const bare: Site = { ...site, competitions: [], skills: [], links: [], experience: [] };
    expect(ticketRows(bare).map((row) => row.key)).toEqual(['Role', 'Course', 'Results']);
  });

  it('gives the profile as plain text too', () => {
    const lines = ticketText(ticketRows(site));
    expect(lines[0]).toBe('Role      Engineering student at Imperial College London');
    expect(lines).toContain('Results   1ST  RoboMasters robotics hackathon');
  });

  it('prints the work in progress for now and current', () => {
    const expected = [
      'PHAIS milkwars bot competition, Nov 2026: building a C++/WASM bot with collaborators. In progress.',
      "Queen's Tower Exchange, Oct 2026 to present: Quantitative Trader/Researcher.",
    ];
    expect(text('now')).toEqual(expected);
    expect(text('current')).toEqual(expected);
  });

  it('prints the address as plain text and two links for contact', () => {
    const { lines } = run('contact');
    expect(lines.map((line) => line.text)).toEqual([
      `Email     ${site.identity.email}`,
      'GitHub    https://github.com/rohansharmacode',
      'LinkedIn  https://www.linkedin.com/in/rohan-sharma-75091328b/',
    ]);
    expect(lines[0]?.link).toBeUndefined();
    expect(lines[1]?.link?.href).toBe('https://github.com/rohansharmacode');
    for (const word of ['links', 'email', 'mail', 'MAIL']) {
      expect(run(word), word).toEqual(run('contact'));
    }
  });

  it('prints every project for projects and book: a header and 15 rows', () => {
    const lines = text('projects');
    expect(text('book')).toEqual(lines);
    expect(lines).toHaveLength(16);
    expect(lines[0]).toMatch(/^CODE\s{2,}PROJECT\s{2,}HEADLINE$/);
    expect(lines[1]).toMatch(/^ORBIT\s{2,}Orbit\s{2,}4\/~200$/);
    expect(lines[15]).toMatch(/^CRYO\s{2,}CryoBrace\s{2,}EPQ A\*$/);
  });

  it('prints every competition for competitions, results and tape', () => {
    const lines = text('competitions');
    expect(text('results')).toEqual(lines);
    expect(text('tape')).toEqual(lines);
    expect(lines).toHaveLength(1 + site.competitions.length);
    expect(lines[0]).toMatch(/^DATE\s{2,}EVENT\s{2,}RESULT$/);
    expect(lines[6]).toMatch(/^Oct 2026\s{2,}RoboMasters robotics hackathon\s{2,}1st$/);
  });

  it('prints every role for experience, seats and roles, lead role first', () => {
    const lines = text('experience');
    expect(text('seats')).toEqual(lines);
    expect(text('roles')).toEqual(lines);
    expect(lines).toHaveLength(1 + site.experience.length);
    expect(lines[0]).toMatch(/^ROLE\s{2,}ORGANISATION\s{2,}DATES$/);
    expect(lines[1]).toMatch(/^Quantitative Trader\/Researcher\s{2,}Queen's Tower Exchange\s{2,}Oct 2026/);
    expect(lines.join('\n')).toContain('BAE Systems');
  });

  it('prints one line for quote, in any case', () => {
    const project = site.projects.find((item) => item.id === 'market-making-simulator');
    const expected = [`MMSIM  Market-making simulator. ${project?.result}`];
    expect(text('quote MMSIM')).toEqual(expected);
    expect(text('QUOTE Mmsim')).toEqual(expected);
  });

  it('explains a bad or missing code for quote', () => {
    expect(text('quote XYZ')).toEqual(['No project with the code "XYZ". Type projects for the list.']);
    expect(text('quote')).toEqual(['quote needs a project code. Example: quote MMSIM.']);
  });

  it('prints the file tree for files and ls', () => {
    expect(text('files')).toEqual(treeLines(buildTree(site)));
    expect(text('ls')).toEqual(text('files'));
  });

  it('prints about-this-site.txt for about this site and colophon', () => {
    expect(text('about this site')).toEqual(text('read about-this-site.txt'));
    expect(text('colophon')).toEqual(text('read about-this-site.txt'));
  });

  it('says where the visitor is for console', () => {
    expect(text('console')).toEqual(['You are in the Console.']);
    expect(text('cli')).toEqual(['You are in the Console.']);
  });

  it('reads from the content it is given', () => {
    const noProjects: Site = { ...site, projects: [] };
    expect(text('projects', noProjects)).toHaveLength(1);
    expect(text('quote MMSIM', noProjects)).toEqual([
      'No project with the code "MMSIM". Type projects for the list.',
    ]);
  });

  it('is pure: the same line gives the same result and the content is untouched', () => {
    const before = JSON.stringify(site);
    for (const line of ['help', 'projects', 'tape', 'files', 'read contact.txt', 'open mm', 'nonsense']) {
      expect(run(line)).toEqual(run(line));
    }
    expect(JSON.stringify(site)).toBe(before);
  });
});

describe('interpret: read', () => {
  it('prints a root file, with read or cat', () => {
    expect(text('read contact.txt')).toEqual(text('contact'));
    expect(text('cat contact.txt')).toEqual(text('contact'));
    expect(text('read current.txt')).toEqual(text('current'));
  });

  it('prints a file in a folder, however the path is written', () => {
    const expected = text('read book/mmsim.inst');
    expect(expected[0]).toBe('MMSIM  Market-making simulator');
    expect(text('read /book/mmsim.inst')).toEqual(expected);
    expect(text('read desk:/book/mmsim.inst')).toEqual(expected);
    expect(text('READ Book/MMSIM.INST')).toEqual(expected);
  });

  it('explains a missing file, a folder and a missing path', () => {
    expect(text('read nope.txt')).toEqual(['No file at "nope.txt". Type files for the tree.']);
    expect(text('read book')).toEqual(['"book" is a folder. Type files for the tree.']);
    expect(text('read')).toEqual(['read needs a path. Example: read contact.txt.']);
    expect(text('read wire.txt')).toEqual(['No file at "wire.txt". Type files for the tree.']);
  });
});

describe('interpret: opening windows', () => {
  it('opens a window with open WORD and WORD go, and names it in plain words', () => {
    const cases: [string, string, string][] = [
      ['open chess', 'chess', 'Chess'],
      ['chess', 'chess', 'Chess'],
      ['CHESS GO', 'chess', 'Chess'],
      ['open experience', 'experience', 'Experience'],
      ['competitions go', 'results', 'Competitions'],
      ['open tape', 'results', 'Competitions'],
      ['open market maker', 'orderbook', 'Market maker'],
      ['mm', 'orderbook', 'Market maker'],
      ['open files', 'files', 'Files'],
      ['summary', 'home', 'Summary'],
      ['ts', 'home', 'Summary'],
      ['orb', 'orbit', 'Orbit'],
      ['open contact', 'contact', 'Contact'],
      ['open console', 'terminal', 'Console'],
    ];
    for (const [typed, app, name] of cases) {
      expect(run(typed), typed).toEqual({
        lines: [{ text: `Opened ${name}.` }],
        action: { type: 'open', app },
      });
    }
  });

  it('opens the Summary on its projects for open projects', () => {
    expect(run('open projects').action).toEqual({
      type: 'open',
      app: 'home',
      args: { section: 'projects' },
    });
  });

  it('opens the Reader on a project code, unless an app owns the word', () => {
    expect(run('mmsim')).toEqual({
      lines: [{ text: 'Opened Market-making simulator.' }],
      action: { type: 'open', app: 'viewer', args: { sym: 'MMSIM' } },
    });
    expect(run('femto go').action).toEqual({ type: 'open', app: 'viewer', args: { sym: 'FEMTO' } });
    expect(run('chess').action).toEqual({ type: 'open', app: 'chess' });
  });

  it('asks for a name after a bare open', () => {
    expect(text('open')).toEqual(['open needs a name. Example: open chess.']);
  });
});

describe('interpret: window, theme, desk and view words', () => {
  it('hands window, theme and desk words to the shell, in a tidy form', () => {
    const cases: [string, string][] = [
      ['next', 'next'],
      ['PREV', 'prev'],
      ['close', 'close'],
      ['tile', 'tile'],
      ['snap left', 'snap left'],
      ['SNAP  Restore', 'snap restore'],
      ['dark', 'dark'],
      ['desk', 'dark'],
      ['Light', 'light'],
      ['paper', 'light'],
      ['ledger', 'ledger'],
      ['theme ledger', 'ledger'],
      ['high contrast', 'contrast'],
      ['theme', 'themes'],
      ['float', 'float'],
      ['reset', 'reset'],
      ['tidy', 'reset'],
    ];
    for (const [typed, input] of cases) {
      expect(run(typed), typed).toEqual({ lines: [], action: { type: 'shell', input } });
    }
  });

  it('explains a theme it does not know, without asking the shell', () => {
    expect(text('theme purple')).toEqual(['No theme "purple". theme takes dark, light, ledger or contrast.']);
  });

  it('explains a bad or missing side for snap, without asking the shell', () => {
    const expected = { lines: [{ text: 'snap takes left, right, full or restore.' }] };
    expect(run('snap')).toEqual(expected);
    expect(run('snap up')).toEqual(expected);
    expect(run('snap left right')).toEqual(expected);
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
    expect(run('print')).toEqual(expected);
    expect(run('PLAIN GO')).toEqual(expected);
  });

  it('copies the address with copy', () => {
    expect(run('copy')).toEqual({ lines: [], action: { type: 'copy' } });
  });

  it('clears the log for clear and flat', () => {
    expect(run('flat')).toEqual({ lines: [], action: { type: 'clear' } });
    expect(run('clear')).toEqual({ lines: [], action: { type: 'clear' } });
  });

  it('starts the sequential test for sprt', () => {
    expect(run('sprt')).toEqual({ lines: [], action: { type: 'sprt' } });
  });
});

describe('interpret: anything else', () => {
  it('says the word is not known, quoting it as typed', () => {
    expect(run('xyz')).toEqual({ lines: [{ text: 'No command "xyz". Type help for the list.' }] });
    expect(text('make   me  tea')).toEqual(['No command "make me tea". Type help for the list.']);
    expect(text('GO')).toEqual(['No command "GO". Type help for the list.']);
  });

  it('suggests a known word within two edits', () => {
    expect(text('chss')).toEqual(['No command "chss". Did you mean "chess"? Type help for the list.']);
    expect(text('experiance')).toEqual([
      'No command "experiance". Did you mean "experience"? Type help for the list.',
    ]);
  });

  it('does not take an argument for a word that has none', () => {
    expect(text('now please')).toEqual(['No command "now please". Type help for the list.']);
    expect(run('flat everything').action).toBeUndefined();
  });

  it('does not trip over words that objects inherit', () => {
    for (const word of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(run(word).action, word).toBeUndefined();
      expect(text(word)[0], word).toMatch(/^No command /);
    }
  });
});
