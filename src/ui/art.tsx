import type { Rank } from '../game/levels';
import { cx } from './kit';

/* ---------- Avatar: layered SVG (gear + headgear), all original artwork ---------- */

const SKIN = '#c99a72';
const SKIN_SHADE = '#b3845e';

function Gear({ id }: { id: string }) {
  const torso = 'M18 120 C20 92 36 82 60 82 C84 82 100 92 102 120 Z';
  switch (id) {
    case 'pt':
      return (
        <g>
          <path d={torso} fill="#6b7280" />
          <path d="M48 82 Q60 92 72 82" fill="none" stroke="#4b5563" strokeWidth="3" />
        </g>
      );
    case 'plate':
    case 'pack':
      return (
        <g>
          <path d={torso} fill="#5b6b3f" />
          <rect x="36" y="88" width="48" height="32" rx="6" fill="#3f4a2c" />
          <rect x="40" y="100" width="12" height="12" rx="2" fill="#323b23" />
          <rect x="54" y="100" width="12" height="12" rx="2" fill="#323b23" />
          <rect x="68" y="100" width="12" height="12" rx="2" fill="#323b23" />
          {id === 'pack' && (
            <>
              <rect x="28" y="84" width="7" height="36" rx="3" fill="#2b3320" />
              <rect x="85" y="84" width="7" height="36" rx="3" fill="#2b3320" />
            </>
          )}
        </g>
      );
    case 'blues':
    case 'medals':
      return (
        <g>
          <path d={torso} fill="#17223b" />
          <path d="M50 82 L60 96 L70 82" fill="#f3f4f6" />
          <path d="M53 82 L60 92 L67 82" fill="#17223b" />
          <circle cx="60" cy="102" r="2" fill="#f5c84c" />
          <circle cx="60" cy="111" r="2" fill="#f5c84c" />
          <path d="M22 108 L32 92" stroke="#e5484d" strokeWidth="3" />
          <path d="M98 108 L88 92" stroke="#e5484d" strokeWidth="3" />
          {id === 'medals' && (
            <g>
              <rect x="36" y="94" width="16" height="4" fill="#e5484d" />
              <rect x="36" y="98" width="16" height="4" fill="#3b82f6" />
              <rect x="36" y="102" width="16" height="4" fill="#f5c84c" />
              <circle cx="44" cy="112" r="3.5" fill="#f5c84c" />
            </g>
          )}
        </g>
      );
    case 'ghillie':
      return (
        <g>
          <path d="M14 120 L18 104 L14 100 L24 94 L22 88 L34 86 L40 80 L50 84 L60 78 L70 84 L80 80 L86 86 L98 88 L96 94 L106 100 L102 104 L106 120 Z" fill="#4d5a2e" />
          <path d="M24 112 l6 -8 M40 104 l4 -9 M58 110 l3 -10 M76 104 l5 -8 M92 112 l4 -9" stroke="#6b7a3c" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    default: // utilities
      return (
        <g>
          <path d={torso} fill="#5f6b45" />
          <ellipse cx="38" cy="104" rx="9" ry="5" fill="#46512f" />
          <ellipse cx="78" cy="98" rx="10" ry="5" fill="#7a7650" />
          <ellipse cx="62" cy="114" rx="8" ry="4" fill="#3e4730" />
          <path d="M46 82 L60 94 L74 82" fill="none" stroke="#46512f" strokeWidth="4" />
        </g>
      );
  }
}

function Headgear({ id }: { id: string }) {
  const helmet = (fill: string) => (
    <g>
      <path d="M34 50 C34 26 86 26 86 50 L88 56 L32 56 Z" fill={fill} />
      <path d="M32 56 L88 56" stroke="rgba(0,0,0,.25)" strokeWidth="3" />
    </g>
  );
  switch (id) {
    case 'none':
      return <path d="M38 44 C40 30 80 30 82 44 C76 38 44 38 38 44 Z" fill="#3b2a1e" />;
    case 'boonie':
      return (
        <g>
          <ellipse cx="60" cy="48" rx="36" ry="7" fill="#6b7a4b" />
          <path d="M40 48 C40 30 80 30 80 48 Z" fill="#7d8c5a" />
          <rect x="40" y="42" width="40" height="4" fill="#5b6840" />
        </g>
      );
    case 'helmet':
      return helmet('#55623d');
    case 'gold-helmet':
      return (
        <g>
          {helmet('#d4a93a')}
          <path d="M44 38 Q52 32 62 32" stroke="#fde68a" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'nvg':
      return (
        <g>
          {helmet('#4b5636')}
          <rect x="52" y="44" width="16" height="6" rx="2" fill="#222" />
          <rect x="49" y="48" width="9" height="9" rx="3" fill="#111" />
          <rect x="62" y="48" width="9" height="9" rx="3" fill="#111" />
          <circle cx="53.5" cy="52.5" r="2" fill="#4ade80" />
          <circle cx="66.5" cy="52.5" r="2" fill="#4ade80" />
        </g>
      );
    case 'headset':
      return (
        <g>
          <path d="M38 44 C40 30 80 30 82 44 C76 38 44 38 38 44 Z" fill="#3b2a1e" />
          <path d="M34 58 C34 24 86 24 86 58" fill="none" stroke="#222" strokeWidth="5" />
          <rect x="29" y="52" width="10" height="16" rx="4" fill="#333" />
          <rect x="81" y="52" width="10" height="16" rx="4" fill="#333" />
          <path d="M34 66 Q40 78 52 76" fill="none" stroke="#333" strokeWidth="2.5" />
        </g>
      );
    case 'campaign':
      return (
        <g>
          <ellipse cx="60" cy="46" rx="38" ry="6" fill="#8a6d3b" />
          <path d="M42 46 L48 26 L60 22 L72 26 L78 46 Z" fill="#9c7c45" />
          <path d="M60 22 L60 44" stroke="#7a5f30" strokeWidth="2" />
          <rect x="42" y="40" width="36" height="4" fill="#5b4520" />
        </g>
      );
    case 'beret':
      return (
        <g>
          <path d="M34 46 C30 30 70 22 90 36 C92 42 86 46 80 46 Z" fill="#7f1d1d" />
          <rect x="36" y="44" width="46" height="4" rx="2" fill="#1f1f1f" />
          <circle cx="44" cy="40" r="3" fill="#f5c84c" />
        </g>
      );
    default: // patrol cover
      return (
        <g>
          <path d="M38 46 L40 30 L80 30 L82 46 Z" fill="#5f6b45" />
          <path d="M36 46 L84 46 L94 52 L36 50 Z" fill="#46512f" />
          <ellipse cx="50" cy="38" rx="6" ry="3" fill="#46512f" />
          <ellipse cx="70" cy="36" rx="5" ry="3" fill="#7a7650" />
        </g>
      );
  }
}

export function Avatar({ headgear, gear, hp, size = 120, className }: { headgear: string; gear: string; hp: number; size?: number; className?: string }) {
  const wounded = hp < 30;
  const down = hp <= 0;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={cx('shrink-0', className)} style={down ? { filter: 'grayscale(1)' } : undefined} aria-hidden>
      <defs>
        <clipPath id="av-clip">
          <circle cx="60" cy="60" r="58" />
        </clipPath>
      </defs>
      <circle cx="60" cy="60" r="58" fill="var(--color-surface-2)" />
      <g clipPath="url(#av-clip)">
        <Gear id={gear} />
        <rect x="52" y="70" width="16" height="14" fill={SKIN_SHADE} />
        <ellipse cx="60" cy="54" rx="21" ry="23" fill={SKIN} />
        <ellipse cx="39" cy="56" rx="3.5" ry="5" fill={SKIN_SHADE} />
        <ellipse cx="81" cy="56" rx="3.5" ry="5" fill={SKIN_SHADE} />
        <circle cx="52" cy="57" r="2.2" fill="#1f2937" />
        <circle cx="68" cy="57" r="2.2" fill="#1f2937" />
        <path d={wounded ? 'M54 68 Q60 65 66 68' : 'M54 67 Q60 70 66 67'} stroke="#7c4a2d" strokeWidth="2" fill="none" strokeLinecap="round" />
        <Headgear id={gear === 'ghillie' && headgear === 'cover' ? 'boonie' : headgear} />
        {wounded && (
          <g>
            <rect x="40" y="38" width="40" height="7" rx="3" fill="#f3f4f6" transform="rotate(-12 60 41)" />
            <path d="M58 37 h4 v-3 h3 v3 h3 v3 h-3 v3 h-3 v-3 h-4 z" fill="#ef4444" transform="rotate(-12 60 41)" />
          </g>
        )}
      </g>
      <circle cx="60" cy="60" r="58" fill="none" stroke={down ? 'var(--color-muted)' : wounded ? 'var(--color-danger)' : 'var(--color-accent)'} strokeWidth="3" />
    </svg>
  );
}

/* ---------- Rank insignia: chevrons over rockers ---------- */

export function RankInsignia({ rank, size = 40, className }: { rank: Rank; size?: number; className?: string }) {
  const { chevrons, rockers, device } = rank;
  if (!chevrons && !rockers) {
    return (
      <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden>
        <circle cx="20" cy="20" r="7" fill="none" stroke="var(--color-gold)" strokeWidth="2.5" />
      </svg>
    );
  }
  const h = 10 + chevrons * 7 + rockers * 6 + 4;
  const parts = [];
  for (let i = 0; i < chevrons; i++) {
    const y = 6 + i * 7;
    parts.push(<path key={`c${i}`} d={`M4 ${y + 8} L20 ${y} L36 ${y + 8}`} fill="none" stroke="var(--color-gold)" strokeWidth="3.6" strokeLinejoin="round" />);
  }
  const ry = 6 + chevrons * 7 + 6;
  for (let i = 0; i < rockers; i++) {
    const y = ry + i * 6;
    parts.push(<path key={`r${i}`} d={`M4 ${y} Q20 ${y + 7} 36 ${y}`} fill="none" stroke="var(--color-gold)" strokeWidth="3.4" />);
  }
  const cy = chevrons ? 6 + chevrons * 7 + 1 : 10;
  if (device === 'rifles') {
    parts.push(<path key="d" d={`M15 ${cy - 4} L25 ${cy + 4} M25 ${cy - 4} L15 ${cy + 4}`} stroke="var(--color-gold)" strokeWidth="1.8" strokeLinecap="round" />);
  } else if (device === 'star') {
    parts.push(<path key="d" d={`M20 ${cy - 5} l1.5 3.4 3.7.4-2.8 2.5.8 3.6-3.2-1.9-3.2 1.9.8-3.6-2.8-2.5 3.7-.4z`} fill="var(--color-gold)" />);
  }
  return (
    <svg viewBox={`0 0 40 ${h}`} width={size} height={(size * h) / 40} className={className} aria-hidden>
      {parts}
    </svg>
  );
}

/* ---------- Supply crate ---------- */

export function CrateArt({ pct, ready, opened, size = 64, animate }: { pct: number; ready: boolean; opened: boolean; size?: number; animate?: 'rattle' | 'open' }) {
  const fillH = Math.round(30 * Math.max(0, Math.min(1, pct)));
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} className={cx('shrink-0', animate === 'rattle' && 'anim-rattle')} aria-hidden>
      {(ready || opened) && <circle cx="40" cy="44" r="34" fill="var(--color-gold)" opacity={opened ? 0.12 : 0.22} />}
      <rect x="12" y="34" width="56" height="36" rx="4" fill="#6b5a3a" stroke="#4a3d26" strokeWidth="2" />
      <rect x="15" y={67 - fillH} width="50" height={fillH} fill="var(--color-gold)" opacity="0.85" />
      <path d="M12 46 H68 M12 58 H68" stroke="#4a3d26" strokeWidth="2" />
      <rect x="34" y="34" width="12" height="36" fill="#5a4a2e" />
      <g className={animate === 'open' ? 'anim-lid' : undefined} style={{ transformOrigin: '40px 30px' }}>
        {!opened && (
          <>
            <rect x="9" y="24" width="62" height="12" rx="3" fill="#7d6a45" stroke="#4a3d26" strokeWidth="2" />
            <rect x="34" y="24" width="12" height="12" fill="#5a4a2e" />
          </>
        )}
      </g>
      {ready && !opened && <text x="40" y="20" textAnchor="middle" fontSize="12">✨</text>}
      {opened && <path d="M9 34 L22 18 L72 22 L71 34" fill="#7d6a45" stroke="#4a3d26" strokeWidth="2" opacity="0.9" />}
    </svg>
  );
}

