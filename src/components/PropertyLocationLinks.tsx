import { Link } from "react-router-dom";
import { useGetLocationByIdQuery } from "../api/locationApi";

// On a property page: links to the location pages it belongs to,
// e.g. "More properties in Ikota" and "All properties in Lekki".
// Shows nothing for listings that aren't matched to a location yet.
export default function PropertyLocationLinks({ locationId }: { locationId?: string | null }) {
  const { data } = useGetLocationByIdQuery(locationId ?? "", { skip: !locationId });
  if (!data) return null;

  const { location, parent } = data;
  return (
    <div className="mt-8 rounded-xl border border-green-100 bg-green-50/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1">
        <p className="text-sm font-semibold text-gray-900">Looking around {location.name}?</p>
        <p className="text-sm text-gray-600">See more listings from verified agents in this area.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          to={`/locations/${location.slug}`}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
        >
          More properties in {location.name}
        </Link>
        {parent && (
          <Link
            to={`/locations/${parent.slug}`}
            className="rounded-lg border border-green-600 bg-white px-4 py-2 text-sm font-medium text-green-700 hover:bg-green-50"
          >
            All properties in {parent.name}
          </Link>
        )}
      </div>
    </div>
  );
}