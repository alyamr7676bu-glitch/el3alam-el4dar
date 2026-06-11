export const JOBS: Record<number, { name: string; salary: number }> = {
  1:  { name: "عاطل",          salary: 0   },
  2:  { name: "عامل نظافة",    salary: 10  },
  3:  { name: "سباك",          salary: 15  },
  4:  { name: "كهربائي",       salary: 20  },
  5:  { name: "عامل توصيل",    salary: 25  },
  6:  { name: "ميكانيكي",      salary: 30  },
  7:  { name: "نجار",          salary: 35  },
  8:  { name: "حداد",          salary: 38  },
  9:  { name: "طباخ",          salary: 42  },
  10: { name: "موظف بنك",      salary: 50  },
  15: { name: "مدير فرع",      salary: 75  },
  20: { name: "مدير متجر",     salary: 100 },
  30: { name: "مدير عمليات",   salary: 200 },
  40: { name: "تاجر كبير",     salary: 300 },
  50: { name: "ملياردير",      salary: 400 },
  60: { name: "ملك التجارة",   salary: 500 },
};

export function getJobForLevel(level: number): { name: string; salary: number } {
  const thresholds = Object.keys(JOBS).map(Number).sort((a, b) => b - a);
  for (const threshold of thresholds) {
    if (level >= threshold) {
      return JOBS[threshold];
    }
  }
  return JOBS[1];
}

export function getLevelFromXP(xp: number): number {
  return Math.floor(xp / 100) + 1;
}

export const MARKET_ASSETS = [
  { key: "bicycle",     name: "عجلة",       emoji: "🚲", basePrice: 100  },
  { key: "phone",       name: "هاتف",       emoji: "📱", basePrice: 100  },
  { key: "console",     name: "جهاز ألعاب", emoji: "🎮", basePrice: 200  },
  { key: "car",         name: "سيارة",      emoji: "🚗", basePrice: 500  },
  { key: "gold",        name: "ذهب",        emoji: "🪙", basePrice: 800  },
  { key: "diamond",     name: "ألماس",      emoji: "💎", basePrice: 1500 },
  { key: "house",       name: "منزل",       emoji: "🏠", basePrice: 2000 },
  { key: "building",    name: "عمارة",      emoji: "🏢", basePrice: 5000 },
  { key: "camel",       name: "عجل",        emoji: "🐪", basePrice: 3000 },
  { key: "property",    name: "ممتلكات",    emoji: "🏘️", basePrice: 8000 },
];

export const HACKER_COST      = 400;
export const HACKER_DAYS      = 7;
export const PROTECTION_COST  = 200;
export const PROTECTION_DAYS  = 7;
export const BANK_OPEN_FEE    = 50;
export const BANK_TAX         = 10;
export const BANK_MAX         = 1000;
export const STARTING_CASH    = 100;
export const STEAL_AMOUNT     = 25;
export const COURT_REWARD     = 20;
export const COURT_XP         = 15;
export const STEAL_XP         = 5;
export const COURT_WRONG_FINE = 25;
export const LOAN_CHANGE_PASSWORD_COST = 100;
export const LOAN_MAX = 1000;
export const LOAN_DAYS_UNTIL_PENALTY = 7;

// Cairo is UTC+2 always (Egypt abolished DST in 2011)
const CAIRO_OFFSET_MS = 2 * 60 * 60 * 1000;

export function toCairoDate(d: Date): Date {
  return new Date(d.getTime() + CAIRO_OFFSET_MS);
}

export function isSameDay(a: Date, b: Date): boolean {
  const ca = toCairoDate(a);
  const cb = toCairoDate(b);
  return (
    ca.getUTCFullYear() === cb.getUTCFullYear() &&
    ca.getUTCMonth()    === cb.getUTCMonth()    &&
    ca.getUTCDate()     === cb.getUTCDate()
  );
}

// Returns start of current Cairo day as a UTC Date
export function getCairoDayStart(): Date {
  const now = new Date();
  const cairo = toCairoDate(now);
  // Midnight Cairo = cairo with time zeroed, then subtract offset back to UTC
  const midnightCairo = new Date(Date.UTC(
    cairo.getUTCFullYear(),
    cairo.getUTCMonth(),
    cairo.getUTCDate(),
    0, 0, 0, 0
  ));
  return new Date(midnightCairo.getTime() - CAIRO_OFFSET_MS);
}

// Returns start of current Cairo week (Sunday midnight Cairo time) as UTC Date
export function getCairoWeekStart(): Date {
  const cairo = toCairoDate(new Date());
  const day = cairo.getUTCDay(); // 0=Sun
  const midnightCairo = new Date(Date.UTC(
    cairo.getUTCFullYear(),
    cairo.getUTCMonth(),
    cairo.getUTCDate() - day,
    0, 0, 0, 0
  ));
  return new Date(midnightCairo.getTime() - CAIRO_OFFSET_MS);
}

export function isSameWeek(a: Date, b: Date): boolean {
  const wa = getCairoWeekStartOf(a);
  const wb = getCairoWeekStartOf(b);
  return wa.getTime() === wb.getTime();
}

function getCairoWeekStartOf(d: Date): Date {
  const cairo = toCairoDate(d);
  const day = cairo.getUTCDay();
  const midnightCairo = new Date(Date.UTC(
    cairo.getUTCFullYear(),
    cairo.getUTCMonth(),
    cairo.getUTCDate() - day,
    0, 0, 0, 0
  ));
  return new Date(midnightCairo.getTime() - CAIRO_OFFSET_MS);
}

export function hasLoanPenalty(player: { loanRepaid: boolean; loanTakenAt: Date | string | null }): boolean {
  if (player.loanRepaid) return false;
  if (!player.loanTakenAt) return false;
  const daysSinceLoan = (Date.now() - new Date(player.loanTakenAt).getTime()) / (1000 * 60 * 60 * 24);
  return daysSinceLoan >= LOAN_DAYS_UNTIL_PENALTY;
}
