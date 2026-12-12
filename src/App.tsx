import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout/Layout";
import AuthListener from "./components/AuthListener";
import ScrollToTop from "./components/ScrollToTop";
import ListingPage from "./pages/ListingPage";
import LocationPage from "./pages/LocationPage";
import PropertyDetailsPage from "./pages/PropertyDetailsPage";
import PublicPropertyPage from "./pages/PublicPropertyPage";
import LoginPage from "./pages/LoginPage";
import SignUpPage from "./pages/SignUpPage";
import ProfilePage from "./pages/ProfilePage";
import VerificationPage from "./pages/VerificationPage";
import AgentOnboardingPage from "./pages/AgentOnboardingPage";
import AffordabilityPage from "./pages/AffordabilityPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import BuyerDashboardPage from "./pages/BuyerDashboardPage";
import PostPropertyPage from "./pages/PostPropertyPage";
import PostRequestPage from "./pages/PostRequestPage";
import MyRequestsPage from "./pages/MyRequestsPage";
import BuyerRequestsPage from "./pages/BuyerRequestsPage";
import AuthCallbackPage from "./pages/AuthCallbackPage";
import AgentDashboardPage from "./pages/AgentDashboardPage";
import MyListingsPage from "./pages/MyListingsPage";
import ListingOverviewPage from "./pages/ListingOverviewPage";
import EditListingPage from "./pages/EditListingPage";
import FeedPage from "./pages/FeedPage";
import SavedPropertiesPage from "./pages/SavedPropertiesPage";
import CardPreviewPage from "./pages/CardPreviewPage";
import AgentProfilePage from "./pages/AgentProfilePage";

function App() {
  return (
    <AuthListener>
      <ScrollToTop />
      <Layout>
        <Routes>
          <Route path="/" element={<ListingPage />} />
          <Route path="/locations/:slug" element={<LocationPage />} />
          <Route path="/locations/:slug/:combo" element={<LocationPage />} />
          <Route path="/property/:slug" element={<PropertyDetailsPage />} />
          <Route path="/share/:slug" element={<PublicPropertyPage />} />
          <Route path="/agent/:slug" element={<AgentProfilePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/verification" element={<VerificationPage />} />
          <Route path="/affordability" element={<AffordabilityPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/dashboard" element={<BuyerDashboardPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/post-property" element={<PostPropertyPage />} />
          <Route path="/post-request" element={<PostRequestPage />} />
          <Route path="/my-requests" element={<MyRequestsPage />} />
          <Route path="/buyer-requests" element={<BuyerRequestsPage />} />
          <Route path="/agent-dashboard" element={<AgentDashboardPage />} />
          <Route path="/agent-dashboard" element={<AgentDashboardPage />} />
          <Route path="/my-listings" element={<MyListingsPage />} />
          <Route path="/my-listings/:id" element={<ListingOverviewPage />} />
          <Route path="/become-agent" element={<AgentOnboardingPage />} />
          <Route path="/my-listings/:id/edit" element={<EditListingPage />} />
          <Route path="/my-listings/:id/edit" element={<EditListingPage />} />
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/saved" element={<SavedPropertiesPage />} />
          <Route path="/card-preview" element={<CardPreviewPage />} />
        </Routes>
      </Layout>
    </AuthListener>
  );
}

export default App;