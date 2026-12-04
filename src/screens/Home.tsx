import { motion } from 'framer-motion';
import { useCompact } from '../ui/useCompact';
import { Link } from 'react-router-dom';
import { useStore } from '../data/store';
import { openRewardCount, progressOf, teamMessage, teamWeek, totalOf } from '../logic/points';
import { Avatar } from '../components/Avatar';
import { Ring } from '../components/Ring';
import { CountUp } from '../components/CountUp';
import { FloatingStars } from '../components/FloatingStars';
import { SyncBadge } from '../components/SyncBadge';

export function Home() {
  const compact = useCompact();
  const { data } = useStore();
  const kids = [...data.kids].sort((a, b) => a.order - b.order);
  const many = kids.length > 2;
  const team = teamWeek(data);
  const pending = data.entries.filter((e) => e.status === 'pending').length + openRewardCount(data);
  return (
    <div className={'screen home' + (many ? ' many' : '')}>
      <FloatingStars count={12} />
      <header className="home-head">
        <motion.h1 initial={{ scale: 0.6, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 10 }}>
          <span className="logo-star">⭐</span> Punkte-Helden
        </motion.h1>
        <p className="who">Wer bist du?</p>
      </header>

      <div className="kid-picker">
        {kids.map((k, i) => {
          const total = totalOf(data, k.id);
          const p = progressOf(total, data.settings.milestoneSize);
          return (
            <motion.div key={k.id} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 + i * 0.12, type: 'spring' }}>
              <Link to={`/kind/${k.id}`} className="kid-card" style={{ ['--kid' as string]: k.color }}>
                <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 2.4 + i * 0.4, ease: 'easeInOut' }}>
                  <Avatar kid={k} size={compact ? (many ? 58 : 72) : 110} />
                </motion.div>
                <div className="kid-card-info">
                  <div className="kid-card-name">{k.name}</div>
                  <div className="kid-card-ring">
                    <Ring ratio={p.ratio} size={compact ? (many ? 54 : 64) : 92} stroke={compact ? 7 : 11} color={k.color}>
                      <CountUp value={total} className="kid-card-pts" />
                    </Ring>
                    <div className="kid-card-meta">
                      <b>{p.current ? p.current.label : 'Start'}</b>
                      <span>noch {p.toGo} bis {p.next.label}</span>
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      <motion.div className="team-banner" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5 }}>
        <span className="team-icon">🤝</span>
        <span>{teamMessage(team.total, kids)}</span>
      </motion.div>

      <nav className="home-links">
        <Link to="/monitor" className="pill">
          📺 Übersichts-Monitor
        </Link>
        <Link to="/stundenplan" className="pill">
          📅 Stundenplan
        </Link>
        <Link to="/eltern" className="pill">
          🔒 Eltern{pending > 0 && <span className="pill-count">{pending}</span>}
        </Link>
      </nav>
      <footer className="home-foot">
        <SyncBadge />
      </footer>
    </div>
  );
}
