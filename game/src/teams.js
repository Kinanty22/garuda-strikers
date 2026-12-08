// The 12 Indonesian teams of GARUDA STRIKERS: name, kit colours, a short tag and
// three ratings (attack / defence / speed) that shape how fast and how sharp
// each side plays. Player names are drawn from Indonesian name pools.
import { randPick, shuffled } from './rng.js';

export const TEAMS = [
  { name: 'GARUDA JAKARTA', short: 'GRD', color: '#e11d2e', trim: '#ffffff', attack: 88, defence: 85, speed: 86 },
  { name: 'KOMODO FC', short: 'KMD', color: '#1e9e4a', trim: '#ffffff', attack: 84, defence: 83, speed: 85 },
  { name: 'BORNEO UNITED', short: 'BRN', color: '#f07b0a', trim: '#1c1c1c', attack: 82, defence: 84, speed: 83 },
  { name: 'JAWA TIMUR', short: 'JTM', color: '#1f6feb', trim: '#ffffff', attack: 86, defence: 82, speed: 84 },
  { name: 'SUMATERA SELATAN', short: 'SUM', color: '#f5c400', trim: '#1c1c1c', attack: 83, defence: 85, speed: 82 },
  { name: 'BALI UNITED', short: 'BLI', color: '#7b2fbe', trim: '#ffd94d', attack: 85, defence: 84, speed: 87 },
  { name: 'PAPUA BINTANG', short: 'PPA', color: '#0e7c7b', trim: '#ffffff', attack: 84, defence: 86, speed: 88 },
  { name: 'SULAWESI SELATAN', short: 'SLS', color: '#8b1e3f', trim: '#ffd94d', attack: 83, defence: 83, speed: 84 },
  { name: 'KALIMANTAN BARAT', short: 'KLB', color: '#2e86ab', trim: '#ffffff', attack: 81, defence: 85, speed: 82 },
  { name: 'LOMBOK FC', short: 'LMK', color: '#29b6f6', trim: '#0b2a4a', attack: 82, defence: 81, speed: 86 },
  { name: 'MALUKU UTARA', short: 'MLK', color: '#e91e63', trim: '#ffffff', attack: 84, defence: 82, speed: 85 },
  { name: 'ACEH DARUSSALAM', short: 'ACH', color: '#f5f5f5', trim: '#c62828', attack: 85, defence: 84, speed: 83 },
];

const FIRST_NAMES = [
  'Rizky', 'Bima', 'Andi', 'Fajar', 'Agus', 'Dedi', 'Eko', 'Putra', 'Arif', 'Bagas',
  'Yoga', 'Rian', 'Ilham', 'Dimas', 'Wahyu', 'Sandi', 'Teguh', 'Hendra', 'Rudi', 'Joko',
  'Fikri', 'Galih', 'Made', 'Komang', 'Ahmad', 'Budi', 'Dewi', 'Sigit', 'Raka', 'Feri',
];

const LAST_NAMES = [
  'Pratama', 'Saputra', 'Santoso', 'Wijaya', 'Kusuma', 'Ramadhan', 'Nugroho', 'Setiawan',
  'Gunawan', 'Hidayat', 'Maulana', 'Firmansyah', 'Pangestu', 'Anggara', 'Maharani',
  'Utama', 'Lestari', 'Prabowo', 'Siregar', 'Halim', 'Tanaka', 'Wibowo', 'Saputra',
  'Rahmadani', 'Kurniawan', 'Hakim', 'Syahputra', 'Fauzi', 'Ariansyah', 'Hutabarat',
];

/** 4-4-2 home spots as fractions of the pitch, home side attacking right. */
export const FORMATION_442 = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.2, y: 0.14 },
  { role: 'DF', x: 0.2, y: 0.38 },
  { role: 'DF', x: 0.2, y: 0.62 },
  { role: 'DF', x: 0.2, y: 0.86 },
  { role: 'MF', x: 0.44, y: 0.14 },
  { role: 'MF', x: 0.44, y: 0.38 },
  { role: 'MF', x: 0.44, y: 0.62 },
  { role: 'MF', x: 0.44, y: 0.86 },
  { role: 'FW', x: 0.68, y: 0.34 },
  { role: 'FW', x: 0.68, y: 0.66 },
];

/**
 * Build the 11 players of team `teamIndex` for a pitch of `pitchW` x `pitchH`
 * pixels. `attackingRight` mirrors the formation; `rng` names the squad.
 */
export function makeSquad(teamIndex, rng, pitchW, pitchH, attackingRight) {
  const team = TEAMS[teamIndex];
  const used = new Set();
  return FORMATION_442.map((spot, i) => {
    let name = '';
    for (let tries = 0; tries < 20 && (!name || used.has(name)); tries += 1) {
      name = `${randPick(rng, FIRST_NAMES)} ${randPick(rng, LAST_NAMES)}`;
    }
    used.add(name);
    const fx = attackingRight ? spot.x : 1 - spot.x;
    const x = pitchW * fx;
    const y = pitchH * spot.y;
    return {
      team: teamIndex,
      number: i + 1,
      name,
      role: spot.role,
      x,
      y,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      stamina: 100,
      sprinting: false,
      speed: 150 + team.speed * 0.9,
    };
  });
}

/** The 8-team Piala Nusantara bracket, seeded from the 12-team list. */
export function makeCupBracket(rng) {
  const picked = shuffled(rng, TEAMS.map((_, i) => i)).slice(0, 8);
  return {
    round: 'Perempat Final',
    roundIndex: 0,
    pairs: [
      [picked[0], picked[1]],
      [picked[2], picked[3]],
      [picked[4], picked[5]],
      [picked[6], picked[7]],
    ],
    winners: [],
  };
}
