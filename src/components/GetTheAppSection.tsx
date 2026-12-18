import AppStoreBadges from "./AppStoreBadges";
import appPhone from "../assets/app-phone.webp";

// "Download the RAPAVO app" band at the bottom of Explore, just above the footer.
// Laptop: one row - text | phone picture | store badges.
// Phone: stacked - text, badges, then the phone picture.

export default function GetTheAppSection() {
  return (
    <section aria-labelledby="get-the-app" className="bg-green-50 border-y border-green-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-7 flex flex-col lg:flex-row items-center gap-6 lg:gap-12 text-center lg:text-left">
        <div className="flex-1 min-w-0 lg:max-w-xl">
          <p className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-green-700">Download the RAPAVO app</p>
          <h2 id="get-the-app" className="mt-1.5 text-2xl sm:text-3xl lg:text-[28px] xl:text-3xl font-extrabold leading-tight text-gray-900 text-balance">
            Find, Save and Enquire on the Go!.
          </h2>
          <p className="mt-2 text-sm sm:text-base text-gray-700">
            Browse New Listings, Post Requests and Chat with Verified Agents.
          </p>
        </div>

        {/* Laptop: phone between the text and the badges, with clear space on both sides */}
        <img
          src={appPhone}
          alt="The RAPAVO app home screen on a phone"
          loading="lazy"
          className="hidden lg:block w-32 xl:w-40 h-auto shrink-0 lg:ml-auto mix-blend-multiply"
        />

        <div className="shrink-0">
          <AppStoreBadges size="lg" className="justify-center" />
          <p className="mt-2.5 text-[13px] text-gray-600 text-center">Free on Android and iPhone.</p>
        </div>

        {/* Phone: picture under the badges */}
        <img
          src={appPhone}
          alt=""
          loading="lazy"
          className="lg:hidden w-44 h-auto mix-blend-multiply"
        />
      </div>
    </section>
  );
}