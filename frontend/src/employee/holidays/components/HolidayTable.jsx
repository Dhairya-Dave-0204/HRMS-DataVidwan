import { useState } from "react";
import { CheckCircle2, Clock, Search } from "lucide-react";

const categories = new Map([
  [
    "NATIONAL",
    { label: "National Holiday", style: "bg-primary/10 text-primary" },
  ],
  [
    "FESTIVAL",
    { label: "Festival Holiday", style: "bg-accent-background text-secondary" },
  ],
  ["COMPANY", { label: "Company Holiday", style: "bg-info/15 text-info" }],
]);
const TYPE_FILTERS = ["All", ...categories.keys()];

export default function HolidayTable({ holidays, year }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("All");
  const query = searchQuery.trim().toLowerCase();
  const filteredHolidays = holidays.filter(
    ({ type, name, month, dateLabel, day }) => {
      if (selectedType !== "All" && selectedType !== type) return false;
      return [name, month, dateLabel, day].some((value) =>
        value.toLowerCase().includes(query),
      );
    },
  );

  return (
    <section className="p-5 space-y-4 border shadow-sm rounded-2xl bg-card border-border">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search
            size={16}
            className="absolute -translate-y-1/2 left-3.5 top-1/2 text-text-muted"
          />
          <input
            type="search"
            aria-label="Search holidays"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search holiday, month, or day..."
            className="w-full py-2.5 pl-10 pr-4 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {TYPE_FILTERS.map((type) => (
            <button
              key={categories.get(type)?.label ?? type}
              aria-pressed={selectedType === type}
              type="button"
              onClick={() => setSelectedType(type)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-all duration-200 cursor-pointer ${
                selectedType === type
                  ? "bg-secondary text-white border-secondary shadow-sm"
                  : "bg-background text-text-secondary border-border hover:border-secondary/60"
              }`}
            >
              {categories.get(type)?.label ?? type}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto border rounded-xl border-border">
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold tracking-wider uppercase border-b bg-background border-border text-text-secondary">
              <th className="px-4 py-3.5">Date</th>
              <th className="px-4 py-3.5">Holiday</th>
              <th className="px-4 py-3.5">Day</th>
              <th className="px-4 py-3.5">Category</th>
              <th className="px-4 py-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredHolidays.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center text-text-secondary"
                >
                  No holidays found matching your filter.
                </td>
              </tr>
            ) : (
              filteredHolidays.map((holiday) => (
                <tr
                  key={holiday.id}
                  className={`transition-colors hover:bg-background/70 ${
                    holiday.status === "Upcoming"
                      ? "bg-accent-background/35"
                      : ""
                  }`}
                >
                  <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-text-primary">
                    {holiday.dateLabel}
                  </td>
                  <td className="px-4 py-3.5 font-medium text-text-primary wrap-anywhere">
                    {holiday.name}
                    {holiday.description && (
                      <p className="mt-1 text-xs font-normal whitespace-pre-wrap text-text-secondary">
                        {holiday.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary">
                    {holiday.day}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2.5 py-1 text-xs font-semibold rounded-lg ${
                        categories.get(holiday.type)?.style ||
                        "bg-background text-text-secondary"
                      }`}
                    >
                      {categories.get(holiday.type)?.label ?? "Other"}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                        holiday.status === "Upcoming"
                          ? "bg-warning/15 text-warning"
                          : "bg-success/15 text-success"
                      }`}
                    >
                      {holiday.status === "Upcoming" ? (
                        <Clock size={12} />
                      ) : (
                        <CheckCircle2 size={12} />
                      )}
                      {holiday.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-text-muted">
        Showing {filteredHolidays.length} of {holidays.length} holidays in{" "}
        {year}.
      </p>
    </section>
  );
}
