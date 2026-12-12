import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../store";
import { usePageMeta } from "../hooks/usePageMeta";
import { useCreateRequestMutation } from "../api/requestApi";
import { useGetUserProfileQuery } from "../api/userApi";
import DashboardShell from "../components/Layout/DashboardShell";
import PageHeader from "../components/Layout/PageHeader";
import Sidebar from "../components/Layout/Sidebar";
import AgentSidebar from "../components/Layout/AgentSidebar";
import { withNext } from "../utils/redirect";

// "Post a Request": a buyer describes the property they're looking for, and agents
// with a match can reach them. Same fields as the mobile app's "Create Your Request",
// saved to the same `requests` table, so web and mobile requests appear together.

type ContactOption = "whatsapp" | "call" | "email";

const CONTACT_OPTIONS: { value: ContactOption; label: string; icon: ReactNode }[] = [
  {
    value: "whatsapp",
    label: "WhatsApp",
    icon: (
      <>
        <path d="M3 21l1.7-4.6A8.5 8.5 0 1 1 8 19.6L3 21z" />
        <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.3-1.8-1-.9.8a4 4 0 0 1-2-2l.8-.9-1-1.8L9 9.5z" />
      </>
    ),
  },
  {
    value: "call",
    label: "Call",
    icon: (
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    ),
  },
  {
    value: "email",
    label: "Email",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </>
    ),
  },
];

const SHORT_MAX = 80;
const DESCRIPTION_MAX = 1000;

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

// "60000000" -> "60,000,000" while typing
function formatNaira(digits: string): string {
  return digits ? Number(digits).toLocaleString("en-NG") : "";
}

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3.5 h-11 text-sm text-gray-900 placeholder:text-gray-400 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-100";

