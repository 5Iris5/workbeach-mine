import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { TodayPage } from './features/today/TodayPage'
import { LearningPage } from './features/learning/LearningPage'
import { HealthPage } from './features/health/HealthPage'
import { navGroups, settingsItem } from './navigation'

export default function App() {
  const routes = [...navGroups.flatMap((group) => group.items), settingsItem].filter(
    (item) => item.path !== '/today' && item.path !== '/learning' && item.path !== '/health',
  )

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/today" replace />} />
        <Route path="/today" element={<TodayPage />} />
        <Route path="/learning" element={<LearningPage />} />
        <Route path="/health" element={<HealthPage />} />
        {routes.map((item) => (
          <Route
            key={item.path}
            path={item.path}
            element={<PlaceholderPage />}
          />
        ))}
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Route>
    </Routes>
  )
}