/* ---------- Target reticle around a debt icon ---------- */

export function TargetArt({ icon, defeated, size = 48 }: { icon: string; defeated: boolean; size?: number }) {
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" className="absolute inset-0" aria-hidden>
        <circle cx="24" cy="24" r="21" fill="none" stroke={defeated ? 'var(--color-muted)' : 'var(--color-danger)'} strokeWidth="2" strokeDasharray={defeated ? '3 4' : undefined} />
        <path d="M24 0 V8 M24 40 V48 M0 24 H8 M40 24 H48" stroke={defeated ? 'var(--color-muted)' : 'var(--color-danger)'} strokeWidth="2" />
      </svg>
      <span className={cx(defeated && 'opacity-40 grayscale')} style={{ fontSize: size * 0.42 }}>{icon}</span>
      {defeated && <span className="absolute font-mono font-black text-danger" style={{ fontSize: size * 0.5 }}>✕</span>}
    </div>
  );
}

/* ---------- Nav icons ---------- */

export function Icon({ name, className }: { name: 'home' | 'log' | 'quests' | 'character' | 'settings' | 'plus'; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" className={className} aria-hidden>
      {name === 'home' && (
        <g {...p}>
          <path d="M5 21V4" />
          <path d="M5 4h11l-2 4 2 4H5" />
          <path d="M3 21h8" />
        </g>
      )}
      {name === 'log' && (
        <g {...p}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </g>
      )}
      {name === 'quests' && (
        <g {...p}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
        </g>
      )}
      {name === 'character' && (
        <g {...p}>
          <path d="M6 4l6 3 6-3v6c0 5-3 8-6 10-3-2-6-5-6-10z" />
          <path d="M9 11l3-1.5L15 11" />
        </g>
      )}
      {name === 'settings' && (
        <g {...p}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </g>
      )}
      {name === 'plus' && (
        <g {...p} strokeWidth={2.6}>
          <path d="M12 5v14M5 12h14" />
        </g>
      )}
    </svg>
  );
}
