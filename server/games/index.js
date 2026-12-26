// 게임 레지스트리 — 각 엔진은 { id, name, tagline, origin, players:{min,max}, rules[], setup, action, view, timeout?, leave? }
import fork from './fork.js';
import limit13 from './limit13.js';
import fogmarket from './fogmarket.js';
import cylinder from './cylinder.js';
import gems from './gems.js';
import sealedbingo from './sealedbingo.js';
import fence from './fence.js';
import hiddenword from './hiddenword.js';
import eqblocks from './eqblocks.js';
import limitdraw from './limitdraw.js';
import bidfive from './bidfive.js';
import movecard from './movecard.js';
import colorthreads from './colorthreads.js';
import eqsignal from './eqsignal.js';
import coinmemory from './coinmemory.js';
import greyjars from './greyjars.js';
import magicsquare from './magicsquare.js';

const list = [fork, limit13, fogmarket, cylinder, gems, sealedbingo, fence, hiddenword, eqblocks, limitdraw, bidfive, movecard, colorthreads, eqsignal, coinmemory, greyjars, magicsquare];
export const GAMES = Object.fromEntries(list.map(g => [g.id, g]));
export const GAME_LIST = list.map(g => ({ id: g.id, name: g.name, tagline: g.tagline, origin: g.origin, players: g.players, rules: g.rules, kind: g.kind || 'main', icon: g.icon || '🎲' }));
