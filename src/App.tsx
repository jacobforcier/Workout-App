import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import Layout from './components/Layout'
import { ErrorBox, Spinner } from './components/ui'
import { isConfigured } from './config'
import EditSession from './pages/EditSession'
import ExerciseDetail from './pages/ExerciseDetail'
import Family from './pages/Family'
import AddFood from './pages/food/AddFood'
import EditFood from './pages/food/EditFood'
import Food from './pages/Food'
import { RecipeDetail, RecipeList } from './pages/Recipes'
import Leaderboard from './pages/Leaderboard'
import Library from './pages/Library'
import Login from './pages/Login'
import NewPassword from './pages/NewPassword'
import SessionPlayer from './pages/SessionPlayer'
import Today from './pages/Today'
import WorkoutDetail from './pages/WorkoutDetail'
import { useApp } from './state/AppContext'

// Charts are heavy; load them only when the Progress tab opens.
const Progress = lazy(() => import('./pages/Progress'))

export default function App() {
  const { session, authReady, membership, membershipError, reloadHousehold, resettingPassword, kidMode } = useApp()

  if (!isConfigured) {
    return (
      <Shell>
        <ErrorBox
          title="Supabase is not configured"
          error="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README) and rebuild."
        />
      </Shell>
    )
  }
  if (!authReady) return <Spinner />
  if (!session) return <Login />
  if (resettingPassword) return <NewPassword />
  if (membershipError) {
    return (
      <Shell>
        <ErrorBox error={membershipError} onRetry={reloadHousehold} title="Couldn't load your household" />
      </Shell>
    )
  }
  if (!membership) return <Spinner label="Setting up your household…" />

  return (
    <div className={kidMode ? 'kid' : ''}>
      <Routes>
        <Route path="/session/:workoutId" element={<SessionRoute />} />
        <Route element={<Layout />}>
          <Route index element={<Today />} />
          <Route path="library" element={<Library />} />
          <Route path="library/workout/:id" element={<WorkoutDetail />} />
          <Route path="library/exercise/:id" element={<ExerciseDetail />} />
          <Route
            path="progress"
            element={
              <Suspense fallback={<Spinner />}>
                <Progress />
              </Suspense>
            }
          />
          <Route path="progress/edit/:id" element={<EditSession />} />
          <Route path="food" element={<Food />} />
          <Route path="food/add" element={<AddFood />} />
          <Route path="food/edit/:id" element={<EditFood />} />
          <Route path="food/recipes" element={<RecipeList />} />
          <Route path="food/recipes/:id" element={<RecipeDetail />} />
          <Route path="board" element={<Leaderboard />} />
          <Route path="family" element={<Family />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </div>
  )
}

/** Waits for the athletes, so reopening the page in the middle of a workout comes back to it. */
function SessionRoute() {
  const { activeAthlete, athletesReady, athletesError, reloadAthletes } = useApp()
  if (activeAthlete) return <SessionPlayer key={activeAthlete.id} />
  if (athletesError) {
    return (
      <Shell>
        <ErrorBox error={athletesError} onRetry={() => void reloadAthletes()} title="Couldn't load your profiles" />
      </Shell>
    )
  }
  return athletesReady ? <Navigate to="/family" replace /> : <Spinner />
}

function Shell({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-xl p-4">{children}</main>
}
