import { GAME_PHASES, rateOf, type ClockStats, type DescribedMistake, type DeviationStats, type PlayerProfile } from '@chess-trainer/core';
import { textElement } from '../dom';
import { findingText } from './findingText';
import { colorLabel, count, dateLabel, moveLabel, moveLabelOfPly, per100, percent, phaseLabel, tallyText, timeClassLabel } from './gamesFormat';

const MAX_OPENINGS = 8;

/** Arma el HTML del perfil: cada sección es una tarjeta, y solo aparecen las que tienen datos. */
export function renderProfile(profile: PlayerProfile): HTMLElement[] {
  const sections = [findingsSection(profile), resultsSection(profile), openingsSection(profile)];
  if (profile.analyzedGames > 0) sections.push(phasesSection(profile), clockSection(profile.clock), mistakesSection(profile.costliestMistakes));
  else sections.push(card('Errores', [textElement('p', 'Analiza tus partidas para ver en qué fase y con cuánto tiempo fallas.', 'muted')]));
  if (profile.deviations.length > 0) sections.push(deviationsSection(profile.deviations));
  return sections;
}

function card(title: string, children: readonly HTMLElement[]): HTMLElement {
  const section = document.createElement('section');
  section.className = 'card profile-card';
  section.append(textElement('h2', title), ...children);
  return section;
}

function list(items: readonly HTMLElement[], className = 'profile-list'): HTMLElement {
  const element = document.createElement('ul');
  element.className = className;
  for (const item of items) {
    const entry = document.createElement('li');
    entry.append(item);
    element.append(entry);
  }
  return element;
}

function line(...parts: readonly (string | HTMLElement)[]): HTMLElement {
  const element = document.createElement('span');
  element.append(...parts);
  return element;
}

function gameLink(url: string, text = 'Ver partida'): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = text;
  return link;
}

function findingsSection({ findings, analyzedGames }: PlayerProfile): HTMLElement {
  if (findings.length === 0) {
    const hint = analyzedGames > 0 ? 'No aparece ningún punto débil claro: sigue así.' : 'Analiza tus partidas para encontrar tus puntos débiles.';
    return card('Lo que más te cuesta', [textElement('p', hint, 'muted')]);
  }
  const items = findings.map((finding) => {
    const { title, detail, advice } = findingText(finding);
    return line(textElement('strong', title), textElement('span', detail, 'finding-detail'), textElement('span', advice, 'finding-advice'));
  });
  return card('Lo que más te cuesta', [list(items, 'findings')]);
}

function resultsSection({ byTimeClass, byColor }: PlayerProfile): HTMLElement {
  const rows = byTimeClass.map(({ timeClass, tally, currentRating }) =>
    line(textElement('strong', `${timeClassLabel(timeClass)} (${currentRating})`), ` ${tallyText(tally)}`),
  );
  const colors = (['white', 'black'] as const).map((color) => line(textElement('strong', `Con ${colorLabel(color)}`), ` ${tallyText(byColor[color])}`));
  return card('Resultados', [list([...rows, ...colors])]);
}

function openingsSection({ openings }: PlayerProfile): HTMLElement {
  const items = openings
    .slice(0, MAX_OPENINGS)
    .map(({ family, color, tally }) => line(textElement('strong', family), ` con ${colorLabel(color)}: ${tallyText(tally)}`));
  return card('Aperturas que más juegas', items.length > 0 ? [list(items)] : [textElement('p', 'Sin datos de aperturas.', 'muted')]);
}

function phasesSection({ phases }: PlayerProfile): HTMLElement {
  const table = document.createElement('table');
  table.className = 'phase-table';
  const header = document.createElement('tr');
  for (const title of ['Fase', 'Jugadas', 'Impr.', 'Errores', 'Graves', 'Cada 100']) header.append(textElement('th', title));
  table.append(header);
  for (const phase of GAME_PHASES) {
    const stats = phases[phase];
    const row = document.createElement('tr');
    const errors = rateOf(stats.mistakes + stats.blunders, stats.moves);
    for (const value of [phaseLabel(phase), stats.moves, stats.inaccuracies, stats.mistakes, stats.blunders, per100(errors)]) row.append(textElement('td', String(value)));
    table.append(row);
  }
  return card('Errores por fase', [table, textElement('p', 'Impr.: imprecisiones. Cada 100: errores y errores graves por cada 100 jugadas tuyas.', 'muted small')]);
}

function clockSection(clock: ClockStats): HTMLElement {
  return card('Reloj', [
    list([
      line(textElement('strong', 'Con apuro de tiempo: '), `${per100(rateOf(clock.pressuredErrors, clock.pressuredMoves))} errores cada 100 jugadas (${count(clock.pressuredMoves, 'jugada', 'jugadas')})`),
      line(textElement('strong', 'Con tiempo: '), `${per100(rateOf(clock.calmErrors, clock.calmMoves))} errores cada 100 jugadas`),
      line(textElement('strong', 'Derrotas por tiempo: '), `${clock.lossesOnTime} de ${clock.losses}`),
    ]),
  ]);
}

function mistakesSection(mistakes: readonly DescribedMistake[]): HTMLElement {
  if (mistakes.length === 0) return card('Tus errores más caros', [textElement('p', 'No hay errores graves en las partidas analizadas.', 'muted')]);
  const items = mistakes.map((mistake) => {
    const { assessment } = mistake;
    const color = mistake.fen.split(' ')[1] === 'b' ? 'black' : 'white';
    const best = mistake.bestSan === undefined ? '' : ` (mejor: ${mistake.bestSan})`;
    return line(
      textElement('strong', `${moveLabel(mistake.moveNumber, color)} ${mistake.playedSan}`),
      `${best}: tu probabilidad de ganar bajó ${percent(assessment.loss / 2)}. Contra ${mistake.opponent}, ${dateLabel(mistake.playedAt)}. `,
      gameLink(mistake.gameUrl),
    );
  });
  return card('Tus errores más caros', [list(items)]);
}

function deviationsSection(deviations: readonly DeviationStats[]): HTMLElement {
  const items = deviations.map(({ deviation, games, lastGameUrl }) =>
    line(
      textElement('strong', `${deviation.repertoireName}, ${moveLabelOfPly(deviation.ply)}`),
      ` jugaste ${deviation.playedSan}; tu repertorio dice ${deviation.expectedSan} (${count(games, 'partida', 'partidas')}). `,
      gameLink(lastGameUrl, 'Ver la última'),
    ),
  );
  return card('Dónde te sales de tu repertorio', [list(items)]);
}
