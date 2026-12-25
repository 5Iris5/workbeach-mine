import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { TodayPage } from './features/today/TodayPage'
import { ChatPage } from './features/chat/ChatPage'
import { LearningPage } from './features/learning/LearningPage'
import { HealthPage } from './features/health/HealthPage'
import { LifePage } from './features/life/LifePage'
import { LifeEditorPage } from './features/life/LifeEditorPage'
import { LifeArticlePage } from './features/life/LifeArticlePage'
import { InspirationPage } from './features/inspiration/InspirationPage'
import { CalendarPage } from './features/calendar/CalendarPage'
import { AnnualGoalsPage } from './features/calendar/AnnualGoalsPage'
import { ReviewPage } from './features/review/ReviewPage'
import { AuthGate } from './features/auth/AuthGate'
import { SettingsPage } from './features/settings/SettingsPage'
import { navGroups, settingsItem } from './navigation'

export default function App() {
  const routes = [...navGroups.flatMap((group) => group.items), settingsItem].filter(
    (item) =>
      item.path !== '/today' &&
      item.path !== '/chat' &&
      item.path !== '/learning' &&
      item.path !== '/health' &&
      item.path !== '/life' &&
      item.path !== '/inspiration' &&
      item.path !== '/calendar' &&
      item.path !== '/review' &&
      item.path !== '/settings',
  )

  return (
    <AuthGate>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/today" replace />} />
          <Route path="/today" element={<TodayPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/learning" element={<LearningPage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/life" element={<LifePage />} />
          <Route path="/life/edit" element={<LifeEditorPage />} />
          <Route path="/life/edit/:id" element={<LifeEditorPage />} />
          <Route path="/life/:id" element={<LifeArticlePage />} />
          <Route path="/inspiration" element={<InspirationPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/calendar/goals" element={<AnnualGoalsPage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/settings" element={<SettingsPage />} />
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
    </AuthGate>
  )
}
