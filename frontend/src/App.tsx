import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AdminPage } from "./pages/AdminPage";
import { AuthPage } from "./pages/AuthPage";
import { ForumPage, ForumRequestPage } from "./pages/ForumPage";
import { HomePage } from "./pages/HomePage";
import { InfoPage, NotFoundPage } from "./pages/InfoPages";
import { PlaygroundPage } from "./pages/PlaygroundPage";
import { MyProfilePage, PublicProfilePage } from "./pages/ProfilePage";
import { PromptPage } from "./pages/PromptPage";
import { PublishPage } from "./pages/PublishPage";
import { SearchPage } from "./pages/SearchPage";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="recherche" element={<SearchPage />} />
        <Route path="prompts/:id" element={<PromptPage />} />
        <Route path="prompts/:id/modifier" element={<PublishPage />} />
        <Route path="publier" element={<PublishPage />} />
        <Route path="profil" element={<MyProfilePage />} />
        <Route path="u/:username" element={<PublicProfilePage />} />
        <Route path="connexion" element={<AuthPage key="login" mode="login" />} />
        <Route path="inscription" element={<AuthPage key="signup" mode="signup" />} />
        <Route path="playground" element={<PlaygroundPage />} />
        <Route path="forum" element={<ForumPage />} />
        <Route path="forum/:id" element={<ForumRequestPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="a-propos" element={<InfoPage slug="a-propos" />} />
        <Route path="regles" element={<InfoPage slug="regles" />} />
        <Route path="mentions-legales" element={<InfoPage slug="mentions-legales" />} />
        <Route path="confidentialite" element={<InfoPage slug="confidentialite" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