export default function PostRequestPage() {
  usePageMeta("Post a Request", "Tell agents on RAPAVO the property you're looking for.");
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const isAgent = user?.currentMode === "agent";
  const [createRequest, { isLoading }] = useCreateRequestMutation();
  const { data: profile } = useGetUserProfileQuery(user?.uid ?? "", { skip: !user?.uid });

  const [shortText, setShortText] = useState("");
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState(""); // digits only
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [contactOption, setContactOption] = useState<ContactOption>("whatsapp");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Fill the phone number from the profile once (the buyer can still change it).
  useEffect(() => {
    const p = profile as any;
    const fromProfile = p?.whatsapp_number || p?.phone_number;
    if (fromProfile) setPhone((current) => current || fromProfile);
  }, [profile]);

  function reset() {
    setShortText("");
    setDescription("");
    setBudget("");
    setLocation("");
    setContactOption("whatsapp");
    setError(null);
    setDone(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanPhone = phone.trim();
    if (!shortText.trim() || !description.trim() || !budget || !location.trim() || !cleanPhone) {
      setError("Please fill in all the fields.");
      return;
    }
    if (Number(budget) <= 0) {
      setError("Please enter your budget.");
      return;
    }
    if (cleanPhone.replace(/\D/g, "").length < 10) {
      setError("Please enter a valid phone number.");
      return;
    }

    try {
      await createRequest({
        requestData: {
          short_text: shortText.trim(),
          description: description.trim(),
          budget: Number(budget),
          preferred_location: location.trim(),
          contact_option: contactOption,
          contact_phone: cleanPhone,
        },
      }).unwrap();
      setDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setError(err?.message || "Your request couldn't be posted. Please try again.");
    }
  }

  // Not signed in: a clear way in, and back to this page afterwards.
  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <span className="mx-auto h-14 w-14 rounded-full bg-green-50 text-green-700 flex items-center justify-center">
          <Icon size={26}>
            <path d="M12 5v14M5 12h14" />
          </Icon>
        </span>
        <h1 className="mt-4 text-2xl font-bold text-gray-900">Post a request</h1>
        <p className="mt-1 text-sm text-gray-500">
          Log in or create a free account to tell agents what property you're looking for.
        </p>
        <div className="mt-6 space-y-2.5">
          <Link
            to={withNext("/login", "/post-request")}
            className="flex w-full items-center justify-center rounded-lg bg-green-700 px-4 py-3 text-sm font-semibold text-white hover:bg-green-800"
          >
            Log In
          </Link>
          <Link
            to={withNext("/signup", "/post-request")}
            className="flex w-full items-center justify-center rounded-lg border border-green-600 px-4 py-3 text-sm font-semibold text-green-700 hover:bg-green-50"
          >
            Create a free account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell sidebar={isAgent ? <AgentSidebar /> : <Sidebar />}>
      <PageHeader
        containerClassName="max-w-3xl"
        title="Post a Request"
        subtitle="Tell agents what you're looking for. Agents with a matching property can contact you."
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        {done ? (
          <div className="rounded-xl border border-green-200 bg-white p-8 text-center">
            <span className="mx-auto h-14 w-14 rounded-full bg-green-50 text-green-700 flex items-center justify-center">
              <Icon size={28}>
                <path d="M20 6L9 17l-5-5" />
              </Icon>
            </span>
            <h2 className="mt-4 text-xl font-semibold text-gray-900">Your request has been posted</h2>
            <p className="mt-1 text-sm text-gray-600">
              Agents with a matching property will contact you by{" "}
              {CONTACT_OPTIONS.find((o) => o.value === contactOption)?.label.toLowerCase()}.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/my-requests"
                className="rounded-lg bg-green-700 px-5 h-11 flex items-center justify-center text-sm font-semibold text-white hover:bg-green-800"
              >
                View my requests
              </Link>
              <button
                type="button"
                onClick={reset}
                className="rounded-lg border border-gray-300 px-5 h-11 text-sm font-semibold text-gray-800 hover:bg-gray-50"
              >
                Post another request
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-5" noValidate>
            <div>
              <label htmlFor="req-short" className="block text-sm font-medium text-gray-800 mb-1.5">
                What are you looking for?
              </label>
              <input
                id="req-short"
                className={inputClass}
                value={shortText}
                maxLength={SHORT_MAX}
                onChange={(e) => setShortText(e.target.value)}
                placeholder="e.g. 3 bedroom flat for rent"
              />
            </div>

            <div>
              <label htmlFor="req-desc" className="block text-sm font-medium text-gray-800 mb-1.5">
                Detailed description
              </label>
              <textarea
                id="req-desc"
                className={`${inputClass} h-32 py-2.5 resize-y`}
                value={description}
                maxLength={DESCRIPTION_MAX}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. I need a 3 bedroom flat with parking and good water supply, close to the expressway. Ready to move in next month."
              />
              <p className="mt-1 text-right text-xs text-gray-400">
                {description.length} / {DESCRIPTION_MAX}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="req-budget" className="block text-sm font-medium text-gray-800 mb-1.5">
                  Budget (₦)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">₦</span>
                  <input
                    id="req-budget"
                    inputMode="numeric"
                    className={`${inputClass} pl-8`}
                    value={formatNaira(budget)}
                    onChange={(e) => setBudget(e.target.value.replace(/\D/g, "").slice(0, 13))}
                    placeholder="e.g. 60,000,000"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="req-location" className="block text-sm font-medium text-gray-800 mb-1.5">
                  Preferred location
                </label>
                <input
                  id="req-location"
                  className={inputClass}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Lekki, Ajah or Sangotedo"
                />
              </div>
            </div>

            <div>
              <label htmlFor="req-phone" className="block text-sm font-medium text-gray-800 mb-1.5">
                Contact phone number
              </label>
              <input
                id="req-phone"
                type="tel"
                className={inputClass}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 0803 123 4567"
              />
            </div>

            <fieldset>
              <legend className="block text-sm font-medium text-gray-800 mb-1.5">How should agents contact you?</legend>
              <div className="grid grid-cols-3 gap-2.5">
                {CONTACT_OPTIONS.map((option) => {
                  const selected = contactOption === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setContactOption(option.value)}
                      className={`flex items-center justify-center gap-2 rounded-lg h-11 text-sm font-medium border ${
                        selected
                          ? "border-green-600 bg-green-50 text-green-800"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <Icon>{option.icon}</Icon>
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {contactOption === "email" && (
                <p className="mt-2 text-xs text-gray-500">Agents will use the email address on your RAPAVO account.</p>
              )}
            </fieldset>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-lg bg-green-700 h-12 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
            >
              {isLoading ? "Posting..." : "Post Request"}
            </button>
          </form>
        )}
      </div>
    </DashboardShell>
  );
}