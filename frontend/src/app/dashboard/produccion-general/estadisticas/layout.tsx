import type { ReactNode } from 'react';
import { StatsSectionNav } from './StatsSectionNav';
import './statistics.css';

export default function StatisticsLayout({ children }: { children: ReactNode }) {
  return <div className="stats-module"><StatsSectionNav />{children}</div>;
}
