import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import CollectionPage from './pages/CollectionPage.jsx';
import ImportPage from './pages/ImportPage.jsx';
import RecipeDetailPage from './pages/RecipeDetailPage.jsx';
import ShoppingPage from './pages/ShoppingPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import SettingsUnitsPage from './pages/SettingsUnitsPage.jsx';
import SettingsPantryPage from './pages/SettingsPantryPage.jsx';
import AdminPage from './pages/AdminPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<CollectionPage />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="/rezept/:id" element={<RecipeDetailPage />} />
        <Route path="/einkauf" element={<ShoppingPage />} />
        <Route path="/einstellungen" element={<SettingsPage />} />
        <Route path="/einstellungen/einheiten" element={<SettingsUnitsPage />} />
        <Route path="/einstellungen/grundzutaten" element={<SettingsPantryPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
