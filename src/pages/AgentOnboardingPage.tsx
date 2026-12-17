import { useState, useEffect, type FormEvent, type ReactNode } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import type { RootState, AppDispatch } from "../store";
import { useGetUserProfileQuery, useUpdateProfileMutation, useSwitchAccountModeMutation } from "../api/userApi";
import { updateUser } from "../store/authSlice";
import { withNext } from "../utils/redirect";

// "Become a Verified Agent": one page, like the mobile app.
// Filling in the four required fields and pressing Continue switches the account to
// agent mode straight away and makes the agent verified (decision: completing this form
// is the one criterion for "Verified"). Areas you operate in is optional.

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const LockIcon = (
  <Icon size={16}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </Icon>
);

const BENEFITS: { label: string; icon: ReactNode }[] = [
  {
    label: "List properties",
    icon: <path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10z" />,
  },
  {
    label: "Connect with verified agents",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" />
      </>
    ),
  },
  {
    label: "Access opportunities",
    icon: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
      </>
    ),
  },
];

function Field({ id, label, required, children }: { id: string; label: string; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-800 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3.5 h-11 text-sm text-gray-900 placeholder:text-gray-400 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-100";

export default function AgentOnboardingPage() {
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const dispatch = useDispatch<AppDispatch>();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get("next") || "/agent-dashboard";

  const { data: profileData } = useGetUserProfileQuery(user?.uid ?? "", {
    skip: !isAuthenticated || !user?.uid,
  });
  const [updateProfile] = useUpdateProfileMutation();
  const [switchAccountMode] = useSwitchAccountModeMutation();

  const [fullName, setFullName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyLocation, setCompanyLocation] = useState("");
  const [areasOperate, setAreasOperate] = useState<string[]>([]);
  const [areaInput, setAreaInput] = useState("");
  const [error, setError] = useState("");
  const [activating, setActivating] = useState(false);
  const [done, setDone] = useState(false);

  // Fill in what the profile already has (the person can still change it).
  useEffect(() => {
    if (profileData) {
      setFullName((prev) => prev || profileData.full_name || user?.fullName || "");
      setWhatsappNumber((prev) => prev || profileData.whatsapp_number || profileData.phone_number || "");
      setCompanyName((prev) => prev || profileData.company_name || "");
      setCompanyLocation((prev) => prev || profileData.company_location || "");
      setAreasOperate((prev) => (prev.length ? prev : profileData.areas_operate ?? []));
    }
  }, [profileData, user?.fullName]);

  if (!isAuthenticated || !user) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Become a verified agent</h1>
        <p className="mt-1 text-sm text-gray-500">Log in to switch your account to an agent account.</p>
        <Link
          to={withNext("/login", "/become-agent")}
          className="mt-6 flex w-full items-center justify-center rounded-lg bg-green-700 px-4 py-3 text-sm font-semibold text-white hover:bg-green-800"
        >
          Log In
        </Link>
      </div>
    );
  }

  // Agents who already completed the form are verified. Agents who switched to agent mode
  // before this form existed (not completed yet) can still fill it in here.
  if (user.currentMode === "agent" && (profileData as any)?.agent_profile_completed && !done) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <p className="text-gray-600 mb-4">You're already a verified agent.</p>
        <Link to="/agent-dashboard" className="text-green-700 font-medium hover:underline">
          Go to Agent Dashboard
        </Link>
      </div>
    );
  }

  function addArea() {
    const value = areaInput.trim();
    if (value && !areasOperate.some((a) => a.toLowerCase() === value.toLowerCase())) {
      setAreasOperate((prev) => [...prev, value]);
    }
    setAreaInput("");
  }

  function removeArea(area: string) {
    setAreasOperate((prev) => prev.filter((a) => a !== area));
  }

  async function handleContinue(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) return setError("Please enter your full name.");
    if (whatsappNumber.replace(/\D/g, "").length < 10)
      return setError("Please enter a valid WhatsApp number, so buyers can reach you.");
    if (!companyName.trim()) return setError("Please enter your business or company name.");
    if (!companyLocation.trim()) return setError("Please enter your office location.");

    // An area typed but not added yet still counts.
    const areas = areaInput.trim() && !areasOperate.includes(areaInput.trim()) ? [...areasOperate, areaInput.trim()] : areasOperate;

    setActivating(true);
    try {
      await switchAccountMode("agent").unwrap();
      await updateProfile({
        fullName: fullName.trim(),
        whatsappNumber: whatsappNumber.trim(),
        companyName: companyName.trim(),
        companyLocation: companyLocation.trim(),
        areasOperate: areas,
        agentProfileCompleted: true, // completing this form = verified (see isVerifiedAgent)
      } as any).unwrap();
      dispatch(updateUser({ currentMode: "agent", fullName: fullName.trim() } as any));
      setDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setError(err?.message || "Something went wrong activating your agent account. Please try again.");
    } finally {
      setActivating(false);
    }
  }

  if (done) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <span className="mx-auto h-14 w-14 rounded-full bg-green-100 text-green-700 flex items-center justify-center">
          <Icon size={28}>
            <path d="M20 6L9 17l-5-5" />
          </Icon>
        </span>
        <h1 className="mt-4 text-xl font-bold text-gray-900">You're now a verified agent</h1>
        <p className="mt-1 text-sm text-gray-600">{companyName} is ready to start listing properties on RAPAVO.</p>
        <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
          <Link
            to="/post-property"
            className="rounded-lg bg-green-700 px-5 h-11 flex items-center justify-center text-sm font-semibold text-white hover:bg-green-800"
          >
            Post your first listing
          </Link>
          <Link
            to={nextPath}
            className="rounded-lg border border-gray-300 px-5 h-11 flex items-center justify-center text-sm font-semibold text-gray-800 hover:bg-gray-50"
          >
            Go to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex items-center gap-2 text-sm font-semibold text-green-700">
        <Icon size={18}>
          <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" />
          <path d="M9 12l2 2 4-4" />
        </Icon>
        Become a Verified Agent
      </div>
      <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-gray-900">Let's verify you as an agent</h1>
      <p className="mt-1.5 text-sm sm:text-base text-gray-600">
        Complete your agent profile to list properties for clients and unlock powerful tools.
      </p>

      <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-green-50 border border-green-100 px-4 py-3 text-sm text-gray-700">
        <span className="mt-0.5 text-green-700">{LockIcon}</span>
        Your information is secure and will only be used to verify your agent account.
      </div>

      <form onSubmit={handleContinue} noValidate className="mt-6 rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-gray-900">Agent Information</h2>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field id="ag-name" label="Full Name" required>
            <input id="ag-name" className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
          </Field>
          <Field id="ag-wa" label="WhatsApp Number" required>
            <input
              id="ag-wa"
              type="tel"
              className={inputClass}
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="0803 123 4567"
              autoComplete="tel"
            />
          </Field>
        </div>

        <div className="mt-4 space-y-4">
          <Field id="ag-company" label="Business / Company Name" required>
            <input
              id="ag-company"
              className={inputClass}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Enter your agency or company name"
              autoComplete="organization"
            />
          </Field>
          <Field id="ag-office" label="Office Location" required>
            <input
              id="ag-office"
              className={inputClass}
              value={companyLocation}
              onChange={(e) => setCompanyLocation(e.target.value)}
              placeholder="Enter company location, e.g. Lekki Phase 1, Lagos"
            />
          </Field>
          <Field id="ag-areas" label="Areas you operate in (optional)">
            <div className="flex gap-2">
              <input
                id="ag-areas"
                className={inputClass}
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addArea();
                  }
                }}
                placeholder="e.g. Lekki, then press Add"
              />
              <button
                type="button"
                onClick={addArea}
                className="shrink-0 rounded-lg border border-gray-300 px-4 h-11 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Add
              </button>
            </div>
            {areasOperate.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {areasOperate.map((area) => (
                  <span key={area} className="flex items-center gap-1 rounded-full bg-green-50 border border-green-100 pl-3 pr-1 py-0.5 text-xs text-green-800">
                    {area}
                    <button
                      type="button"
                      onClick={() => removeArea(area)}
                      aria-label={`Remove ${area}`}
                      className="h-6 w-6 flex items-center justify-center rounded-full hover:bg-green-100"
                    >
                      <Icon size={12}>
                        <path d="M6 6l12 12M18 6L6 18" />
                      </Icon>
                    </button>
                  </span>
                ))}
              </div>
            )}
          </Field>
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-gray-600">
          <Icon size={14}>
            <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" />
          </Icon>
          This helps build trust with clients on Rapavo.
        </p>

        <div className="mt-4 rounded-xl bg-green-50 border border-green-100 px-4 py-4">
          <p className="text-sm font-semibold text-green-800">As a verified agent, you can:</p>
          <ul className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {BENEFITS.map((b) => (
              <li key={b.label} className="flex items-center gap-2 text-sm text-gray-700">
                <span className="text-green-700">
                  <Icon>{b.icon}</Icon>
                </span>
                {b.label}
              </li>
            ))}
          </ul>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={activating}
          className="mt-5 w-full rounded-full bg-green-600 h-12 text-base font-semibold text-white hover:bg-green-700 disabled:opacity-60"
        >
          {activating ? "Activating..." : "Continue"}
        </button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-gray-500">
          {LockIcon}
          Your data is encrypted and secure with us.
        </p>
      </form>
    </div>
  );
}