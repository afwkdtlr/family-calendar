import { Navigate, Route, Routes } from "react-router-dom";
import { FamilyWelcome } from "./components/FamilyWelcome.jsx";
import { InstallPrompt } from "./components/InstallPrompt.jsx";
import { GuestRoute, ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import { AdminPage } from "./pages/AdminPage.jsx";
import { CalendarPage } from "./pages/CalendarPage.jsx";
import { BoardPage } from "./pages/BoardPage.jsx";
import { FamilyInfoPage } from "./pages/FamilyInfoPage.jsx";
import { GamePage } from "./pages/GamePage.jsx";
import { OmokGamePage } from "./pages/OmokGamePage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { PendingPage } from "./pages/PendingPage.jsx";
import { RegisterPage } from "./pages/RegisterPage.jsx";
import { SurveyPage } from "./pages/SurveyPage.jsx";

export default function App() {
  const { welcome, dismissWelcome } = useAuth();

  return (
    <>
    <Routes>
      <Route
        path="/login"
        element={
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        }
      />
      <Route
        path="/register"
        element={
          <GuestRoute>
            <RegisterPage />
          </GuestRoute>
        }
      />
      <Route path="/pending" element={<PendingPage />} />
      <Route
        path="/calendar"
        element={
          <ProtectedRoute>
            <CalendarPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/game"
        element={
          <ProtectedRoute>
            <GamePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/family-info"
        element={
          <ProtectedRoute>
            <FamilyInfoPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/board"
        element={
          <ProtectedRoute>
            <BoardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/board/new"
        element={
          <ProtectedRoute>
            <BoardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/board/:postId"
        element={
          <ProtectedRoute>
            <BoardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/surveys"
        element={
          <ProtectedRoute>
            <SurveyPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/surveys/new"
        element={
          <ProtectedRoute>
            <SurveyPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/surveys/:surveyId/edit"
        element={
          <ProtectedRoute>
            <SurveyPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/surveys/:surveyId"
        element={
          <ProtectedRoute>
            <SurveyPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/game/omok"
        element={
          <ProtectedRoute>
            <OmokGamePage />
          </ProtectedRoute>
        }
      />
      <Route path="/game/matgo" element={<Navigate to="/game" replace />} />
      <Route path="/game/dodge" element={<Navigate to="/game" replace />} />
      <Route path="/game/yut" element={<Navigate to="/game" replace />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute requireAdmin>
            <AdminPage />
          </ProtectedRoute>
        }
      />
      <Route path="/" element={<Navigate to="/calendar" replace />} />
      <Route path="*" element={<Navigate to="/calendar" replace />} />
    </Routes>
    {welcome && (
      <FamilyWelcome url={welcome.url} name={welcome.name} onDone={dismissWelcome} />
    )}
    <InstallPrompt paused={Boolean(welcome)} />
    </>
  );
}
