// teams.js — the 12 Indonesian clubs of GARUDA STRIKERS. Every team has its own
// colours, ratings and an 11-man squad of Indonesian players with fixed names,
// so each match-up feels different. Original names, invented for this game.
export const TEAMS = [
  { name: 'GARUDA JAKARTA', short: 'GRD', color: '#d21f2b', trim: '#ffffff', attack: 88, defense: 84, speed: 86 },
  { name: 'KOMODO FC', short: 'KMD', color: '#1d7a3d', trim: '#ffd23f', attack: 82, defense: 85, speed: 80 },
  { name: 'BORNEO UNITED', short: 'BRN', color: '#f08c00', trim: '#1b1b1b', attack: 84, defense: 80, speed: 83 },
  { name: 'JAWA TIMUR', short: 'JTM', color: '#0b5fa5', trim: '#ffffff', attack: 81, defense: 82, speed: 84 },
  { name: 'SUMATERA SELATAN', short: 'SMS', color: '#7b2fbe', trim: '#ffd23f', attack: 79, defense: 81, speed: 78 },
  { name: 'BALI UNITED', short: 'BLI', color: '#e63946', trim: '#ffd23f', attack: 83, defense: 79, speed: 88 },
  { name: 'PAPUA BINTANG', short: 'PPA', color: '#111111', trim: '#ff5d8f', attack: 86, defense: 78, speed: 90 },
  { name: 'SULAWESI SELATAN', short: 'SLS', color: '#00838f', trim: '#ffffff', attack: 80, defense: 83, speed: 82 },
  { name: 'KALIMANTAN BARAT', short: 'KLB', color: '#5d4037', trim: '#ffd23f', attack: 77, defense: 84, speed: 76 },
  { name: 'LOMBOK FC', short: 'LMK', color: '#2e7d32', trim: '#ffffff', attack: 78, defense: 77, speed: 85 },
  { name: 'MALUKU UTARA', short: 'MLU', color: '#1565c0', trim: '#ffd23f', attack: 76, defense: 80, speed: 81 },
  { name: 'ACEH DARUSSALAM', short: 'ACH', color: '#c62828', trim: '#ffd23f', attack: 82, defense: 86, speed: 79 },
];

// Formation anchors (u: 0 = own goal, 1 = opponent goal; v: 0 = top, 1 = bottom).
// 1 GK, 4 DF, 4 MF, 2 FW — a 4-4-2.
export const FORMATION = [
  { role: 'GK', u: 0.05, v: 0.5 },
  { role: 'DF', u: 0.2, v: 0.14 },
  { role: 'DF', u: 0.18, v: 0.38 },
  { role: 'DF', u: 0.18, v: 0.62 },
  { role: 'DF', u: 0.2, v: 0.86 },
  { role: 'MF', u: 0.4, v: 0.16 },
  { role: 'MF', u: 0.38, v: 0.4 },
  { role: 'MF', u: 0.38, v: 0.6 },
  { role: 'MF', u: 0.4, v: 0.84 },
  { role: 'FW', u: 0.6, v: 0.34 },
  { role: 'FW', u: 0.6, v: 0.66 },
];

const FIRST = [
  'Agus', 'Budi', 'Rizky', 'Fajar', 'Andi', 'Dedi', 'Eko', 'Yusuf', 'Rian', 'Dimas',
  'Putra', 'Made', 'Wayan', 'Bambang', 'Slamet', 'Joko', 'Hendra', 'Ilham', 'Bagas', 'Arif',
  'Teguh', 'Rudi', 'Sandi', 'Fikri', 'Doni', 'Asep', 'Udin', 'Tono', 'Hadi', 'Gilang',
];
const LAST = [
  'Santoso', 'Pratama', 'Wijaya', 'Saputra', 'Nugroho', 'Setiawan', 'Hidayat', 'Ramadhan',
  'Kurniawan', 'Gunawan', 'Firmansyah', 'Maulana', 'Siregar', 'Halim', 'Laksmana', 'Pangestu',
  'Anggara', 'Mahendra', 'Suharto', 'Wibowo', 'Utama', 'Hakim', 'Rahman', 'Sutrisno',
];

function playerName(teamIndex, slot) {
  const first = FIRST[(teamIndex * 7 + slot * 3) % FIRST.length];
  const last = LAST[(teamIndex * 5 + slot * 11) % LAST.length];
  return `${first} ${last}`;
}

/** Build an 11-man squad for a team. `home` plays left-to-right. */
export function buildSquad(team, home, rng) {
  const teamIndex = TEAMS.indexOf(team);
  return FORMATION.map((spot, i) => {
    const pace = team.speed + rng.range(-6, 6);
    return {
      name: playerName(teamIndex, i),
      num: i === 0 ? 1 : i + 1,
      role: spot.role,
      team: home ? 'home' : 'away',
      home,
      u: spot.u,
      v: spot.v,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      face: home ? 1 : -1,
      stamina: 100,
      pace: Math.max(55, Math.min(99, Math.round(pace))),
      skill: Math.round(team.attack + rng.range(-5, 5)),
      hasBall: false,
    };
  });
}
